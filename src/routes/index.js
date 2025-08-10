const express = require('express');
const travelRoutes = require('./travelRoutes');
const healthRoutes = require('./healthRoutes');
const { API_RESPONSE_CODES } = require('../utils/constants');

const router = express.Router();

// API Documentation endpoint
router.get('/', (req, res) => {
  res.status(API_RESPONSE_CODES.SUCCESS).json({
    success: true,
    message: 'AI Travel Agent API',
    version: '1.0.0',
    description: 'Production-ready Node.js Express API implementing a Planner-Executor AI Travel Agent using Autogen framework for Indian blue flag beaches',
    endpoints: {
      travel: {
        'POST /api/travel/plan': 'Start new trip planning',
        'GET /api/travel/status/:sessionId': 'Get planning progress',
        'POST /api/travel/continue/:sessionId': 'Continue planning conversation',
        'GET /api/travel/itinerary/:sessionId': 'Get final itinerary',
        'DELETE /api/travel/session/:sessionId': 'Delete planning session',
        'GET /api/travel/sessions': 'Get user sessions (authenticated)'
      },
      health: {
        'GET /api/health': 'Basic health check',
        'GET /api/health/detailed': 'Detailed health check',
        'GET /api/health/tools': 'Tools health check',
        'GET /api/health/openai': 'OpenAI service health check',
        'GET /api/health/metrics': 'System metrics'
      }
    },
    documentation: {
      swagger: '/api/docs',
      postman: '/api/postman'
    },
    support: {
      github: 'https://github.com/your-org/ai-travel-agent',
      issues: 'https://github.com/your-org/ai-travel-agent/issues'
    }
  });
});

// Mount route modules
router.use('/travel', travelRoutes);
router.use('/health', healthRoutes);

// 404 handler for API routes
router.use('*', (req, res) => {
  res.status(API_RESPONSE_CODES.NOT_FOUND).json({
    success: false,
    error: 'Endpoint not found',
    message: `The endpoint ${req.method} ${req.originalUrl} was not found`,
    availableEndpoints: [
      'GET /api/',
      'POST /api/travel/plan',
      'GET /api/travel/status/:sessionId',
      'POST /api/travel/continue/:sessionId',
      'GET /api/travel/itinerary/:sessionId',
      'DELETE /api/travel/session/:sessionId',
      'GET /api/travel/sessions',
      'GET /api/health',
      'GET /api/health/detailed',
      'GET /api/health/tools',
      'GET /api/health/openai',
      'GET /api/health/metrics'
    ]
  });
});

module.exports = router;
