const express = require('express');
const { body, param, query } = require('express-validator');
const { AgentManager } = require('../agents');
const AgentState = require('../models/AgentState');
const { API_RESPONSE_CODES } = require('../utils/constants');
const logger = require('../config/logger');

const router = express.Router();

/**
 * POST /api/travel/plan
 * Start new trip planning
 */
router.post('/plan',
  [
    body('request')
      .isString()
      .isLength({ min: 10, max: 1000 })
      .withMessage('Request must be between 10 and 1000 characters'),
    body('preferences')
      .optional()
      .isObject()
      .withMessage('Preferences must be an object'),
    body('preferences.budget')
      .optional()
      .isIn(['budget', 'moderate', 'luxury'])
      .withMessage('Budget must be budget, moderate, or luxury'),
    body('preferences.accommodation')
      .optional()
      .isIn(['hotel', 'resort', 'guesthouse', 'homestay', 'camping'])
      .withMessage('Invalid accommodation type'),
    body('preferences.activities')
      .optional()
      .isArray()
      .withMessage('Activities must be an array'),
    body('tripDetails')
      .optional()
      .isObject()
      .withMessage('Trip details must be an object'),
    body('tripDetails.startDate')
      .optional()
      .isISO8601()
      .withMessage('Start date must be a valid ISO date'),
    body('tripDetails.duration')
      .optional()
      .isInt({ min: 1, max: 30 })
      .withMessage('Duration must be between 1 and 30 days'),
    body('tripDetails.travelers')
      .optional()
      .isInt({ min: 1, max: 10 })
      .withMessage('Travelers must be between 1 and 10')
  ],
  async (req, res) => {
    try {
      const { request, preferences = {}, tripDetails = {} } = req.body;
      const userId = req.user?.id || 'anonymous';

      logger.info('Starting trip planning', {
        userId,
        requestLength: request.length,
        hasPreferences: Object.keys(preferences).length > 0,
        hasTripDetails: Object.keys(tripDetails).length > 0
      });

      // Create agent manager
      const agentManager = new AgentManager();
      await agentManager.initialize();

      // Merge trip details into preferences
      const combinedPreferences = {
        ...preferences,
        ...tripDetails
      };

      // Start planning conversation
      const result = await agentManager.startPlanningConversation(request, combinedPreferences);

      if (result.success) {
        // Save agent state
        await agentManager.saveState();

        res.status(API_RESPONSE_CODES.CREATED).json({
          success: true,
          sessionId: result.sessionId,
          message: 'Trip planning started successfully',
          initialPlan: result.initialPlan,
          status: result.agentState,
          data: {
            sessionId: result.sessionId,
            planningStarted: true,
            estimatedCompletion: '5-10 minutes'
          }
        });
      } else {
        res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
          success: false,
          error: result.error,
          message: 'Failed to start trip planning'
        });
      }

    } catch (error) {
      logger.error('Trip planning start failed', {
        error: error.message,
        stack: error.stack
      });

      res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
        success: false,
        error: 'Internal server error',
        message: 'Failed to start trip planning'
      });
    }
  }
);

/**
 * GET /api/travel/status/:sessionId
 * Get planning progress
 */
router.get('/status/:sessionId',
  [
    param('sessionId')
      .isUUID()
      .withMessage('Session ID must be a valid UUID')
  ],
  async (req, res) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user?.id || 'anonymous';

      logger.info('Getting planning status', { userId, sessionId });

      // Load agent state
      const agentState = await AgentState.load(sessionId);
      
      if (!agentState.isValid()) {
        return res.status(API_RESPONSE_CODES.NOT_FOUND).json({
          success: false,
          error: 'Session not found or expired',
          message: 'Planning session not found'
        });
      }

      // Create agent manager to get detailed status
      const agentManager = new AgentManager();
      await agentManager.initialize(sessionId);
      const detailedStatus = agentManager.getStatus();

      res.status(API_RESPONSE_CODES.SUCCESS).json({
        success: true,
        sessionId: sessionId,
        status: agentState.getSummary(),
        detailedStatus: detailedStatus,
        progress: {
          phase: agentState.agentState,
          completedTasks: agentState.completedTasks.length,
          pendingTasks: agentState.tasks.length,
          conversationLength: agentState.conversationHistory.length
        },
        data: {
          tripContext: agentState.tripContext,
          researchData: agentState.researchData,
          costTracking: agentState.costTracking
        }
      });

    } catch (error) {
      if (error.message.includes('Session not found')) {
        res.status(API_RESPONSE_CODES.NOT_FOUND).json({
          success: false,
          error: 'Session not found',
          message: 'Planning session not found'
        });
      } else {
        logger.error('Status check failed', {
          sessionId: req.params.sessionId,
          error: error.message
        });

        res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
          success: false,
          error: 'Internal server error',
          message: 'Failed to get planning status'
        });
      }
    }
  }
);

/**
 * POST /api/travel/continue/:sessionId
 * Continue planning conversation
 */
router.post('/continue/:sessionId',
  [
    param('sessionId')
      .isUUID()
      .withMessage('Session ID must be a valid UUID'),
    body('message')
      .isString()
      .isLength({ min: 1, max: 1000 })
      .withMessage('Message must be between 1 and 1000 characters'),
    body('action')
      .optional()
      .isIn(['continue', 'modify', 'restart'])
      .withMessage('Action must be continue, modify, or restart')
  ],
  async (req, res) => {
    try {
      const { sessionId } = req.params;
      const { message, action = 'continue' } = req.body;
      const userId = req.user?.id || 'anonymous';

      logger.info('Continuing planning conversation', {
        userId,
        sessionId,
        messageLength: message.length,
        action
      });

      // Initialize agent manager with existing session
      const agentManager = new AgentManager();
      await agentManager.initialize(sessionId);

      let result;

      if (action === 'restart') {
        // Reset and start new conversation
        await agentManager.reset();
        result = await agentManager.startPlanningConversation(message);
      } else {
        // Continue existing conversation
        result = await agentManager.continuePlanningConversation(message);
      }

      if (result.success) {
        // Save updated state
        await agentManager.saveState();

        res.status(API_RESPONSE_CODES.SUCCESS).json({
          success: true,
          sessionId: sessionId,
          response: result.response,
          terminated: result.terminated || false,
          result: result.result,
          message: 'Conversation continued successfully'
        });
      } else {
        res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
          success: false,
          error: result.error,
          message: 'Failed to continue conversation'
        });
      }

    } catch (error) {
      logger.error('Conversation continuation failed', {
        sessionId: req.params.sessionId,
        error: error.message
      });

      res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
        success: false,
        error: 'Internal server error',
        message: 'Failed to continue conversation'
      });
    }
  }
);

/**
 * GET /api/travel/itinerary/:sessionId
 * Get final itinerary
 */
router.get('/itinerary/:sessionId',
  [
    param('sessionId')
      .isUUID()
      .withMessage('Session ID must be a valid UUID'),
    query('format')
      .optional()
      .isIn(['json', 'summary'])
      .withMessage('Format must be json or summary')
  ],
  async (req, res) => {
    try {
      const { sessionId } = req.params;
      const { format = 'json' } = req.query;
      const userId = req.user?.id || 'anonymous';

      logger.info('Getting itinerary', { userId, sessionId, format });

      // Load agent state
      const agentState = await AgentState.load(sessionId);
      
      if (!agentState.isValid()) {
        return res.status(API_RESPONSE_CODES.NOT_FOUND).json({
          success: false,
          error: 'Session not found or expired',
          message: 'Planning session not found'
        });
      }

      // Check if itinerary is available
      const itinerary = agentState.researchData.itinerary;
      
      if (!itinerary) {
        return res.status(API_RESPONSE_CODES.BAD_REQUEST).json({
          success: false,
          error: 'Itinerary not ready',
          message: 'Trip planning is not yet complete. Please check status and continue planning if needed.',
          status: agentState.getSummary()
        });
      }

      // Format response based on requested format
      let responseData;
      
      if (format === 'summary') {
        responseData = {
          summary: itinerary.summary || {},
          highlights: {
            beaches: agentState.researchData.beaches?.slice(0, 3) || [],
            topActivities: agentState.researchData.activities?.slice(0, 5) || [],
            accommodation: agentState.researchData.accommodations?.[0] || null,
            totalBudget: agentState.researchData.budgetBreakdown?.budget?.total || 0
          }
        };
      } else {
        responseData = {
          itinerary: itinerary,
          researchData: agentState.researchData,
          tripContext: agentState.tripContext,
          userPreferences: agentState.userPreferences
        };
      }

      res.status(API_RESPONSE_CODES.SUCCESS).json({
        success: true,
        sessionId: sessionId,
        format: format,
        data: responseData,
        metadata: {
          generatedAt: new Date().toISOString(),
          planningCompleted: agentState.sessionState === 'completed',
          totalCost: agentState.costTracking.totalCost
        }
      });

    } catch (error) {
      if (error.message.includes('Session not found')) {
        res.status(API_RESPONSE_CODES.NOT_FOUND).json({
          success: false,
          error: 'Session not found',
          message: 'Planning session not found'
        });
      } else {
        logger.error('Itinerary retrieval failed', {
          sessionId: req.params.sessionId,
          error: error.message
        });

        res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
          success: false,
          error: 'Internal server error',
          message: 'Failed to retrieve itinerary'
        });
      }
    }
  }
);

/**
 * DELETE /api/travel/session/:sessionId
 * Delete planning session
 */
router.delete('/session/:sessionId',
  [
    param('sessionId')
      .isUUID()
      .withMessage('Session ID must be a valid UUID')
  ],
  async (req, res) => {
    try {
      const { sessionId } = req.params;
      const userId = req.user?.id || 'anonymous';

      logger.info('Deleting planning session', { userId, sessionId });

      // Load and delete agent state
      const agentState = await AgentState.load(sessionId);
      await agentState.delete();

      res.status(API_RESPONSE_CODES.SUCCESS).json({
        success: true,
        sessionId: sessionId,
        message: 'Planning session deleted successfully'
      });

    } catch (error) {
      if (error.message.includes('Session not found')) {
        res.status(API_RESPONSE_CODES.NOT_FOUND).json({
          success: false,
          error: 'Session not found',
          message: 'Planning session not found'
        });
      } else {
        logger.error('Session deletion failed', {
          sessionId: req.params.sessionId,
          error: error.message
        });

        res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
          success: false,
          error: 'Internal server error',
          message: 'Failed to delete session'
        });
      }
    }
  }
);

/**
 * GET /api/travel/sessions
 * Get user's planning sessions (if authenticated)
 */
router.get('/sessions', async (req, res) => {
  try {
    const userId = req.user?.id;
    
    if (!userId) {
      return res.status(API_RESPONSE_CODES.UNAUTHORIZED).json({
        success: false,
        error: 'Authentication required',
        message: 'Please authenticate to view your sessions'
      });
    }

    // This would typically query a database for user sessions
    // For now, return empty array as we don't have user-session mapping
    res.status(API_RESPONSE_CODES.SUCCESS).json({
      success: true,
      sessions: [],
      message: 'Session history feature coming soon'
    });

  } catch (error) {
    logger.error('Sessions retrieval failed', {
      userId: req.user?.id,
      error: error.message
    });

    res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
      success: false,
      error: 'Internal server error',
      message: 'Failed to retrieve sessions'
    });
  }
});

module.exports = router;
