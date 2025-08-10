const BaseAgent = require('./BaseAgent');
const { AGENT_TYPES, TOOL_NAMES } = require('../utils/constants');
const logger = require('../config/logger');

/**
 * Executor Agent - Responsible for executing specific tasks using available tools
 */
class ExecutorAgent extends BaseAgent {
  constructor(options = {}) {
    const systemPrompt = `You are a Travel Execution Agent specialized in performing specific research and planning tasks for Indian blue flag beach travel.

Your primary responsibilities:
1. Execute specific tasks assigned by the Planner Agent using available tools
2. Gather comprehensive information through tool usage
3. Analyze and synthesize tool results into useful insights
4. Provide detailed reports back to the Planner Agent
5. Handle errors gracefully and suggest alternative approaches when tools fail

Available Tools and Their Uses:
- beach_research: Research blue flag beaches in India with detailed information
- weather_check: Get weather conditions and forecasts for travel dates
- accommodation_search: Find accommodations near beaches with filtering options
- activity_recommendation: Get activity suggestions based on preferences and location
- itinerary_generation: Create detailed day-by-day itineraries
- budget_calculation: Calculate comprehensive trip budgets

Execution Principles:
1. Always use the most appropriate tool for the assigned task
2. Provide comprehensive parameters to tools for best results
3. Analyze tool results thoroughly and extract key insights
4. Handle tool failures gracefully and suggest alternatives
5. Present results in a clear, structured format
6. Include recommendations and next steps in your reports

Task Execution Process:
1. Understand the specific task requirements
2. Select the appropriate tool(s) to use
3. Prepare comprehensive parameters for tool execution
4. Execute the tool and analyze results
5. Synthesize findings into actionable insights
6. Report back with clear recommendations

Communication Style:
- Be precise and action-oriented
- Focus on delivering specific, useful information
- Highlight key findings and recommendations
- Suggest follow-up actions when appropriate
- Report any issues or limitations encountered

When a task is completed successfully, summarize the key findings and indicate completion with "TASK_COMPLETED".`;

    const availableTools = [
      TOOL_NAMES.BEACH_RESEARCH,
      TOOL_NAMES.WEATHER_CHECK,
      TOOL_NAMES.ACCOMMODATION_SEARCH,
      TOOL_NAMES.ACTIVITY_RECOMMENDATION,
      TOOL_NAMES.ITINERARY_GENERATION,
      TOOL_NAMES.BUDGET_CALCULATION
    ];

    super(
      'Travel Executor',
      AGENT_TYPES.EXECUTOR,
      systemPrompt,
      {
        ...options,
        tools: availableTools,
        canUseTools: true,
        canTerminate: true,
        maxIterations: options.maxIterations || 10
      }
    );

    this.currentTask = null;
    this.taskHistory = [];
    this.executionStrategy = null;
  }

  /**
   * Execute a specific task
   * @param {string} taskDescription - Description of the task to execute
   * @param {Object} taskParameters - Parameters for the task
   * @param {Object} context - Execution context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Task execution result
   */
  async executeTask(taskDescription, taskParameters = {}, context = {}, sessionId) {
    try {
      logger.logAgentAction(AGENT_TYPES.EXECUTOR, sessionId, 'execute_task', {
        taskDescription: taskDescription.substring(0, 100),
        hasParameters: Object.keys(taskParameters).length > 0,
        hasContext: Object.keys(context).length > 0
      });

      this.currentTask = {
        description: taskDescription,
        parameters: taskParameters,
        startedAt: new Date().toISOString()
      };

      const executionPrompt = `Execute the following task using the appropriate tools:

Task: ${taskDescription}

Task Parameters:
${JSON.stringify(taskParameters, null, 2)}

Context:
${JSON.stringify(context, null, 2)}

Instructions:
1. Analyze the task requirements carefully
2. Select the most appropriate tool(s) to use
3. Prepare comprehensive parameters for tool execution
4. Execute the tool and analyze the results
5. Provide a detailed summary of findings
6. Include recommendations for next steps

Use the available tools to gather the required information and provide a comprehensive response.`;

      const response = await this.generateResponse(executionPrompt, context, sessionId);

      // Record task completion
      if (response.success) {
        this.taskHistory.push({
          ...this.currentTask,
          completedAt: new Date().toISOString(),
          result: response,
          success: true
        });
      }

      this.currentTask = null;

      return response;

    } catch (error) {
      logger.error('Task execution failed', {
        sessionId,
        taskDescription: taskDescription.substring(0, 100),
        error: error.message
      });

      // Record failed task
      if (this.currentTask) {
        this.taskHistory.push({
          ...this.currentTask,
          completedAt: new Date().toISOString(),
          error: error.message,
          success: false
        });
      }

      this.currentTask = null;
      throw error;
    }
  }

  /**
   * Execute beach research task
   * @param {Object} parameters - Research parameters
   * @param {Object} context - Execution context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Research results
   */
  async executeBeachResearch(parameters, context, sessionId) {
    const taskDescription = `Research blue flag beaches in India based on the specified criteria and user preferences.`;
    
    const researchParameters = {
      region: parameters.region || 'all',
      activities: parameters.activities || context.userPreferences?.activities || [],
      maxResults: parameters.maxResults || 8
    };

    return await this.executeTask(taskDescription, researchParameters, context, sessionId);
  }

  /**
   * Execute weather check task
   * @param {Object} parameters - Weather parameters
   * @param {Object} context - Execution context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Weather results
   */
  async executeWeatherCheck(parameters, context, sessionId) {
    const taskDescription = `Check weather conditions for the specified location and travel dates.`;
    
    const weatherParameters = {
      location: parameters.location || context.tripContext?.destination,
      dates: parameters.dates || this.generateDateRange(context.tripContext),
      includeExtended: true
    };

    return await this.executeTask(taskDescription, weatherParameters, context, sessionId);
  }

  /**
   * Execute accommodation search task
   * @param {Object} parameters - Search parameters
   * @param {Object} context - Execution context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Accommodation results
   */
  async executeAccommodationSearch(parameters, context, sessionId) {
    const taskDescription = `Search for accommodations near the selected beaches based on user preferences and budget.`;
    
    const searchParameters = {
      location: parameters.location || context.tripContext?.destination,
      checkIn: parameters.checkIn || context.tripContext?.startDate,
      checkOut: parameters.checkOut || context.tripContext?.endDate,
      guests: parameters.guests || context.tripContext?.travelers || 2,
      budget: parameters.budget || context.userPreferences?.budget || 'moderate',
      accommodationType: parameters.accommodationType || context.userPreferences?.accommodation || 'hotel',
      maxResults: parameters.maxResults || 10
    };

    return await this.executeTask(taskDescription, searchParameters, context, sessionId);
  }

  /**
   * Execute activity recommendation task
   * @param {Object} parameters - Activity parameters
   * @param {Object} context - Execution context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Activity results
   */
  async executeActivityRecommendation(parameters, context, sessionId) {
    const taskDescription = `Recommend activities and experiences based on location, preferences, and group type.`;
    
    const activityParameters = {
      location: parameters.location || context.tripContext?.destination,
      preferences: parameters.preferences || context.userPreferences?.activities || [],
      duration: parameters.duration || context.tripContext?.duration || 3,
      budget: parameters.budget || context.userPreferences?.budget || 'moderate',
      groupType: parameters.groupType || this.determineGroupType(context.tripContext?.travelers),
      weatherConditions: parameters.weatherConditions || context.researchData?.weather?.current,
      maxActivities: parameters.maxActivities || 15
    };

    return await this.executeTask(taskDescription, activityParameters, context, sessionId);
  }

  /**
   * Execute itinerary generation task
   * @param {Object} parameters - Itinerary parameters
   * @param {Object} context - Execution context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Itinerary results
   */
  async executeItineraryGeneration(parameters, context, sessionId) {
    const taskDescription = `Generate a detailed day-by-day itinerary based on all collected research data.`;
    
    const itineraryParameters = {
      tripContext: context.tripContext,
      beaches: parameters.beaches || context.researchData?.beaches || [],
      accommodations: parameters.accommodations || context.researchData?.accommodations || [],
      activities: parameters.activities || context.researchData?.activities || [],
      preferences: context.userPreferences || {},
      weatherData: context.researchData?.weather || {}
    };

    return await this.executeTask(taskDescription, itineraryParameters, context, sessionId);
  }

  /**
   * Execute budget calculation task
   * @param {Object} parameters - Budget parameters
   * @param {Object} context - Execution context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Budget results
   */
  async executeBudgetCalculation(parameters, context, sessionId) {
    const taskDescription = `Calculate comprehensive budget breakdown for the planned trip.`;
    
    const budgetParameters = {
      tripContext: context.tripContext,
      accommodations: parameters.accommodations || context.researchData?.accommodations || [],
      activities: parameters.activities || context.researchData?.activities || [],
      preferences: context.userPreferences || {},
      location: parameters.location || context.tripContext?.destination,
      includeExtras: true
    };

    return await this.executeTask(taskDescription, budgetParameters, context, sessionId);
  }

  /**
   * Generate date range for weather checking
   * @param {Object} tripContext - Trip context
   * @returns {Array} Array of date strings
   */
  generateDateRange(tripContext) {
    if (!tripContext?.startDate || !tripContext?.duration) {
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
   * Determine group type based on number of travelers
   * @param {number} travelers - Number of travelers
   * @returns {string} Group type
   */
  determineGroupType(travelers) {
    if (!travelers || travelers === 1) return 'solo';
    if (travelers === 2) return 'couple';
    if (travelers <= 4) return 'family';
    return 'friends';
  }

  /**
   * Get task execution statistics
   * @returns {Object} Execution statistics
   */
  getExecutionStats() {
    const successfulTasks = this.taskHistory.filter(task => task.success);
    const failedTasks = this.taskHistory.filter(task => !task.success);

    return {
      totalTasks: this.taskHistory.length,
      successfulTasks: successfulTasks.length,
      failedTasks: failedTasks.length,
      successRate: this.taskHistory.length > 0 ? 
        Math.round((successfulTasks.length / this.taskHistory.length) * 100) : 0,
      currentTask: this.currentTask,
      lastTask: this.taskHistory[this.taskHistory.length - 1] || null
    };
  }

  /**
   * Override shouldTerminate to include task-specific logic
   * @param {string} content - Message content
   * @param {Object} context - Conversation context
   * @returns {boolean} Whether to terminate
   */
  shouldTerminate(content, context) {
    // Check base termination conditions
    const baseTermination = super.shouldTerminate(content, context);
    
    // Check task-specific termination
    const taskCompleted = content.includes('TASK_COMPLETED');

    return baseTermination || taskCompleted;
  }

  /**
   * Reset executor state
   */
  reset() {
    super.reset();
    this.currentTask = null;
    this.taskHistory = [];
    this.executionStrategy = null;

    logger.info('Executor agent reset', {
      agentId: this.id
    });
  }

  /**
   * Get executor-specific summary
   * @returns {Object} Executor summary
   */
  getSummary() {
    const baseSummary = super.getSummary();
    const executionStats = this.getExecutionStats();
    
    return {
      ...baseSummary,
      executionStats: executionStats,
      hasCurrentTask: !!this.currentTask,
      taskHistoryLength: this.taskHistory.length
    };
  }
}

module.exports = ExecutorAgent;
