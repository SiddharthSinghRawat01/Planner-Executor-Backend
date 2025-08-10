const BeachResearchTool = require('./beachResearch');
const WeatherCheckTool = require('./weatherCheck');
const AccommodationSearchTool = require('./accommodationSearch');
const ActivityRecommendationTool = require('./activityRecommendation');
const ItineraryGenerationTool = require('./itineraryGeneration');
const BudgetCalculationTool = require('./budgetCalculation');

const { TOOL_NAMES } = require('../utils/constants');
const logger = require('../config/logger');

/**
 * Tool Registry - Manages all available tools for the travel agent
 */
class ToolRegistry {
  constructor() {
    this.tools = new Map();
    this.initializeTools();
  }

  /**
   * Initialize all tools
   */
  initializeTools() {
    const toolClasses = [
      BeachResearchTool,
      WeatherCheckTool,
      AccommodationSearchTool,
      ActivityRecommendationTool,
      ItineraryGenerationTool,
      BudgetCalculationTool
    ];

    toolClasses.forEach(ToolClass => {
      const tool = new ToolClass();
      this.tools.set(tool.name, tool);
      logger.info('Tool registered', { toolName: tool.name });
    });

    logger.info('Tool registry initialized', { 
      totalTools: this.tools.size,
      tools: Array.from(this.tools.keys())
    });
  }

  /**
   * Get a tool by name
   * @param {string} toolName - Name of the tool
   * @returns {Object|null} Tool instance or null if not found
   */
  getTool(toolName) {
    return this.tools.get(toolName) || null;
  }

  /**
   * Get all available tools
   * @returns {Array} Array of all tool instances
   */
  getAllTools() {
    return Array.from(this.tools.values());
  }

  /**
   * Get tool schemas for function calling
   * @returns {Array} Array of tool schemas
   */
  getToolSchemas() {
    return this.getAllTools().map(tool => tool.schema);
  }

  /**
   * Execute a tool by name
   * @param {string} toolName - Name of the tool to execute
   * @param {Object} parameters - Tool parameters
   * @param {string} sessionId - Session identifier
   * @returns {Promise<Object>} Tool execution result
   */
  async executeTool(toolName, parameters, sessionId) {
    const tool = this.getTool(toolName);
    
    if (!tool) {
      const error = `Tool not found: ${toolName}`;
      logger.error('Tool execution failed', { toolName, error, sessionId });
      throw new Error(error);
    }

    try {
      logger.info('Executing tool', { toolName, sessionId, parameters: Object.keys(parameters) });
      const result = await tool.execute(parameters, sessionId);
      
      logger.info('Tool execution completed', { 
        toolName, 
        sessionId, 
        success: result.success,
        hasError: !!result.error
      });
      
      return result;
    } catch (error) {
      logger.error('Tool execution error', { 
        toolName, 
        sessionId, 
        error: error.message,
        stack: error.stack
      });
      
      return {
        success: false,
        error: error.message,
        toolName: toolName
      };
    }
  }

  /**
   * Get tool information
   * @param {string} toolName - Name of the tool
   * @returns {Object|null} Tool information
   */
  getToolInfo(toolName) {
    const tool = this.getTool(toolName);
    
    if (!tool) {
      return null;
    }

    return {
      name: tool.name,
      description: tool.description,
      schema: tool.schema,
      parameters: tool.schema.function.parameters
    };
  }

  /**
   * Get tools by category
   * @param {string} category - Tool category
   * @returns {Array} Tools in the category
   */
  getToolsByCategory(category) {
    const categoryMapping = {
      research: [TOOL_NAMES.BEACH_RESEARCH, TOOL_NAMES.WEATHER_CHECK],
      booking: [TOOL_NAMES.ACCOMMODATION_SEARCH],
      planning: [TOOL_NAMES.ACTIVITY_RECOMMENDATION, TOOL_NAMES.ITINERARY_GENERATION],
      financial: [TOOL_NAMES.BUDGET_CALCULATION]
    };

    const toolNames = categoryMapping[category] || [];
    return toolNames.map(name => this.getTool(name)).filter(tool => tool !== null);
  }

  /**
   * Validate tool parameters
   * @param {string} toolName - Name of the tool
   * @param {Object} parameters - Parameters to validate
   * @returns {Object} Validation result
   */
  validateToolParameters(toolName, parameters) {
    const tool = this.getTool(toolName);
    
    if (!tool) {
      return {
        valid: false,
        errors: [`Tool not found: ${toolName}`]
      };
    }

    const schema = tool.schema.function.parameters;
    const required = schema.required || [];
    const properties = schema.properties || {};
    
    const errors = [];
    const warnings = [];

    // Check required parameters
    required.forEach(param => {
      if (!(param in parameters)) {
        errors.push(`Missing required parameter: ${param}`);
      }
    });

    // Check parameter types and constraints
    Object.keys(parameters).forEach(param => {
      if (!(param in properties)) {
        warnings.push(`Unknown parameter: ${param}`);
        return;
      }

      const paramSchema = properties[param];
      const value = parameters[param];

      // Type checking
      if (paramSchema.type === 'string' && typeof value !== 'string') {
        errors.push(`Parameter ${param} must be a string`);
      } else if (paramSchema.type === 'number' && typeof value !== 'number') {
        errors.push(`Parameter ${param} must be a number`);
      } else if (paramSchema.type === 'array' && !Array.isArray(value)) {
        errors.push(`Parameter ${param} must be an array`);
      } else if (paramSchema.type === 'object' && typeof value !== 'object') {
        errors.push(`Parameter ${param} must be an object`);
      }

      // Enum checking
      if (paramSchema.enum && !paramSchema.enum.includes(value)) {
        errors.push(`Parameter ${param} must be one of: ${paramSchema.enum.join(', ')}`);
      }

      // Range checking for numbers
      if (paramSchema.type === 'number') {
        if (paramSchema.minimum !== undefined && value < paramSchema.minimum) {
          errors.push(`Parameter ${param} must be at least ${paramSchema.minimum}`);
        }
        if (paramSchema.maximum !== undefined && value > paramSchema.maximum) {
          errors.push(`Parameter ${param} must be at most ${paramSchema.maximum}`);
        }
      }
    });

    return {
      valid: errors.length === 0,
      errors: errors,
      warnings: warnings
    };
  }

  /**
   * Get tool execution statistics
   * @returns {Object} Execution statistics
   */
  getExecutionStats() {
    // This would typically be stored in a database or cache
    // For now, return mock statistics
    return {
      totalExecutions: 0,
      successRate: 100,
      averageExecutionTime: 0,
      toolUsage: Object.fromEntries(
        Array.from(this.tools.keys()).map(name => [name, 0])
      )
    };
  }

  /**
   * Health check for all tools
   * @returns {Promise<Object>} Health check results
   */
  async healthCheck() {
    const results = {};
    
    for (const [toolName, tool] of this.tools) {
      try {
        // Perform a basic health check (could be extended)
        results[toolName] = {
          status: 'healthy',
          description: tool.description,
          lastChecked: new Date().toISOString()
        };
      } catch (error) {
        results[toolName] = {
          status: 'unhealthy',
          error: error.message,
          lastChecked: new Date().toISOString()
        };
      }
    }

    const healthyCount = Object.values(results).filter(r => r.status === 'healthy').length;
    const totalCount = Object.keys(results).length;

    return {
      overall: healthyCount === totalCount ? 'healthy' : 'degraded',
      healthyTools: healthyCount,
      totalTools: totalCount,
      tools: results,
      checkedAt: new Date().toISOString()
    };
  }

  /**
   * Get tool recommendations based on context
   * @param {Object} context - Context information
   * @returns {Array} Recommended tools
   */
  getRecommendedTools(context) {
    const recommendations = [];
    
    // Basic recommendation logic
    if (!context.beaches || context.beaches.length === 0) {
      recommendations.push(TOOL_NAMES.BEACH_RESEARCH);
    }
    
    if (!context.weather) {
      recommendations.push(TOOL_NAMES.WEATHER_CHECK);
    }
    
    if (!context.accommodations || context.accommodations.length === 0) {
      recommendations.push(TOOL_NAMES.ACCOMMODATION_SEARCH);
    }
    
    if (!context.activities || context.activities.length === 0) {
      recommendations.push(TOOL_NAMES.ACTIVITY_RECOMMENDATION);
    }
    
    if (context.beaches && context.activities && !context.itinerary) {
      recommendations.push(TOOL_NAMES.ITINERARY_GENERATION);
    }
    
    if (context.accommodations && context.activities && !context.budget) {
      recommendations.push(TOOL_NAMES.BUDGET_CALCULATION);
    }

    return recommendations.map(name => this.getToolInfo(name)).filter(info => info !== null);
  }
}

// Create singleton instance
const toolRegistry = new ToolRegistry();

module.exports = {
  ToolRegistry,
  toolRegistry,
  // Export individual tools for direct access if needed
  BeachResearchTool,
  WeatherCheckTool,
  AccommodationSearchTool,
  ActivityRecommendationTool,
  ItineraryGenerationTool,
  BudgetCalculationTool
};
