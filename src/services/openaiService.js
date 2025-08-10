const OpenAI = require('openai');
const config = require('../config/environment');
const logger = require('../config/logger');
const { OPENAI_COSTS } = require('../utils/constants');

/**
 * OpenAI Service - Handles OpenAI API interactions
 */
class OpenAIService {
  constructor() {
    this.client = new OpenAI({
      apiKey: config.openai.apiKey,
    });
    
    this.model = config.openai.model;
    this.maxTokens = config.openai.maxTokens;
    this.temperature = config.openai.temperature;
  }

  /**
   * Create a chat completion
   * @param {Array} messages - Array of messages
   * @param {Array} tools - Available tools for function calling
   * @param {Object} options - Additional options
   * @returns {Promise<Object>} Chat completion response
   */
  async createChatCompletion(messages, tools = [], options = {}) {
    try {
      const requestOptions = {
        model: options.model || this.model,
        messages: messages,
        max_tokens: options.maxTokens || this.maxTokens,
        temperature: options.temperature || this.temperature,
        ...options
      };

      // Add tools if provided
      if (tools && tools.length > 0) {
        requestOptions.tools = tools;
        requestOptions.tool_choice = options.toolChoice || 'auto';
      }

      logger.debug('OpenAI request', { 
        model: requestOptions.model,
        messageCount: messages.length,
        toolCount: tools.length,
        maxTokens: requestOptions.max_tokens
      });

      const response = await this.client.chat.completions.create(requestOptions);

      // Calculate cost
      const cost = this.calculateCost(response.usage, requestOptions.model);

      logger.debug('OpenAI response', {
        model: response.model,
        usage: response.usage,
        cost: cost,
        hasToolCalls: !!response.choices[0]?.message?.tool_calls
      });

      return {
        ...response,
        cost: cost
      };

    } catch (error) {
      logger.error('OpenAI API error', {
        error: error.message,
        model: options.model || this.model,
        messageCount: messages.length
      });

      // Handle rate limit errors with exponential backoff
      if (error.status === 429) {
        const retryAfter = error.headers?.['retry-after'] || 60;
        logger.warn('Rate limit hit, implementing backoff', {
          retryAfter: retryAfter,
          error: error.message
        });

        // For now, just throw the error - in production you might want to implement retry logic
        throw new Error(`Rate limit exceeded. Please try again in ${retryAfter} seconds. ${error.message}`);
      }

      throw error;
    }
  }

  /**
   * Create a streaming chat completion
   * @param {Array} messages - Array of messages
   * @param {Array} tools - Available tools for function calling
   * @param {Object} options - Additional options
   * @returns {Promise<AsyncIterable>} Streaming response
   */
  async createStreamingChatCompletion(messages, tools = [], options = {}) {
    try {
      const requestOptions = {
        model: options.model || this.model,
        messages: messages,
        max_tokens: options.maxTokens || this.maxTokens,
        temperature: options.temperature || this.temperature,
        stream: true,
        ...options
      };

      // Add tools if provided
      if (tools && tools.length > 0) {
        requestOptions.tools = tools;
        requestOptions.tool_choice = options.toolChoice || 'auto';
      }

      logger.debug('OpenAI streaming request', { 
        model: requestOptions.model,
        messageCount: messages.length,
        toolCount: tools.length
      });

      return await this.client.chat.completions.create(requestOptions);

    } catch (error) {
      logger.error('OpenAI streaming API error', {
        error: error.message,
        model: options.model || this.model,
        messageCount: messages.length
      });
      throw error;
    }
  }

  /**
   * Calculate cost for OpenAI usage
   * @param {Object} usage - Usage statistics from OpenAI response
   * @param {string} model - Model used
   * @returns {number} Estimated cost in USD
   */
  calculateCost(usage, model) {
    if (!usage || !OPENAI_COSTS[model]) {
      return 0;
    }

    const costs = OPENAI_COSTS[model];
    const inputCost = (usage.prompt_tokens / 1000) * costs.input;
    const outputCost = (usage.completion_tokens / 1000) * costs.output;
    
    return inputCost + outputCost;
  }

  /**
   * Estimate token count for text (rough approximation)
   * @param {string} text - Text to estimate
   * @returns {number} Estimated token count
   */
  estimateTokens(text) {
    if (!text) return 0;
    // Rough approximation: 1 token ≈ 4 characters for English text
    return Math.ceil(text.length / 4);
  }

  /**
   * Format messages for OpenAI API with token management
   * @param {Array} conversationHistory - Conversation history
   * @param {string} systemPrompt - System prompt
   * @returns {Array} Formatted messages
   */
  formatMessages(conversationHistory, systemPrompt = null) {
    const messages = [];
    let totalTokens = 0;
    const maxTokens = 25000; // Leave room for response tokens

    // Add system message if provided
    if (systemPrompt) {
      const systemTokens = this.estimateTokens(systemPrompt);
      messages.push({
        role: 'system',
        content: systemPrompt
      });
      totalTokens += systemTokens;
    }

    // Add conversation history (reverse order to prioritize recent messages)
    const reversedHistory = [...conversationHistory].reverse();

    for (const msg of reversedHistory) {
      const messageTokens = this.estimateTokens(msg.content) +
                           this.estimateTokens(JSON.stringify(msg.tool_calls || {}));

      // Stop adding messages if we would exceed token limit
      if (totalTokens + messageTokens > maxTokens) {
        logger.warn('Truncating conversation history due to token limit', {
          totalTokens,
          messageTokens,
          maxTokens
        });
        break;
      }

      const message = {
        role: msg.role,
        content: msg.content || '', // Ensure content is never null
        ...(msg.tool_calls && { tool_calls: msg.tool_calls }),
        ...(msg.tool_call_id && { tool_call_id: msg.tool_call_id }),
        ...(msg.name && { name: msg.name }) // Add name for tool messages
      };

      messages.unshift(message); // Add to beginning to maintain chronological order
      totalTokens += messageTokens;
    }

    logger.debug('Formatted messages for OpenAI', {
      messageCount: messages.length,
      estimatedTokens: totalTokens
    });

    return messages;
  }

  /**
   * Process tool calls from OpenAI response
   * @param {Object} message - Message with tool calls
   * @returns {Array} Processed tool calls
   */
  processToolCalls(message) {
    if (!message.tool_calls) {
      return [];
    }

    return message.tool_calls.map(toolCall => ({
      id: toolCall.id,
      type: toolCall.type,
      function: {
        name: toolCall.function.name,
        arguments: JSON.parse(toolCall.function.arguments)
      }
    }));
  }

  /**
   * Create tool response message
   * @param {string} toolCallId - Tool call ID
   * @param {string} toolName - Tool name
   * @param {Object} result - Tool execution result
   * @returns {Object} Tool response message
   */
  createToolResponseMessage(toolCallId, toolName, result) {
    return {
      role: 'tool',
      tool_call_id: toolCallId,
      name: toolName,
      content: JSON.stringify(result)
    };
  }

  /**
   * Validate API key
   * @returns {Promise<boolean>} Whether API key is valid
   */
  async validateApiKey() {
    try {
      await this.client.models.list();
      return true;
    } catch (error) {
      logger.error('OpenAI API key validation failed', { error: error.message });
      return false;
    }
  }

  /**
   * Get available models
   * @returns {Promise<Array>} Available models
   */
  async getAvailableModels() {
    try {
      const response = await this.client.models.list();
      return response.data
        .filter(model => model.id.includes('gpt'))
        .map(model => ({
          id: model.id,
          created: model.created,
          owned_by: model.owned_by
        }));
    } catch (error) {
      logger.error('Failed to get available models', { error: error.message });
      return [];
    }
  }

  /**
   * Create embeddings
   * @param {string|Array} input - Text to embed
   * @param {string} model - Embedding model
   * @returns {Promise<Object>} Embeddings response
   */
  async createEmbeddings(input, model = 'text-embedding-ada-002') {
    try {
      const response = await this.client.embeddings.create({
        model: model,
        input: input
      });

      return response;
    } catch (error) {
      logger.error('OpenAI embeddings error', {
        error: error.message,
        model: model,
        inputType: typeof input
      });
      throw error;
    }
  }

  /**
   * Moderate content
   * @param {string} input - Content to moderate
   * @returns {Promise<Object>} Moderation response
   */
  async moderateContent(input) {
    try {
      const response = await this.client.moderations.create({
        input: input
      });

      return response;
    } catch (error) {
      logger.error('OpenAI moderation error', {
        error: error.message,
        inputLength: input.length
      });
      throw error;
    }
  }

  /**
   * Get usage statistics
   * @param {string} sessionId - Session ID
   * @returns {Object} Usage statistics
   */
  getUsageStats(sessionId) {
    // This would typically be stored in a database
    // For now, return mock statistics
    return {
      sessionId: sessionId,
      totalTokens: 0,
      totalCost: 0,
      requestCount: 0,
      averageTokensPerRequest: 0,
      lastRequest: null
    };
  }

  /**
   * Check if cost limit is exceeded
   * @param {string} sessionId - Session ID
   * @param {number} additionalCost - Additional cost to check
   * @returns {boolean} Whether cost limit would be exceeded
   */
  wouldExceedCostLimit(sessionId, additionalCost) {
    const stats = this.getUsageStats(sessionId);
    const costLimit = config.agent.costLimit;
    
    return (stats.totalCost + additionalCost) > costLimit;
  }

  /**
   * Create function calling schema
   * @param {Array} tools - Available tools
   * @returns {Array} Function calling schema
   */
  createFunctionSchema(tools) {
    return tools.map(tool => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.schema.function.parameters
      }
    }));
  }
}

// Create singleton instance
const openaiService = new OpenAIService();

module.exports = {
  OpenAIService,
  openaiService
};
