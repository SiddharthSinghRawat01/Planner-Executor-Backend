const express = require('express');
const { toolRegistry } = require('../tools');
const { openaiService } = require('../services/openaiService');
const { API_RESPONSE_CODES } = require('../utils/constants');
const config = require('../config/environment');
const logger = require('../config/logger');

const router = express.Router();

/**
 * GET /api/health
 * Basic health check
 */
router.get('/', async (req, res) => {
  try {
    const healthStatus = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
      environment: config.server.nodeEnv,
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      services: {
        api: 'healthy',
        openai: 'unknown',
        tools: 'unknown'
      }
    };

    // Check OpenAI service
    try {
      const isOpenAIValid = await openaiService.validateApiKey();
      healthStatus.services.openai = isOpenAIValid ? 'healthy' : 'unhealthy';
    } catch (error) {
      healthStatus.services.openai = 'unhealthy';
    }

    // Check tools
    try {
      const toolsHealth = await toolRegistry.healthCheck();
      healthStatus.services.tools = toolsHealth.overall;
      healthStatus.toolsDetail = toolsHealth;
    } catch (error) {
      healthStatus.services.tools = 'unhealthy';
    }

    // Determine overall status
    const allServicesHealthy = Object.values(healthStatus.services).every(status => status === 'healthy');
    healthStatus.status = allServicesHealthy ? 'healthy' : 'degraded';

    const statusCode = healthStatus.status === 'healthy' ? 
      API_RESPONSE_CODES.SUCCESS : 
      API_RESPONSE_CODES.SERVICE_UNAVAILABLE;

    res.status(statusCode).json(healthStatus);

  } catch (error) {
    logger.error('Health check failed', { error: error.message });

    res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Health check failed'
    });
  }
});

/**
 * GET /api/health/detailed
 * Detailed health check with component status
 */
router.get('/detailed', async (req, res) => {
  try {
    const detailedHealth = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      components: {
        server: {
          status: 'healthy',
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          cpu: process.cpuUsage(),
          nodeVersion: process.version,
          platform: process.platform
        },
        openai: {
          status: 'unknown',
          apiKeyValid: false,
          availableModels: []
        },
        tools: {
          status: 'unknown',
          totalTools: 0,
          healthyTools: 0,
          tools: {}
        },
        configuration: {
          status: 'healthy',
          environment: config.server.nodeEnv,
          port: config.server.port,
          logLevel: config.logging.level
        }
      }
    };

    // Check OpenAI service in detail
    try {
      const isApiKeyValid = await openaiService.validateApiKey();
      const availableModels = await openaiService.getAvailableModels();
      
      detailedHealth.components.openai = {
        status: isApiKeyValid ? 'healthy' : 'unhealthy',
        apiKeyValid: isApiKeyValid,
        availableModels: availableModels.slice(0, 5), // Limit to first 5 models
        modelCount: availableModels.length
      };
    } catch (error) {
      detailedHealth.components.openai = {
        status: 'unhealthy',
        error: error.message,
        apiKeyValid: false
      };
    }

    // Check tools in detail
    try {
      const toolsHealth = await toolRegistry.healthCheck();
      detailedHealth.components.tools = {
        status: toolsHealth.overall,
        totalTools: toolsHealth.totalTools,
        healthyTools: toolsHealth.healthyTools,
        tools: toolsHealth.tools,
        checkedAt: toolsHealth.checkedAt
      };
    } catch (error) {
      detailedHealth.components.tools = {
        status: 'unhealthy',
        error: error.message
      };
    }

    // Determine overall status
    const componentStatuses = Object.values(detailedHealth.components).map(comp => comp.status);
    const allHealthy = componentStatuses.every(status => status === 'healthy');
    const anyUnhealthy = componentStatuses.some(status => status === 'unhealthy');
    
    if (allHealthy) {
      detailedHealth.status = 'healthy';
    } else if (anyUnhealthy) {
      detailedHealth.status = 'unhealthy';
    } else {
      detailedHealth.status = 'degraded';
    }

    const statusCode = detailedHealth.status === 'healthy' ? 
      API_RESPONSE_CODES.SUCCESS : 
      detailedHealth.status === 'degraded' ? 
        API_RESPONSE_CODES.SERVICE_UNAVAILABLE : 
        API_RESPONSE_CODES.INTERNAL_ERROR;

    res.status(statusCode).json(detailedHealth);

  } catch (error) {
    logger.error('Detailed health check failed', { error: error.message });

    res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Detailed health check failed',
      message: error.message
    });
  }
});

/**
 * GET /api/health/tools
 * Tools-specific health check
 */
router.get('/tools', async (req, res) => {
  try {
    const toolsHealth = await toolRegistry.healthCheck();
    
    res.status(API_RESPONSE_CODES.SUCCESS).json({
      success: true,
      ...toolsHealth
    });

  } catch (error) {
    logger.error('Tools health check failed', { error: error.message });

    res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
      success: false,
      error: 'Tools health check failed',
      message: error.message
    });
  }
});

/**
 * GET /api/health/openai
 * OpenAI service health check
 */
router.get('/openai', async (req, res) => {
  try {
    const isApiKeyValid = await openaiService.validateApiKey();
    const availableModels = await openaiService.getAvailableModels();

    res.status(API_RESPONSE_CODES.SUCCESS).json({
      success: true,
      status: isApiKeyValid ? 'healthy' : 'unhealthy',
      apiKeyValid: isApiKeyValid,
      availableModels: availableModels,
      modelCount: availableModels.length,
      checkedAt: new Date().toISOString()
    });

  } catch (error) {
    logger.error('OpenAI health check failed', { error: error.message });

    res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
      success: false,
      status: 'unhealthy',
      error: error.message,
      checkedAt: new Date().toISOString()
    });
  }
});

/**
 * GET /api/health/metrics
 * System metrics
 */
router.get('/metrics', (req, res) => {
  try {
    const metrics = {
      timestamp: new Date().toISOString(),
      system: {
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        cpu: process.cpuUsage(),
        platform: process.platform,
        nodeVersion: process.version,
        pid: process.pid
      },
      application: {
        environment: config.server.nodeEnv,
        port: config.server.port,
        logLevel: config.logging.level
      },
      tools: {
        totalRegistered: toolRegistry.getAllTools().length,
        toolNames: toolRegistry.getAllTools().map(tool => tool.name)
      }
    };

    res.status(API_RESPONSE_CODES.SUCCESS).json({
      success: true,
      metrics: metrics
    });

  } catch (error) {
    logger.error('Metrics collection failed', { error: error.message });

    res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
      success: false,
      error: 'Metrics collection failed',
      message: error.message
    });
  }
});

module.exports = router;
