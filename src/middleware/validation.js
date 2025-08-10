const { validationResult } = require('express-validator');
const Joi = require('joi');
const { API_RESPONSE_CODES, ERROR_TYPES } = require('../utils/constants');
const logger = require('../config/logger');

/**
 * Validation Middleware
 */
class ValidationMiddleware {
  /**
   * Express-validator error handler
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Next middleware function
   */
  static handleValidationErrors(req, res, next) {
    const errors = validationResult(req);
    
    if (!errors.isEmpty()) {
      const errorDetails = errors.array().map(error => ({
        field: error.param,
        message: error.msg,
        value: error.value,
        location: error.location
      }));

      logger.warn('Validation failed', {
        path: req.path,
        method: req.method,
        errors: errorDetails,
        ip: req.ip
      });

      return res.status(API_RESPONSE_CODES.BAD_REQUEST).json({
        success: false,
        error: ERROR_TYPES.VALIDATION_ERROR,
        message: 'Request validation failed',
        details: errorDetails
      });
    }

    next();
  }

  /**
   * Joi schema validation middleware
   * @param {Object} schema - Joi schema object
   * @param {string} property - Request property to validate (body, query, params)
   * @returns {Function} Middleware function
   */
  static validateSchema(schema, property = 'body') {
    return (req, res, next) => {
      try {
        const { error, value } = schema.validate(req[property], {
          abortEarly: false,
          allowUnknown: false,
          stripUnknown: true
        });

        if (error) {
          const errorDetails = error.details.map(detail => ({
            field: detail.path.join('.'),
            message: detail.message,
            value: detail.context?.value,
            type: detail.type
          }));

          logger.warn('Joi validation failed', {
            path: req.path,
            method: req.method,
            property: property,
            errors: errorDetails,
            ip: req.ip
          });

          return res.status(API_RESPONSE_CODES.BAD_REQUEST).json({
            success: false,
            error: ERROR_TYPES.VALIDATION_ERROR,
            message: `${property} validation failed`,
            details: errorDetails
          });
        }

        // Replace the request property with the validated and sanitized value
        req[property] = value;
        next();

      } catch (validationError) {
        logger.error('Schema validation error', {
          error: validationError.message,
          path: req.path,
          property: property
        });

        return res.status(API_RESPONSE_CODES.INTERNAL_ERROR).json({
          success: false,
          error: ERROR_TYPES.VALIDATION_ERROR,
          message: 'Validation schema error'
        });
      }
    };
  }

  /**
   * Request size validation middleware
   * @param {Object} options - Size options
   * @returns {Function} Middleware function
   */
  static validateRequestSize(options = {}) {
    const maxBodySize = options.maxBodySize || 1024 * 1024; // 1MB default
    const maxQueryLength = options.maxQueryLength || 2048; // 2KB default

    return (req, res, next) => {
      // Check body size
      if (req.body && JSON.stringify(req.body).length > maxBodySize) {
        logger.warn('Request body too large', {
          path: req.path,
          bodySize: JSON.stringify(req.body).length,
          maxSize: maxBodySize,
          ip: req.ip
        });

        return res.status(API_RESPONSE_CODES.BAD_REQUEST).json({
          success: false,
          error: ERROR_TYPES.VALIDATION_ERROR,
          message: 'Request body too large',
          details: `Maximum body size is ${maxBodySize} bytes`
        });
      }

      // Check query string length
      if (req.url.length > maxQueryLength) {
        logger.warn('Query string too long', {
          path: req.path,
          queryLength: req.url.length,
          maxLength: maxQueryLength,
          ip: req.ip
        });

        return res.status(API_RESPONSE_CODES.BAD_REQUEST).json({
          success: false,
          error: ERROR_TYPES.VALIDATION_ERROR,
          message: 'Query string too long',
          details: `Maximum query length is ${maxQueryLength} characters`
        });
      }

      next();
    };
  }

  /**
   * Content type validation middleware
   * @param {Array} allowedTypes - Allowed content types
   * @returns {Function} Middleware function
   */
  static validateContentType(allowedTypes = ['application/json']) {
    return (req, res, next) => {
      // Skip validation for GET requests and requests without body
      if (req.method === 'GET' || req.method === 'DELETE' || !req.body) {
        return next();
      }

      const contentType = req.get('Content-Type');
      
      if (!contentType) {
        return res.status(API_RESPONSE_CODES.BAD_REQUEST).json({
          success: false,
          error: ERROR_TYPES.VALIDATION_ERROR,
          message: 'Content-Type header required',
          details: `Allowed types: ${allowedTypes.join(', ')}`
        });
      }

      const isAllowed = allowedTypes.some(type => 
        contentType.toLowerCase().includes(type.toLowerCase())
      );

      if (!isAllowed) {
        logger.warn('Invalid content type', {
          path: req.path,
          contentType: contentType,
          allowedTypes: allowedTypes,
          ip: req.ip
        });

        return res.status(API_RESPONSE_CODES.BAD_REQUEST).json({
          success: false,
          error: ERROR_TYPES.VALIDATION_ERROR,
          message: 'Invalid Content-Type',
          details: `Allowed types: ${allowedTypes.join(', ')}`
        });
      }

      next();
    };
  }

  /**
   * Input sanitization middleware
   * @param {Object} options - Sanitization options
   * @returns {Function} Middleware function
   */
  static sanitizeInput(options = {}) {
    const {
      trimStrings = true,
      removeNullBytes = true,
      maxStringLength = 10000,
      allowedHtmlTags = []
    } = options;

    return (req, res, next) => {
      try {
        // Sanitize body
        if (req.body) {
          req.body = ValidationMiddleware.sanitizeObject(req.body, {
            trimStrings,
            removeNullBytes,
            maxStringLength,
            allowedHtmlTags
          });
        }

        // Sanitize query parameters
        if (req.query) {
          req.query = ValidationMiddleware.sanitizeObject(req.query, {
            trimStrings,
            removeNullBytes,
            maxStringLength,
            allowedHtmlTags
          });
        }

        // Sanitize URL parameters
        if (req.params) {
          req.params = ValidationMiddleware.sanitizeObject(req.params, {
            trimStrings,
            removeNullBytes,
            maxStringLength,
            allowedHtmlTags
          });
        }

        next();

      } catch (error) {
        logger.error('Input sanitization error', {
          error: error.message,
          path: req.path
        });

        return res.status(API_RESPONSE_CODES.BAD_REQUEST).json({
          success: false,
          error: ERROR_TYPES.VALIDATION_ERROR,
          message: 'Input sanitization failed'
        });
      }
    };
  }

  /**
   * Sanitize object recursively
   * @param {*} obj - Object to sanitize
   * @param {Object} options - Sanitization options
   * @returns {*} Sanitized object
   */
  static sanitizeObject(obj, options) {
    if (typeof obj === 'string') {
      return ValidationMiddleware.sanitizeString(obj, options);
    }

    if (Array.isArray(obj)) {
      return obj.map(item => ValidationMiddleware.sanitizeObject(item, options));
    }

    if (obj && typeof obj === 'object') {
      const sanitized = {};
      for (const [key, value] of Object.entries(obj)) {
        const sanitizedKey = ValidationMiddleware.sanitizeString(key, options);
        sanitized[sanitizedKey] = ValidationMiddleware.sanitizeObject(value, options);
      }
      return sanitized;
    }

    return obj;
  }

  /**
   * Sanitize string
   * @param {string} str - String to sanitize
   * @param {Object} options - Sanitization options
   * @returns {string} Sanitized string
   */
  static sanitizeString(str, options) {
    if (typeof str !== 'string') return str;

    let sanitized = str;

    // Remove null bytes
    if (options.removeNullBytes) {
      sanitized = sanitized.replace(/\0/g, '');
    }

    // Trim whitespace
    if (options.trimStrings) {
      sanitized = sanitized.trim();
    }

    // Limit string length
    if (options.maxStringLength && sanitized.length > options.maxStringLength) {
      sanitized = sanitized.substring(0, options.maxStringLength);
    }

    // Remove HTML tags (basic sanitization)
    if (options.allowedHtmlTags.length === 0) {
      sanitized = sanitized.replace(/<[^>]*>/g, '');
    }

    return sanitized;
  }

  /**
   * Create Joi schema for travel planning request
   * @returns {Object} Joi schema
   */
  static getTravelPlanSchema() {
    return Joi.object({
      request: Joi.string()
        .min(10)
        .max(1000)
        .required()
        .messages({
          'string.min': 'Request must be at least 10 characters long',
          'string.max': 'Request must not exceed 1000 characters',
          'any.required': 'Request is required'
        }),
      
      preferences: Joi.object({
        budget: Joi.string()
          .valid('budget', 'moderate', 'luxury')
          .default('moderate'),
        
        accommodation: Joi.string()
          .valid('hotel', 'resort', 'guesthouse', 'homestay', 'camping')
          .default('hotel'),
        
        activities: Joi.array()
          .items(Joi.string().valid(
            'swimming', 'water_sports', 'sightseeing', 'cultural', 
            'adventure', 'relaxation', 'photography', 'food_tourism'
          ))
          .default([]),
        
        dietary: Joi.array()
          .items(Joi.string())
          .default([]),
        
        accessibility: Joi.boolean()
          .default(false),
        
        travelStyle: Joi.string()
          .valid('relaxed', 'balanced', 'active')
          .default('balanced')
      }).default({}),
      
      tripDetails: Joi.object({
        startDate: Joi.date()
          .iso()
          .min('now')
          .optional(),
        
        duration: Joi.number()
          .integer()
          .min(1)
          .max(30)
          .default(3),
        
        travelers: Joi.number()
          .integer()
          .min(1)
          .max(10)
          .default(2),
        
        destination: Joi.string()
          .max(100)
          .optional()
      }).default({})
    });
  }

  /**
   * Create Joi schema for conversation continuation
   * @returns {Object} Joi schema
   */
  static getContinueConversationSchema() {
    return Joi.object({
      message: Joi.string()
        .min(1)
        .max(1000)
        .required()
        .messages({
          'string.min': 'Message cannot be empty',
          'string.max': 'Message must not exceed 1000 characters',
          'any.required': 'Message is required'
        }),
      
      action: Joi.string()
        .valid('continue', 'modify', 'restart')
        .default('continue')
    });
  }

  /**
   * UUID validation middleware
   * @param {string} paramName - Parameter name to validate
   * @returns {Function} Middleware function
   */
  static validateUUID(paramName) {
    return (req, res, next) => {
      const value = req.params[paramName];
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      
      if (!uuidRegex.test(value)) {
        return res.status(API_RESPONSE_CODES.BAD_REQUEST).json({
          success: false,
          error: ERROR_TYPES.VALIDATION_ERROR,
          message: `Invalid ${paramName} format`,
          details: `${paramName} must be a valid UUID`
        });
      }
      
      next();
    };
  }
}

module.exports = ValidationMiddleware;
