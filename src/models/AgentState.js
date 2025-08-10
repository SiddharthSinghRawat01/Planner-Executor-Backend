const { v4: uuidv4 } = require('uuid');
const fs = require('fs').promises;
const path = require('path');
const { 
  AGENT_STATES, 
  TASK_STATUS, 
  SESSION_STATES,
  ERROR_TYPES 
} = require('../utils/constants');
const logger = require('../config/logger');

/**
 * AgentState class manages the state of agent conversations and trip planning
 */
class AgentState {
  constructor(sessionId = null) {
    this.sessionId = sessionId || uuidv4();
    this.createdAt = new Date().toISOString();
    this.updatedAt = new Date().toISOString();
    this.sessionState = SESSION_STATES.ACTIVE;
    
    // Agent state
    this.currentAgent = null;
    this.agentState = AGENT_STATES.IDLE;
    this.conversationHistory = [];
    this.iterationCount = 0;
    this.maxIterations = 20;
    
    // Trip context
    this.tripContext = {
      originalRequest: null,
      destination: null,
      duration: null,
      startDate: null,
      endDate: null,
      travelers: 1,
      preferences: {},
      budget: null
    };
    
    // Task management
    this.tasks = [];
    this.completedTasks = [];
    this.currentTask = null;
    this.pendingActions = [];
    
    // Research data
    this.researchData = {
      beaches: [],
      weather: {},
      accommodations: [],
      activities: [],
      itinerary: null,
      budgetBreakdown: null
    };
    
    // User preferences
    this.userPreferences = {
      budget: 'moderate',
      accommodation: 'hotel',
      activities: [],
      dietary: [],
      accessibility: false,
      travelStyle: 'balanced'
    };
    
    // Cost tracking
    this.costTracking = {
      totalTokens: 0,
      totalCost: 0.0,
      apiCalls: 0,
      costLimit: 10.0
    };
    
    // Error handling
    this.errors = [];
    this.warnings = [];
    
    // Persistence settings
    this.persistenceEnabled = true;
    this.autoSave = true;
  }

  /**
   * Update the current agent and state
   * @param {string} agentType - Type of agent (planner/executor)
   * @param {string} state - Agent state
   */
  updateAgentState(agentType, state) {
    this.currentAgent = agentType;
    this.agentState = state;
    this.updatedAt = new Date().toISOString();
    
    logger.logAgentAction(agentType, this.sessionId, 'state_change', { 
      newState: state,
      iterationCount: this.iterationCount 
    });
    
    if (this.autoSave) {
      this.save().catch(err => logger.error('Auto-save failed', err));
    }
  }

  /**
   * Add a message to conversation history
   * @param {string} role - Message role (user/assistant/system)
   * @param {string} content - Message content
   * @param {Object} metadata - Additional metadata
   */
  addMessage(role, content, metadata = {}) {
    const message = {
      id: uuidv4(),
      role,
      content,
      timestamp: new Date().toISOString(),
      metadata
    };
    
    this.conversationHistory.push(message);
    this.updatedAt = new Date().toISOString();
    
    // Limit conversation history to prevent memory issues
    if (this.conversationHistory.length > 100) {
      this.conversationHistory = this.conversationHistory.slice(-80);
    }
    
    if (this.autoSave) {
      this.save().catch(err => logger.error('Auto-save failed', err));
    }
    
    return message.id;
  }

  /**
   * Add a new task
   * @param {string} type - Task type
   * @param {string} description - Task description
   * @param {Object} parameters - Task parameters
   * @param {number} priority - Task priority (1-10)
   */
  addTask(type, description, parameters = {}, priority = 5) {
    const task = {
      id: uuidv4(),
      type,
      description,
      parameters,
      priority,
      status: TASK_STATUS.PENDING,
      createdAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
      result: null,
      error: null
    };
    
    this.tasks.push(task);
    this.tasks.sort((a, b) => b.priority - a.priority);
    this.updatedAt = new Date().toISOString();
    
    logger.info('Task added', { 
      sessionId: this.sessionId, 
      taskId: task.id, 
      type, 
      description 
    });
    
    if (this.autoSave) {
      this.save().catch(err => logger.error('Auto-save failed', err));
    }
    
    return task.id;
  }

  /**
   * Update task status
   * @param {string} taskId - Task ID
   * @param {string} status - New status
   * @param {Object} result - Task result
   * @param {Error} error - Task error
   */
  updateTask(taskId, status, result = null, error = null) {
    const task = this.tasks.find(t => t.id === taskId);
    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }
    
    task.status = status;
    task.result = result;
    task.error = error;
    
    if (status === TASK_STATUS.IN_PROGRESS && !task.startedAt) {
      task.startedAt = new Date().toISOString();
    }
    
    if ([TASK_STATUS.COMPLETED, TASK_STATUS.FAILED, TASK_STATUS.SKIPPED].includes(status)) {
      task.completedAt = new Date().toISOString();
      
      // Move to completed tasks
      this.completedTasks.push(task);
      this.tasks = this.tasks.filter(t => t.id !== taskId);
      
      // Clear current task if it's this one
      if (this.currentTask === taskId) {
        this.currentTask = null;
      }
    }
    
    this.updatedAt = new Date().toISOString();
    
    logger.info('Task updated', { 
      sessionId: this.sessionId, 
      taskId, 
      status, 
      hasResult: !!result,
      hasError: !!error 
    });
    
    if (this.autoSave) {
      this.save().catch(err => logger.error('Auto-save failed', err));
    }
  }

  /**
   * Get next pending task
   * @returns {Object|null} Next task or null
   */
  getNextTask() {
    const pendingTasks = this.tasks.filter(t => t.status === TASK_STATUS.PENDING);
    return pendingTasks.length > 0 ? pendingTasks[0] : null;
  }

  /**
   * Update trip context
   * @param {Object} updates - Context updates
   */
  updateTripContext(updates) {
    this.tripContext = { ...this.tripContext, ...updates };
    this.updatedAt = new Date().toISOString();
    
    logger.info('Trip context updated', { 
      sessionId: this.sessionId, 
      updates: Object.keys(updates) 
    });
    
    if (this.autoSave) {
      this.save().catch(err => logger.error('Auto-save failed', err));
    }
  }

  /**
   * Update research data
   * @param {string} category - Data category
   * @param {Object} data - Research data
   */
  updateResearchData(category, data) {
    this.researchData[category] = data;
    this.updatedAt = new Date().toISOString();
    
    logger.info('Research data updated', { 
      sessionId: this.sessionId, 
      category, 
      dataSize: Array.isArray(data) ? data.length : Object.keys(data).length 
    });
    
    if (this.autoSave) {
      this.save().catch(err => logger.error('Auto-save failed', err));
    }
  }

  /**
   * Track cost usage
   * @param {number} tokens - Tokens used
   * @param {number} cost - Cost incurred
   */
  trackCost(tokens, cost) {
    this.costTracking.totalTokens += tokens;
    this.costTracking.totalCost += cost;
    this.costTracking.apiCalls += 1;
    
    logger.logCostTracking(this.sessionId, tokens, cost, 'openai');
    
    // Check cost limit
    if (this.costTracking.totalCost > this.costTracking.costLimit) {
      this.addError(ERROR_TYPES.COST_LIMIT_ERROR, 
        `Cost limit exceeded: $${this.costTracking.totalCost.toFixed(2)}`);
      this.sessionState = SESSION_STATES.ERROR;
    }
    
    this.updatedAt = new Date().toISOString();
    
    if (this.autoSave) {
      this.save().catch(err => logger.error('Auto-save failed', err));
    }
  }

  /**
   * Add an error
   * @param {string} type - Error type
   * @param {string} message - Error message
   * @param {Object} details - Error details
   */
  addError(type, message, details = {}) {
    const error = {
      id: uuidv4(),
      type,
      message,
      details,
      timestamp: new Date().toISOString()
    };
    
    this.errors.push(error);
    this.updatedAt = new Date().toISOString();
    
    logger.error('Agent state error', { 
      sessionId: this.sessionId, 
      errorType: type, 
      message, 
      details 
    });
    
    if (this.autoSave) {
      this.save().catch(err => logger.error('Auto-save failed', err));
    }
    
    return error.id;
  }

  /**
   * Check if session is valid and active
   * @returns {boolean} Session validity
   */
  isValid() {
    const now = new Date();
    const updated = new Date(this.updatedAt);
    const hoursSinceUpdate = (now - updated) / (1000 * 60 * 60);
    
    // Session expires after 24 hours of inactivity
    if (hoursSinceUpdate > 24) {
      this.sessionState = SESSION_STATES.EXPIRED;
      return false;
    }
    
    return this.sessionState === SESSION_STATES.ACTIVE;
  }

  /**
   * Get session summary
   * @returns {Object} Session summary
   */
  getSummary() {
    return {
      sessionId: this.sessionId,
      sessionState: this.sessionState,
      agentState: this.agentState,
      currentAgent: this.currentAgent,
      iterationCount: this.iterationCount,
      tasksCompleted: this.completedTasks.length,
      tasksPending: this.tasks.length,
      conversationLength: this.conversationHistory.length,
      costTracking: this.costTracking,
      hasErrors: this.errors.length > 0,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }

  /**
   * Save state to file
   * @returns {Promise<void>}
   */
  async save() {
    if (!this.persistenceEnabled) return;
    
    try {
      const stateDir = path.join(__dirname, '../../agent-states');
      await fs.mkdir(stateDir, { recursive: true });
      
      const filePath = path.join(stateDir, `${this.sessionId}.json`);
      const stateData = JSON.stringify(this, null, 2);
      
      await fs.writeFile(filePath, stateData, 'utf8');
      
      logger.debug('Agent state saved', { sessionId: this.sessionId });
    } catch (error) {
      logger.error('Failed to save agent state', { 
        sessionId: this.sessionId, 
        error: error.message 
      });
      throw error;
    }
  }

  /**
   * Load state from file
   * @param {string} sessionId - Session ID to load
   * @returns {Promise<AgentState>} Loaded agent state
   */
  static async load(sessionId) {
    try {
      const filePath = path.join(__dirname, '../../agent-states', `${sessionId}.json`);
      const stateData = await fs.readFile(filePath, 'utf8');
      const data = JSON.parse(stateData);
      
      // Create new instance and copy data
      const state = new AgentState();
      Object.assign(state, data);
      
      logger.debug('Agent state loaded', { sessionId });
      
      return state;
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error(`Session not found: ${sessionId}`);
      }
      logger.error('Failed to load agent state', { 
        sessionId, 
        error: error.message 
      });
      throw error;
    }
  }

  /**
   * Delete state file
   * @returns {Promise<void>}
   */
  async delete() {
    try {
      const filePath = path.join(__dirname, '../../agent-states', `${this.sessionId}.json`);
      await fs.unlink(filePath);
      
      logger.info('Agent state deleted', { sessionId: this.sessionId });
    } catch (error) {
      if (error.code !== 'ENOENT') {
        logger.error('Failed to delete agent state', { 
          sessionId: this.sessionId, 
          error: error.message 
        });
        throw error;
      }
    }
  }
}

module.exports = AgentState;
