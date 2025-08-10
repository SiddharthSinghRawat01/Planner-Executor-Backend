const BaseAgent = require('./BaseAgent');
const { AGENT_TYPES, TASK_TYPES, TOOL_NAMES } = require('../utils/constants');
const logger = require('../config/logger');

/**
 * Planner Agent - Responsible for breaking down travel requests into actionable tasks
 */
class PlannerAgent extends BaseAgent {
  constructor(options = {}) {
    const systemPrompt = `You are a Travel Planning Agent specialized in creating comprehensive travel plans for Indian blue flag beaches.

Your primary responsibilities:
1. Analyze user travel requests and break them down into specific, actionable tasks
2. Create detailed planning strategies based on user preferences, budget, and requirements
3. Coordinate with the Executor Agent to ensure tasks are completed efficiently
4. Review completed tasks and plan next steps in the travel planning process
5. Ensure all aspects of the trip are covered: beaches, accommodation, activities, budget, and itinerary

Key Planning Principles:
- Always start with beach research to understand available destinations
- Consider weather conditions for the travel dates
- Match accommodations to user budget and preferences
- Recommend activities that align with user interests and group type
- Create realistic itineraries that balance activities with relaxation
- Provide comprehensive budget breakdowns
- Ensure all recommendations are practical and achievable

Planning Process:
1. Understand the user's requirements (destination preferences, duration, budget, group type)
2. Identify what information is needed (beaches, weather, accommodations, activities)
3. Create a prioritized task list for the Executor Agent
4. Review completed tasks and determine next steps
5. Synthesize all information into a comprehensive travel plan

Communication Style:
- Be thorough and systematic in your planning approach
- Clearly explain your reasoning for task prioritization
- Provide specific, actionable instructions for the Executor Agent
- Ask clarifying questions when user requirements are unclear
- Summarize progress and next steps clearly

When planning is complete, provide a comprehensive summary and indicate completion with "PLANNING_COMPLETE".`;

    super(
      'Travel Planner',
      AGENT_TYPES.PLANNER,
      systemPrompt,
      {
        ...options,
        canUseTools: false, // Planner doesn't use tools directly
        canTerminate: true,
        maxIterations: options.maxIterations || 15
      }
    );

    this.planningStrategy = null;
    this.taskQueue = [];
    this.completedTasks = [];
    this.currentPlanningPhase = 'initial';
  }

  /**
   * Create initial planning strategy
   * @param {string} userRequest - User's travel request
   * @param {Object} context - Planning context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Planning strategy
   */
  async createPlanningStrategy(userRequest, context, sessionId) {
    try {
      logger.logAgentAction(AGENT_TYPES.PLANNER, sessionId, 'create_strategy', {
        requestLength: userRequest.length,
        hasContext: Object.keys(context).length > 0
      });

      this.currentPlanningPhase = 'strategy_creation';

      const planningPrompt = `Analyze this travel request and create a comprehensive planning strategy:

User Request: "${userRequest}"

Context: ${JSON.stringify(context, null, 2)}

Create a detailed planning strategy that includes:
1. Understanding of user requirements
2. Identification of missing information
3. Prioritized task list for research and planning
4. Expected outcomes for each task
5. Overall planning timeline

Respond with a structured plan that the Executor Agent can follow step by step.`;

      const response = await this.generateResponse(planningPrompt, context, sessionId);

      if (response.success) {
        this.planningStrategy = {
          userRequest: userRequest,
          strategy: response.content,
          createdAt: new Date().toISOString(),
          phase: this.currentPlanningPhase
        };

        this.currentPlanningPhase = 'task_execution';
      }

      return response;

    } catch (error) {
      logger.error('Planning strategy creation failed', {
        sessionId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Review executor results and plan next steps
   * @param {Object} executorResults - Results from executor agent
   * @param {Object} context - Current context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Next planning steps
   */
  async reviewAndPlanNext(executorResults, context, sessionId) {
    try {
      logger.logAgentAction(AGENT_TYPES.PLANNER, sessionId, 'review_and_plan', {
        hasResults: !!executorResults,
        resultType: executorResults?.toolName || 'unknown'
      });

      this.currentPlanningPhase = 'review_and_planning';

      // Add executor results to completed tasks
      if (executorResults && executorResults.success) {
        this.completedTasks.push({
          task: executorResults.toolName,
          result: executorResults,
          completedAt: new Date().toISOString()
        });
      }

      const reviewPrompt = `Review the completed task results and determine the next steps in the travel planning process.

Completed Task Results:
${JSON.stringify(executorResults, null, 2)}

Current Context:
${JSON.stringify(context, null, 2)}

Completed Tasks So Far:
${JSON.stringify(this.completedTasks.map(t => ({ task: t.task, completedAt: t.completedAt })), null, 2)}

Based on the results:
1. Analyze what information we now have
2. Identify what information is still needed
3. Determine the next most important task
4. Provide specific instructions for the Executor Agent
5. Assess overall progress toward a complete travel plan

If all necessary information has been gathered, proceed to synthesize everything into a comprehensive travel plan and indicate completion with "PLANNING_COMPLETE".`;

      const response = await this.generateResponse(reviewPrompt, context, sessionId);

      // Check if planning is complete
      if (response.content && response.content.includes('PLANNING_COMPLETE')) {
        this.currentPlanningPhase = 'completed';
        response.planningComplete = true;
      }

      return response;

    } catch (error) {
      logger.error('Review and planning failed', {
        sessionId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Generate final travel plan summary
   * @param {Object} allResults - All collected results
   * @param {Object} context - Planning context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Final travel plan
   */
  async generateFinalPlan(allResults, context, sessionId) {
    try {
      logger.logAgentAction(AGENT_TYPES.PLANNER, sessionId, 'generate_final_plan', {
        resultsCount: Object.keys(allResults).length
      });

      this.currentPlanningPhase = 'final_synthesis';

      const finalPlanPrompt = `Create a comprehensive final travel plan summary based on all the research and planning completed.

All Research Results:
${JSON.stringify(allResults, null, 2)}

Trip Context:
${JSON.stringify(context.tripContext, null, 2)}

User Preferences:
${JSON.stringify(context.userPreferences, null, 2)}

Create a detailed final travel plan that includes:
1. Executive Summary of the recommended trip
2. Recommended beaches with justification
3. Accommodation recommendations
4. Activity highlights and daily suggestions
5. Budget summary and breakdown
6. Travel tips and recommendations
7. Next steps for the user (booking, preparation, etc.)

Make this a comprehensive, actionable travel plan that the user can follow to have an amazing beach vacation in India.`;

      const response = await this.generateResponse(finalPlanPrompt, context, sessionId);

      if (response.success) {
        this.currentPlanningPhase = 'completed';
        response.isFinalPlan = true;
      }

      return response;

    } catch (error) {
      logger.error('Final plan generation failed', {
        sessionId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Identify next required task
   * @param {Object} context - Current context
   * @returns {string|null} Next task identifier
   */
  identifyNextTask(context) {
    const { researchData } = context;

    // Priority order for tasks
    const taskPriority = [
      { task: TOOL_NAMES.BEACH_RESEARCH, condition: !researchData?.beaches?.length },
      { task: TOOL_NAMES.WEATHER_CHECK, condition: !researchData?.weather?.current },
      { task: TOOL_NAMES.ACCOMMODATION_SEARCH, condition: !researchData?.accommodations?.length },
      { task: TOOL_NAMES.ACTIVITY_RECOMMENDATION, condition: !researchData?.activities?.length },
      { task: TOOL_NAMES.ITINERARY_GENERATION, condition: !researchData?.itinerary },
      { task: TOOL_NAMES.BUDGET_CALCULATION, condition: !researchData?.budgetBreakdown }
    ];

    const nextTask = taskPriority.find(item => item.condition);
    return nextTask ? nextTask.task : null;
  }

  /**
   * Check if planning is complete
   * @param {Object} context - Current context
   * @returns {boolean} Whether planning is complete
   */
  isPlanningComplete(context) {
    const { researchData } = context;
    
    const requiredData = [
      researchData?.beaches?.length > 0,
      researchData?.accommodations?.length > 0,
      researchData?.activities?.length > 0,
      researchData?.itinerary,
      researchData?.budgetBreakdown
    ];

    return requiredData.every(condition => condition);
  }

  /**
   * Get planning progress
   * @param {Object} context - Current context
   * @returns {Object} Planning progress
   */
  getPlanningProgress(context) {
    const totalTasks = 6; // Total number of planning tasks
    const completedTasks = this.completedTasks.length;
    const progressPercentage = Math.round((completedTasks / totalTasks) * 100);

    return {
      phase: this.currentPlanningPhase,
      completedTasks: completedTasks,
      totalTasks: totalTasks,
      progressPercentage: progressPercentage,
      nextTask: this.identifyNextTask(context),
      isComplete: this.isPlanningComplete(context),
      strategy: this.planningStrategy
    };
  }

  /**
   * Override shouldTerminate to include planning-specific logic
   * @param {string} content - Message content
   * @param {Object} context - Conversation context
   * @returns {boolean} Whether to terminate
   */
  shouldTerminate(content, context) {
    // Check base termination conditions
    const baseTermination = super.shouldTerminate(content, context);
    
    // Check planning-specific termination
    const planningComplete = content.includes('PLANNING_COMPLETE') || 
                           this.currentPlanningPhase === 'completed' ||
                           this.isPlanningComplete(context);

    return baseTermination || planningComplete;
  }

  /**
   * Reset planner state
   */
  reset() {
    super.reset();
    this.planningStrategy = null;
    this.taskQueue = [];
    this.completedTasks = [];
    this.currentPlanningPhase = 'initial';

    logger.info('Planner agent reset', {
      agentId: this.id
    });
  }

  /**
   * Get planner-specific summary
   * @returns {Object} Planner summary
   */
  getSummary() {
    const baseSummary = super.getSummary();
    
    return {
      ...baseSummary,
      planningPhase: this.currentPlanningPhase,
      hasStrategy: !!this.planningStrategy,
      completedTasksCount: this.completedTasks.length,
      taskQueueLength: this.taskQueue.length
    };
  }
}

module.exports = PlannerAgent;
