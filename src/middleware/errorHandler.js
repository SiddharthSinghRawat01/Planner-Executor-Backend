const { API_RESPONSE_CODES, ERROR_TYPES } = require('../utils/constants');
const logger = require('../config/logger');
const config = require('../config/environment');

/**
 * Error Handling Middleware
 */
class ErrorHandler {
  /**
   * Global error handler middleware
   * @param {Error} err - Error object
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Next middleware function
   */
  static globalErrorHandler(err, req, res, next) {
    // Log the error
    logger.error('Global error handler', {
      error: err.message,
      stack: err.stack,
      path: req.path,
      method: req.method,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userId: req.user?.id,
      sessionId: req.params?.sessionId
    });

    // Don't send error response if headers already sent
    if (res.headersSent) {
      return next(err);
    }

    // Determine error type and response
    const errorResponse = ErrorHandler.categorizeError(err);
    
    // Add request context to error response
    errorResponse.requestId = req.id || req.headers['x-request-id'];
    errorResponse.timestamp = new Date().toISOString();
    
    // Include stack trace in development
    if (config.server.nodeEnv === 'development') {
      errorResponse.stack = err.stack;
      errorResponse.details = err.details || err.message;
    }

    res.status(errorResponse.statusCode).json(errorResponse);
  }

  /**
   * Categorize error and create appropriate response
   * @param {Error} err - Error object
   * @returns {Object} Error response object
   */
  static categorizeError(err) {
    // Validation errors
    if (err.name === 'ValidationError' || err.type === ERROR_TYPES.VALIDATION_ERROR) {
      return {
        success: false,
        error: ERROR_TYPES.VALIDATION_ERROR,
        message: 'Request validation failed',
        details: err.details || err.message,
        statusCode: API_RESPONSE_CODES.BAD_REQUEST
      };
    }

    // Authentication errors
    if (err.name === 'UnauthorizedError' || err.type === ERROR_TYPES.AUTHENTICATION_ERROR) {
      return {
        success: false,
        error: ERROR_TYPES.AUTHENTICATION_ERROR,
        message: 'Authentication failed',
        details: 'Please provide valid authentication credentials',
        statusCode: API_RESPONSE_CODES.UNAUTHORIZED
      };
    }

    // Authorization errors
    if (err.name === 'ForbiddenError' || err.type === ERROR_TYPES.AUTHORIZATION_ERROR) {
      return {
        success: false,
        error: ERROR_TYPES.AUTHORIZATION_ERROR,
        message: 'Access denied',
        details: 'You do not have permission to access this resource',
        statusCode: API_RESPONSE_CODES.FORBIDDEN
      };
    }

    // Agent errors
    if (err.type === ERROR_TYPES.AGENT_ERROR) {
      return {
        success: false,
        error: ERROR_TYPES.AGENT_ERROR,
        message: 'AI agent error',
        details: err.message,
        statusCode: API_RESPONSE_CODES.INTERNAL_ERROR
      };
    }

    // Tool errors
    if (err.type === ERROR_TYPES.TOOL_ERROR) {
      return {
        success: false,
        error: ERROR_TYPES.TOOL_ERROR,
        message: 'Tool execution error',
        details: err.message,
        statusCode: API_RESPONSE_CODES.INTERNAL_ERROR
      };
    }

    // External API errors
    if (err.type === ERROR_TYPES.EXTERNAL_API_ERROR) {
      return {
        success: false,
        error: ERROR_TYPES.EXTERNAL_API_ERROR,
        message: 'External service error',
        details: 'An external service is currently unavailable',
        statusCode: API_RESPONSE_CODES.SERVICE_UNAVAILABLE
      };
    }

    // Timeout errors
    if (err.name === 'TimeoutError' || err.type === ERROR_TYPES.TIMEOUT_ERROR) {
      return {
        success: false,
        error: ERROR_TYPES.TIMEOUT_ERROR,
        message: 'Request timeout',
        details: 'The request took too long to process',
        statusCode: API_RESPONSE_CODES.INTERNAL_ERROR
      };
    }

    // Cost limit errors
    if (err.type === ERROR_TYPES.COST_LIMIT_ERROR) {
      return {
        success: false,
        error: ERROR_TYPES.COST_LIMIT_ERROR,
        message: 'Cost limit exceeded',
        details: err.message,
        statusCode: API_RESPONSE_CODES.RATE_LIMITED
      };
    }

    // MongoDB/Database errors
    if (err.name === 'MongoError' || err.name === 'MongooseError') {
      return {
        success: false,
        error: 'DATABASE_ERROR',
        message: 'Database operation failed',
        details: config.server.nodeEnv === 'development' ? err.message : 'Database error occurred',
        statusCode: API_RESPONSE_CODES.INTERNAL_ERROR
      };
    }

    // JSON parsing errors
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return {
        success: false,
        error: ERROR_TYPES.VALIDATION_ERROR,
        message: 'Invalid JSON in request body',
        details: 'Please check your JSON syntax',
        statusCode: API_RESPONSE_CODES.BAD_REQUEST
      };
    }

    // Rate limiting errors
    if (err.name === 'TooManyRequestsError') {
      return {
        success: false,
        error: ERROR_TYPES.RATE_LIMITED,
        message: 'Too many requests',
        details: 'Rate limit exceeded, please try again later',
        statusCode: API_RESPONSE_CODES.RATE_LIMITED
      };
    }

    // Default internal server error
    return {
      success: false,
      error: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      details: config.server.nodeEnv === 'development' ? err.message : 'Please try again later',
      statusCode: API_RESPONSE_CODES.INTERNAL_ERROR
    };
  }

  /**
   * 404 Not Found handler
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Next middleware function
   */
  static notFoundHandler(req, res, next) {
    const error = {
      success: false,
      error: 'NOT_FOUND',
      message: 'Resource not found',
      details: `The requested resource ${req.method} ${req.originalUrl} was not found`,
      path: req.originalUrl,
      method: req.method,
      timestamp: new Date().toISOString()
    };

    logger.warn('404 Not Found', {
      path: req.originalUrl,
      method: req.method,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      userId: req.user?.id
    });

    res.status(API_RESPONSE_CODES.NOT_FOUND).json(error);
  }

  /**
   * Async error wrapper for route handlers
   * @param {Function} fn - Async route handler function
   * @returns {Function} Wrapped function
   */
  static asyncWrapper(fn) {
    return (req, res, next) => {
      Promise.resolve(fn(req, res, next)).catch(next);
    };
  }

  /**
   * Create custom error
   * @param {string} message - Error message
   * @param {string} type - Error type
   * @param {number} statusCode - HTTP status code
   * @param {Object} details - Additional error details
   * @returns {Error} Custom error object
   */
  static createError(message, type = 'CUSTOM_ERROR', statusCode = 500, details = null) {
    const error = new Error(message);
    error.type = type;
    error.statusCode = statusCode;
    error.details = details;
    return error;
  }

  /**
   * Validation error creator
   * @param {string} message - Error message
   * @param {Array} details - Validation error details
   * @returns {Error} Validation error
   */
  static validationError(message, details = []) {
    return ErrorHandler.createError(
      message,
      ERROR_TYPES.VALIDATION_ERROR,
      API_RESPONSE_CODES.BAD_REQUEST,
      details
    );
  }

  /**
   * Authentication error creator
   * @param {string} message - Error message
   * @returns {Error} Authentication error
   */
  static authenticationError(message = 'Authentication required') {
    return ErrorHandler.createError(
      message,
      ERROR_TYPES.AUTHENTICATION_ERROR,
      API_RESPONSE_CODES.UNAUTHORIZED
    );
  }

  /**
   * Authorization error creator
   * @param {string} message - Error message
   * @returns {Error} Authorization error
   */
  static authorizationError(message = 'Access denied') {
    return ErrorHandler.createError(
      message,
      ERROR_TYPES.AUTHORIZATION_ERROR,
      API_RESPONSE_CODES.FORBIDDEN
    );
  }

  /**
   * Agent error creator
   * @param {string} message - Error message
   * @param {Object} details - Error details
   * @returns {Error} Agent error
   */
  static agentError(message, details = null) {
    return ErrorHandler.createError(
      message,
      ERROR_TYPES.AGENT_ERROR,
      API_RESPONSE_CODES.INTERNAL_ERROR,
      details
    );
  }

  /**
   * Tool error creator
   * @param {string} message - Error message
   * @param {string} toolName - Tool name
   * @returns {Error} Tool error
   */
  static toolError(message, toolName = null) {
    return ErrorHandler.createError(
      message,
      ERROR_TYPES.TOOL_ERROR,
      API_RESPONSE_CODES.INTERNAL_ERROR,
      { toolName }
    );
  }

  /**
   * External API error creator
   * @param {string} message - Error message
   * @param {string} service - Service name
   * @returns {Error} External API error
   */
  static externalApiError(message, service = null) {
    return ErrorHandler.createError(
      message,
      ERROR_TYPES.EXTERNAL_API_ERROR,
      API_RESPONSE_CODES.SERVICE_UNAVAILABLE,
      { service }
    );
  }

  /**
   * Timeout error creator
   * @param {string} message - Error message
   * @param {number} timeout - Timeout duration
   * @returns {Error} Timeout error
   */
  static timeoutError(message = 'Request timeout', timeout = null) {
    return ErrorHandler.createError(
      message,
      ERROR_TYPES.TIMEOUT_ERROR,
      API_RESPONSE_CODES.INTERNAL_ERROR,
      { timeout }
    );
  }

  /**
   * Cost limit error creator
   * @param {string} message - Error message
   * @param {number} currentCost - Current cost
   * @param {number} limit - Cost limit
   * @returns {Error} Cost limit error
   */
  static costLimitError(message, currentCost = null, limit = null) {
    return ErrorHandler.createError(
      message,
      ERROR_TYPES.COST_LIMIT_ERROR,
      API_RESPONSE_CODES.RATE_LIMITED,
      { currentCost, limit }
    );
  }

  /**
   * Process uncaught exceptions
   * @param {Error} err - Uncaught exception
   */
  static handleUncaughtException(err) {
    logger.error('Uncaught Exception', {
      error: err.message,
      stack: err.stack,
      pid: process.pid
    });

    // Graceful shutdown
    process.exit(1);
  }

  /**
   * Process unhandled promise rejections
   * @param {Error} reason - Rejection reason
   * @param {Promise} promise - Rejected promise
   */
  static handleUnhandledRejection(reason, promise) {
    logger.error('Unhandled Promise Rejection', {
      reason: reason.message || reason,
      stack: reason.stack,
      promise: promise.toString(),
      pid: process.pid
    });

    // Graceful shutdown
    process.exit(1);
  }

  /**
   * Setup global error handlers
   */
  static setupGlobalHandlers() {
    process.on('uncaughtException', ErrorHandler.handleUncaughtException);
    process.on('unhandledRejection', ErrorHandler.handleUnhandledRejection);

    // Graceful shutdown on SIGTERM
    process.on('SIGTERM', () => {
      logger.info('SIGTERM received, shutting down gracefully');
      process.exit(0);
    });

    // Graceful shutdown on SIGINT
    process.on('SIGINT', () => {
      logger.info('SIGINT received, shutting down gracefully');
      process.exit(0);
    });
  }
}

module.exports = ErrorHandler;
