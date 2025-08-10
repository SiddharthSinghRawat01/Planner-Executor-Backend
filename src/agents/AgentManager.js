const PlannerAgent = require('./PlannerAgent');
const ExecutorAgent = require('./ExecutorAgent');
const AgentState = require('../models/AgentState');
const { AGENT_TYPES, AGENT_STATES, SESSION_STATES } = require('../utils/constants');
const logger = require('../config/logger');
const config = require('../config/environment');

/**
 * Agent Manager - Coordinates between Planner and Executor agents
 */
class AgentManager {
  constructor(sessionId = null) {
    this.sessionId = sessionId;
    this.agentState = sessionId ? null : new AgentState(); // Will be loaded if sessionId provided
    
    // Initialize agents
    this.plannerAgent = new PlannerAgent({
      maxIterations: config.agent.maxIterations,
      temperature: 0.7
    });
    
    this.executorAgent = new ExecutorAgent({
      maxIterations: config.agent.maxIterations,
      temperature: 0.3 // Lower temperature for more focused execution
    });

    this.conversationActive = false;
    this.maxConversationIterations = config.agent.maxIterations;
    this.currentIteration = 0;
    
    logger.info('Agent manager created', {
      sessionId: this.sessionId,
      plannerId: this.plannerAgent.id,
      executorId: this.executorAgent.id
    });
  }

  /**
   * Initialize agent manager with session
   * @param {string} sessionId - Session identifier
   * @returns {Promise<void>}
   */
  async initialize(sessionId = null) {
    if (sessionId) {
      this.sessionId = sessionId;
      try {
        this.agentState = await AgentState.load(sessionId);
        logger.info('Agent state loaded', { sessionId });
      } catch (error) {
        logger.warn('Could not load agent state, creating new', { sessionId, error: error.message });
        this.agentState = new AgentState(sessionId);
      }
    } else {
      this.agentState = new AgentState();
      this.sessionId = this.agentState.sessionId;
    }

    // Update agent state
    this.agentState.updateAgentState(AGENT_TYPES.PLANNER, AGENT_STATES.IDLE);
  }

  /**
   * Start travel planning conversation
   * @param {string} userRequest - User's travel request
   * @param {Object} userPreferences - User preferences
   * @returns {Promise<Object>} Planning conversation result
   */
  async startPlanningConversation(userRequest, userPreferences = {}) {
    try {
      if (!this.agentState) {
        await this.initialize();
      }

      logger.info('Starting planning conversation', {
        sessionId: this.sessionId,
        requestLength: userRequest.length,
        hasPreferences: Object.keys(userPreferences).length > 0
      });

      // Initialize conversation state
      this.conversationActive = true;
      this.currentIteration = 0;
      
      // Update agent state with user request and preferences
      this.agentState.addMessage('user', userRequest);
      this.agentState.userPreferences = { ...this.agentState.userPreferences, ...userPreferences };
      
      // Parse trip context from user request
      const tripContext = this.parseUserRequest(userRequest, userPreferences);
      this.agentState.updateTripContext(tripContext);

      // Start with planner creating strategy
      const planningResponse = await this.plannerAgent.createPlanningStrategy(
        userRequest,
        this.buildContext(),
        this.sessionId
      );

      if (!planningResponse.success) {
        throw new Error('Failed to create planning strategy');
      }

      // Add planner response to conversation
      this.agentState.addMessage('assistant', planningResponse.content, {
        agent: AGENT_TYPES.PLANNER,
        iteration: this.currentIteration
      });

      // Start the planning-execution loop
      const result = await this.runPlanningLoop();

      return {
        success: true,
        sessionId: this.sessionId,
        initialPlan: planningResponse.content,
        result: result,
        agentState: this.agentState.getSummary()
      };

    } catch (error) {
      logger.error('Planning conversation failed', {
        sessionId: this.sessionId,
        error: error.message,
        iteration: this.currentIteration
      });

      this.conversationActive = false;
      this.agentState?.addError('CONVERSATION_ERROR', error.message);

      return {
        success: false,
        error: error.message,
        sessionId: this.sessionId
      };
    }
  }

  /**
   * Continue existing planning conversation
   * @param {string} userMessage - Additional user input
   * @returns {Promise<Object>} Conversation continuation result
   */
  async continuePlanningConversation(userMessage) {
    try {
      if (!this.agentState) {
        throw new Error('No active conversation session');
      }

      logger.info('Continuing planning conversation', {
        sessionId: this.sessionId,
        messageLength: userMessage.length,
        currentIteration: this.currentIteration
      });

      // Add user message to conversation
      this.agentState.addMessage('user', userMessage);

      // Get planner response to user input
      const plannerResponse = await this.plannerAgent.generateResponse(
        userMessage,
        this.buildContext(),
        this.sessionId
      );

      if (plannerResponse.success) {
        this.agentState.addMessage('assistant', plannerResponse.content, {
          agent: AGENT_TYPES.PLANNER,
          iteration: this.currentIteration
        });

        // Continue planning loop if not terminated
        if (!plannerResponse.shouldTerminate) {
          const result = await this.runPlanningLoop();
          return {
            success: true,
            response: plannerResponse.content,
            result: result,
            sessionId: this.sessionId
          };
        }
      }

      return {
        success: plannerResponse.success,
        response: plannerResponse.content,
        sessionId: this.sessionId,
        terminated: plannerResponse.shouldTerminate
      };

    } catch (error) {
      logger.error('Conversation continuation failed', {
        sessionId: this.sessionId,
        error: error.message
      });

      return {
        success: false,
        error: error.message,
        sessionId: this.sessionId
      };
    }
  }

  /**
   * Run the main planning-execution loop
   * @returns {Promise<Object>} Loop execution result
   */
  async runPlanningLoop() {
    const results = {};
    let loopActive = true;

    while (loopActive && this.currentIteration < this.maxConversationIterations) {
      this.currentIteration++;

      try {
        logger.info('Planning loop iteration', {
          sessionId: this.sessionId,
          iteration: this.currentIteration
        });

        // Determine next task from planner
        const nextTask = this.plannerAgent.identifyNextTask(this.buildContext());
        
        if (!nextTask) {
          // No more tasks, ask planner to finalize
          const finalPlan = await this.plannerAgent.generateFinalPlan(
            results,
            this.buildContext(),
            this.sessionId
          );

          if (finalPlan.success) {
            this.agentState.addMessage('assistant', finalPlan.content, {
              agent: AGENT_TYPES.PLANNER,
              isFinalPlan: true
            });
            
            results.finalPlan = finalPlan.content;
            loopActive = false;
          }
          break;
        }

        // Execute task with executor agent
        logger.info('Executing task with executor', {
          sessionId: this.sessionId,
          task: nextTask,
          iteration: this.currentIteration
        });

        const executionResult = await this.executeTaskWithExecutor(nextTask, results);

        if (executionResult.success) {
          // Store results
          results[nextTask] = executionResult;

          // Update agent state with research data
          this.updateResearchData(nextTask, executionResult);

          logger.info('Task completed successfully', {
            sessionId: this.sessionId,
            task: nextTask,
            iteration: this.currentIteration
          });

          // Get planner review and next steps
          const plannerReview = await this.plannerAgent.reviewAndPlanNext(
            executionResult,
            this.buildContext(),
            this.sessionId
          );

          if (plannerReview.success) {
            this.agentState.addMessage('assistant', plannerReview.content, {
              agent: AGENT_TYPES.PLANNER,
              iteration: this.currentIteration,
              reviewingTask: nextTask
            });

            // Check if planning is complete
            if (plannerReview.planningComplete || plannerReview.shouldTerminate) {
              loopActive = false;
            }
          }
        } else {
          logger.warn('Task execution failed', {
            sessionId: this.sessionId,
            task: nextTask,
            error: executionResult.error
          });

          // Continue with next iteration despite failure
        }

        // Check cost limits
        if (this.agentState.costTracking.totalCost > this.agentState.costTracking.costLimit) {
          logger.warn('Cost limit exceeded', {
            sessionId: this.sessionId,
            totalCost: this.agentState.costTracking.totalCost
          });
          loopActive = false;
        }

      } catch (error) {
        logger.error('Planning loop iteration failed', {
          sessionId: this.sessionId,
          iteration: this.currentIteration,
          error: error.message
        });

        this.agentState.addError('LOOP_ERROR', error.message);
        break;
      }
    }

    this.conversationActive = false;
    
    return {
      completed: !loopActive,
      iterations: this.currentIteration,
      results: results,
      finalPlan: results.finalPlan || null
    };
  }

  /**
   * Execute a specific task with the executor agent
   * @param {string} taskName - Name of the task to execute
   * @param {Object} previousResults - Previous execution results
   * @returns {Promise<Object>} Task execution result
   */
  async executeTaskWithExecutor(taskName, previousResults) {
    try {
      this.agentState.updateAgentState(AGENT_TYPES.EXECUTOR, AGENT_STATES.EXECUTING);

      const context = this.buildContext();
      const taskParameters = this.buildTaskParameters(taskName, previousResults, context);

      let executionResult;

      // Execute specific task based on task name
      switch (taskName) {
        case 'beach_research':
          executionResult = await this.executorAgent.executeBeachResearch(taskParameters, context, this.sessionId);
          break;
        case 'weather_check':
          executionResult = await this.executorAgent.executeWeatherCheck(taskParameters, context, this.sessionId);
          break;
        case 'accommodation_search':
          executionResult = await this.executorAgent.executeAccommodationSearch(taskParameters, context, this.sessionId);
          break;
        case 'activity_recommendation':
          executionResult = await this.executorAgent.executeActivityRecommendation(taskParameters, context, this.sessionId);
          break;
        case 'itinerary_generation':
          executionResult = await this.executorAgent.executeItineraryGeneration(taskParameters, context, this.sessionId);
          break;
        case 'budget_calculation':
          executionResult = await this.executorAgent.executeBudgetCalculation(taskParameters, context, this.sessionId);
          break;
        default:
          throw new Error(`Unknown task: ${taskName}`);
      }

      // Track costs
      if (executionResult.cost) {
        this.agentState.trackCost(
          executionResult.usage?.total_tokens || 0,
          executionResult.cost
        );
      }

      this.agentState.updateAgentState(AGENT_TYPES.EXECUTOR, AGENT_STATES.IDLE);

      return executionResult;

    } catch (error) {
      this.agentState.updateAgentState(AGENT_TYPES.EXECUTOR, AGENT_STATES.ERROR);
      throw error;
    }
  }

  /**
   * Build context for agent interactions
   * @returns {Object} Context object
   */
  buildContext() {
    return {
      tripContext: this.agentState.tripContext,
      userPreferences: this.agentState.userPreferences,
      researchData: this.agentState.researchData,
      conversationHistory: this.agentState.conversationHistory.slice(-10), // Last 10 messages
      currentIteration: this.currentIteration,
      sessionId: this.sessionId
    };
  }

  /**
   * Build task parameters based on context and previous results
   * @param {string} taskName - Task name
   * @param {Object} previousResults - Previous results
   * @param {Object} context - Current context
   * @returns {Object} Task parameters
   */
  buildTaskParameters(taskName, previousResults, context) {
    const baseParams = {
      location: context.tripContext.destination,
      budget: context.userPreferences.budget,
      preferences: context.userPreferences
    };

    // Add task-specific parameters
    switch (taskName) {
      case 'weather_check':
        return {
          ...baseParams,
          dates: this.generateDateRange(context.tripContext)
        };
      case 'accommodation_search':
        return {
          ...baseParams,
          checkIn: context.tripContext.startDate,
          checkOut: context.tripContext.endDate,
          guests: context.tripContext.travelers
        };
      case 'itinerary_generation':
        return {
          ...baseParams,
          beaches: previousResults.beach_research?.beaches || [],
          accommodations: previousResults.accommodation_search?.accommodations || [],
          activities: previousResults.activity_recommendation?.activities || []
        };
      case 'budget_calculation':
        return {
          ...baseParams,
          accommodations: previousResults.accommodation_search?.accommodations || [],
          activities: previousResults.activity_recommendation?.activities || []
        };
      default:
        return baseParams;
    }
  }

  /**
   * Update research data in agent state
   * @param {string} taskName - Task name
   * @param {Object} result - Task result
   */
  updateResearchData(taskName, result) {
    const dataMapping = {
      'beach_research': 'beaches',
      'weather_check': 'weather',
      'accommodation_search': 'accommodations',
      'activity_recommendation': 'activities',
      'itinerary_generation': 'itinerary',
      'budget_calculation': 'budgetBreakdown'
    };

    const dataKey = dataMapping[taskName];
    if (dataKey && result.success) {
      this.agentState.updateResearchData(dataKey, result);
    }
  }

  /**
   * Parse user request to extract trip context
   * @param {string} userRequest - User request
   * @param {Object} userPreferences - User preferences
   * @returns {Object} Trip context
   */
  parseUserRequest(userRequest, userPreferences) {
    // Simple parsing logic - in production, this could use NLP
    const context = {
      originalRequest: userRequest,
      destination: 'Indian Blue Flag Beaches',
      duration: 3, // Default
      travelers: 2, // Default
      preferences: userPreferences
    };

    // Extract duration
    const durationMatch = userRequest.match(/(\d+)[\s-]*(day|days)/i);
    if (durationMatch) {
      context.duration = parseInt(durationMatch[1]);
    }

    // Extract traveler count
    const travelerMatch = userRequest.match(/(\d+)\s*(person|people|traveler|travelers)/i);
    if (travelerMatch) {
      context.travelers = parseInt(travelerMatch[1]);
    }

    return context;
  }

  /**
   * Generate date range for trip
   * @param {Object} tripContext - Trip context
   * @returns {Array} Date range
   */
  generateDateRange(tripContext) {
    if (!tripContext.startDate || !tripContext.duration) {
      return [];
    }

    const dates = [];
    const startDate = new Date(tripContext.startDate);
    
    for (let i = 0; i < tripContext.duration; i++) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + i);
      dates.push(date.toISOString().split('T')[0]);
    }

    return dates;
  }

  /**
   * Get conversation status
   * @returns {Object} Conversation status
   */
  getStatus() {
    return {
      sessionId: this.sessionId,
      active: this.conversationActive,
      iteration: this.currentIteration,
      maxIterations: this.maxConversationIterations,
      plannerSummary: this.plannerAgent.getSummary(),
      executorSummary: this.executorAgent.getSummary(),
      agentState: this.agentState?.getSummary() || null
    };
  }

  /**
   * Save current state
   * @returns {Promise<void>}
   */
  async saveState() {
    if (this.agentState) {
      await this.agentState.save();
    }
  }

  /**
   * Reset conversation
   */
  async reset() {
    this.conversationActive = false;
    this.currentIteration = 0;
    
    this.plannerAgent.reset();
    this.executorAgent.reset();
    
    if (this.agentState) {
      this.agentState = new AgentState(this.sessionId);
    }

    logger.info('Agent manager reset', { sessionId: this.sessionId });
  }
}

module.exports = AgentManager;
