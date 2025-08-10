const { v4: uuidv4 } = require('uuid');
const { AGENT_TYPES, AGENT_STATES } = require('../utils/constants');
const { openaiService } = require('../services/openaiService');
const { toolRegistry } = require('../tools');
const logger = require('../config/logger');

/**
 * Base Agent class - Foundation for all agent types
 */
class BaseAgent {
  constructor(name, role, systemPrompt, options = {}) {
    this.id = uuidv4();
    this.name = name;
    this.role = role;
    this.systemPrompt = systemPrompt;
    this.state = AGENT_STATES.IDLE;
    
    // Configuration
    this.maxIterations = options.maxIterations || 10;
    this.temperature = options.temperature || 0.7;
    this.model = options.model || 'gpt-4-1106-preview';
    this.tools = options.tools || [];
    
    // Conversation management
    this.conversationHistory = [];
    this.currentIteration = 0;
    
    // Capabilities
    this.canUseTools = options.canUseTools !== false;
    this.canTerminate = options.canTerminate !== false;
    
    logger.info('Agent created', {
      agentId: this.id,
      name: this.name,
      role: this.role,
      canUseTools: this.canUseTools,
      toolCount: this.tools.length
    });
  }

  /**
   * Generate response to a message
   * @param {string} message - Input message
   * @param {Object} context - Conversation context
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Agent response
   */
  async generateResponse(message, context = {}, sessionId) {
    try {
      this.state = AGENT_STATES.PLANNING;
      this.currentIteration++;

      logger.logAgentAction(this.role, sessionId, 'generate_response', {
        iteration: this.currentIteration,
        messageLength: message.length,
        hasContext: Object.keys(context).length > 0
      });

      // Add user message to conversation history
      this.addMessage('user', message);

      // Prepare messages for OpenAI
      const messages = this.prepareMessages(context);

      // Get available tools
      const availableTools = this.getAvailableTools();

      // Generate response
      const response = await openaiService.createChatCompletion(
        messages,
        availableTools,
        {
          model: this.model,
          temperature: this.temperature
        }
      );

      // Process the response
      const result = await this.processResponse(response, sessionId, context);

      this.state = AGENT_STATES.IDLE;

      return result;

    } catch (error) {
      this.state = AGENT_STATES.ERROR;
      logger.error('Agent response generation failed', {
        agentId: this.id,
        sessionId,
        error: error.message,
        iteration: this.currentIteration
      });

      return {
        success: false,
        error: error.message,
        agent: this.name,
        requiresHumanInput: true
      };
    }
  }

  /**
   * Process OpenAI response
   * @param {Object} response - OpenAI response
   * @param {string} sessionId - Session identifier
   * @param {Object} context - Conversation context
   * @returns {Promise<Object>} Processed response
   */
  async processResponse(response, sessionId, context) {
    const message = response.choices[0].message;
    const toolCalls = openaiService.processToolCalls(message);

    // Add assistant message to history with proper tool_calls format
    this.addMessage('assistant', message.content, {
      tool_calls: message.tool_calls, // Use tool_calls (with underscore) for OpenAI format
      usage: response.usage,
      cost: response.cost
    });

    // If there are tool calls, execute them
    if (toolCalls.length > 0 && this.canUseTools) {
      return await this.executeToolCalls(toolCalls, sessionId, context);
    }

    // Check for termination
    const shouldTerminate = this.shouldTerminate(message.content || '', context);

    return {
      success: true,
      content: message.content || '',
      agent: this.name,
      role: this.role,
      toolCalls: toolCalls,
      shouldTerminate: shouldTerminate,
      usage: response.usage,
      cost: response.cost,
      iteration: this.currentIteration
    };
  }

  /**
   * Execute tool calls
   * @param {Array} toolCalls - Tool calls to execute
   * @param {string} sessionId - Session identifier
   * @param {Object} context - Conversation context
   * @returns {Promise<Object>} Tool execution results
   */
  async executeToolCalls(toolCalls, sessionId, context) {
    this.state = AGENT_STATES.EXECUTING;
    const toolResults = [];

    for (const toolCall of toolCalls) {
      try {
        logger.info('Executing tool call', {
          agentId: this.id,
          sessionId,
          toolName: toolCall.function.name,
          toolCallId: toolCall.id
        });

        // Execute the tool
        const result = await toolRegistry.executeTool(
          toolCall.function.name,
          toolCall.function.arguments,
          sessionId
        );

        toolResults.push({
          toolCallId: toolCall.id,
          toolName: toolCall.function.name,
          result: result
        });

        // Add tool response to conversation history
        const toolResponseMessage = openaiService.createToolResponseMessage(
          toolCall.id,
          toolCall.function.name,
          result
        );
        this.addMessage('tool', toolResponseMessage.content, {
          tool_call_id: toolCall.id, // Use tool_call_id (with underscore) for OpenAI format
          name: toolCall.function.name // Add name property for tool messages
        });

      } catch (error) {
        logger.error('Tool execution failed', {
          agentId: this.id,
          sessionId,
          toolName: toolCall.function.name,
          error: error.message
        });

        toolResults.push({
          toolCallId: toolCall.id,
          toolName: toolCall.function.name,
          error: error.message
        });
      }
    }

    // Generate follow-up response after tool execution
    logger.info('Generating follow-up response after tool execution', {
      agentId: this.id,
      sessionId,
      toolResultsCount: toolResults.length
    });

    const followUpResponse = await this.generateFollowUpResponse(toolResults, sessionId, context);

    return {
      success: true,
      content: followUpResponse.content,
      agent: this.name,
      role: this.role,
      toolResults: toolResults,
      shouldTerminate: followUpResponse.shouldTerminate,
      usage: followUpResponse.usage,
      cost: followUpResponse.cost,
      iteration: this.currentIteration
    };
  }

  /**
   * Generate follow-up response after tool execution
   * @param {Array} toolResults - Tool execution results
   * @param {string} sessionId - Session identifier
   * @param {Object} context - Conversation context
   * @returns {Promise<Object>} Follow-up response
   */
  async generateFollowUpResponse(toolResults, sessionId, context) {
    logger.info('Starting follow-up response generation', {
      agentId: this.id,
      sessionId,
      toolResultsCount: toolResults.length
    });

    const messages = this.prepareMessages(context);

    const response = await openaiService.createChatCompletion(
      messages,
      [], // No tools for follow-up response
      {
        model: this.model,
        temperature: this.temperature
      }
    );

    logger.info('Follow-up response generated', {
      agentId: this.id,
      sessionId,
      responseLength: response.choices[0].message.content?.length || 0
    });

    const message = response.choices[0].message;
    this.addMessage('assistant', message.content, {
      usage: response.usage,
      cost: response.cost,
      isFollowUp: true
    });

    return {
      content: message.content || '',
      shouldTerminate: this.shouldTerminate(message.content || '', context),
      usage: response.usage,
      cost: response.cost
    };
  }

  /**
   * Prepare messages for OpenAI API
   * @param {Object} context - Conversation context
   * @returns {Array} Formatted messages
   */
  prepareMessages(context) {
    const systemPrompt = this.buildSystemPrompt(context);
    return openaiService.formatMessages(this.conversationHistory, systemPrompt);
  }

  /**
   * Build system prompt with context
   * @param {Object} context - Conversation context
   * @returns {string} System prompt
   */
  buildSystemPrompt(context) {
    let prompt = this.systemPrompt;

    // Add context information
    if (context.tripContext) {
      prompt += `\n\nTrip Context: ${JSON.stringify(context.tripContext, null, 2)}`;
    }

    if (context.currentTask) {
      prompt += `\n\nCurrent Task: ${context.currentTask}`;
    }

    // Add available tools information
    if (this.canUseTools && this.tools.length > 0) {
      const toolDescriptions = this.tools.map(toolName => {
        const tool = toolRegistry.getTool(toolName);
        return tool ? `- ${tool.name}: ${tool.description}` : '';
      }).filter(desc => desc).join('\n');

      prompt += `\n\nAvailable Tools:\n${toolDescriptions}`;
    }

    return prompt;
  }

  /**
   * Get available tools for this agent
   * @returns {Array} Available tool schemas
   */
  getAvailableTools() {
    if (!this.canUseTools || this.tools.length === 0) {
      return [];
    }

    return this.tools.map(toolName => {
      const tool = toolRegistry.getTool(toolName);
      return tool ? tool.schema : null;
    }).filter(schema => schema !== null);
  }

  /**
   * Add message to conversation history
   * @param {string} role - Message role
   * @param {string} content - Message content
   * @param {Object} metadata - Additional metadata
   */
  addMessage(role, content, metadata = {}) {
    // Ensure content is never null or undefined
    const safeContent = content || '';

    this.conversationHistory.push({
      id: uuidv4(),
      role,
      content: safeContent,
      timestamp: new Date().toISOString(),
      ...metadata
    });

    // Limit conversation history to prevent token limit issues
    if (this.conversationHistory.length > 20) {
      // Keep first 2 messages (system context) and last 15 messages
      const firstMessages = this.conversationHistory.slice(0, 2);
      const recentMessages = this.conversationHistory.slice(-15);
      this.conversationHistory = [...firstMessages, ...recentMessages];
    }
  }

  /**
   * Check if conversation should terminate
   * @param {string} content - Message content
   * @param {Object} context - Conversation context
   * @returns {boolean} Whether to terminate
   */
  shouldTerminate(content, context) {
    if (!this.canTerminate) return false;

    // Check for explicit termination signals
    const terminationSignals = [
      'TERMINATE',
      'TASK_COMPLETE',
      'CONVERSATION_END'
    ];

    const hasTerminationSignal = terminationSignals.some(signal => 
      content.toUpperCase().includes(signal)
    );

    // Check iteration limit
    const exceededIterations = this.currentIteration >= this.maxIterations;

    // Check if task is complete based on context
    const taskComplete = context.allTasksComplete || false;

    return hasTerminationSignal || exceededIterations || taskComplete;
  }

  /**
   * Reset agent state
   */
  reset() {
    this.conversationHistory = [];
    this.currentIteration = 0;
    this.state = AGENT_STATES.IDLE;

    logger.info('Agent reset', {
      agentId: this.id,
      name: this.name
    });
  }

  /**
   * Get agent summary
   * @returns {Object} Agent summary
   */
  getSummary() {
    return {
      id: this.id,
      name: this.name,
      role: this.role,
      state: this.state,
      currentIteration: this.currentIteration,
      maxIterations: this.maxIterations,
      conversationLength: this.conversationHistory.length,
      canUseTools: this.canUseTools,
      toolCount: this.tools.length,
      canTerminate: this.canTerminate
    };
  }

  /**
   * Get conversation history
   * @param {number} limit - Maximum number of messages to return
   * @returns {Array} Conversation history
   */
  getConversationHistory(limit = null) {
    if (limit) {
      return this.conversationHistory.slice(-limit);
    }
    return [...this.conversationHistory];
  }

  /**
   * Calculate total cost for this agent
   * @returns {number} Total cost
   */
  getTotalCost() {
    return this.conversationHistory
      .filter(msg => msg.cost)
      .reduce((total, msg) => total + msg.cost, 0);
  }

  /**
   * Get usage statistics
   * @returns {Object} Usage statistics
   */
  getUsageStats() {
    const messagesWithUsage = this.conversationHistory.filter(msg => msg.usage);
    
    const totalTokens = messagesWithUsage.reduce((total, msg) => 
      total + (msg.usage.total_tokens || 0), 0);
    
    const totalCost = this.getTotalCost();

    return {
      totalMessages: this.conversationHistory.length,
      totalTokens: totalTokens,
      totalCost: totalCost,
      averageTokensPerMessage: messagesWithUsage.length > 0 ? 
        Math.round(totalTokens / messagesWithUsage.length) : 0,
      iterations: this.currentIteration
    };
  }
}

module.exports = BaseAgent;
