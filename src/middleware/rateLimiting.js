const rateLimit = require('express-rate-limit');
const slowDown = require('express-slow-down');
const { API_RESPONSE_CODES, ERROR_TYPES } = require('../utils/constants');
const config = require('../config/environment');
const logger = require('../config/logger');

/**
 * Rate Limiting Middleware
 */
class RateLimitingMiddleware {
  /**
   * Create general API rate limiter
   * @param {Object} options - Rate limiting options
   * @returns {Function} Rate limiting middleware
   */
  static createApiLimiter(options = {}) {
    const limiterOptions = {
      windowMs: options.windowMs || config.rateLimit.windowMs,
      max: options.max || config.rateLimit.maxRequests,
      message: {
        success: false,
        error: ERROR_TYPES.RATE_LIMITED,
        message: 'Too many requests from this IP',
        details: 'Please try again later',
        retryAfter: Math.ceil((options.windowMs || config.rateLimit.windowMs) / 1000)
      },
      standardHeaders: true,
      legacyHeaders: false,
      skipSuccessfulRequests: config.rateLimit.skipSuccessfulRequests,
      keyGenerator: (req) => {
        // Use user ID if authenticated, otherwise IP
        return req.user?.id || req.ip;
      },
      handler: (req, res) => {
        logger.warn('Rate limit exceeded', {
          ip: req.ip,
          userId: req.user?.id,
          path: req.path,
          method: req.method,
          userAgent: req.get('User-Agent')
        });

        res.status(API_RESPONSE_CODES.RATE_LIMITED).json(limiterOptions.message);
      },
      // onLimitReached is deprecated in v7, using handler instead
      ...options
    };

    return rateLimit(limiterOptions);
  }

  /**
   * Create strict rate limiter for sensitive endpoints
   * @param {Object} options - Rate limiting options
   * @returns {Function} Rate limiting middleware
   */
  static createStrictLimiter(options = {}) {
    return RateLimitingMiddleware.createApiLimiter({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 5, // 5 requests per window
      message: {
        success: false,
        error: ERROR_TYPES.RATE_LIMITED,
        message: 'Too many requests to sensitive endpoint',
        details: 'This endpoint has strict rate limiting for security',
        retryAfter: 900 // 15 minutes
      },
      ...options
    });
  }

  /**
   * Create planning-specific rate limiter
   * @param {Object} options - Rate limiting options
   * @returns {Function} Rate limiting middleware
   */
  static createPlanningLimiter(options = {}) {
    return RateLimitingMiddleware.createApiLimiter({
      windowMs: 60 * 60 * 1000, // 1 hour
      max: 10, // 10 planning sessions per hour
      message: {
        success: false,
        error: ERROR_TYPES.RATE_LIMITED,
        message: 'Too many planning sessions started',
        details: 'You can start up to 10 planning sessions per hour',
        retryAfter: 3600
      },
      keyGenerator: (req) => {
        // More restrictive for planning - use IP even if authenticated
        return `planning:${req.user?.id || req.ip}`;
      },
      ...options
    });
  }

  /**
   * Create conversation rate limiter
   * @param {Object} options - Rate limiting options
   * @returns {Function} Rate limiting middleware
   */
  static createConversationLimiter(options = {}) {
    return RateLimitingMiddleware.createApiLimiter({
      windowMs: 5 * 60 * 1000, // 5 minutes
      max: 20, // 20 messages per 5 minutes
      message: {
        success: false,
        error: ERROR_TYPES.RATE_LIMITED,
        message: 'Too many conversation messages',
        details: 'Please slow down your conversation rate',
        retryAfter: 300
      },
      keyGenerator: (req) => {
        // Use session ID for conversation limiting
        return `conversation:${req.params.sessionId || req.user?.id || req.ip}`;
      },
      ...options
    });
  }

  /**
   * Create slow down middleware for gradual response delays
   * @param {Object} options - Slow down options
   * @returns {Function} Slow down middleware
   */
  static createSlowDown(options = {}) {
    const slowDownOptions = {
      windowMs: options.windowMs || 15 * 60 * 1000, // 15 minutes
      delayAfter: options.delayAfter || 10, // Start slowing down after 10 requests
      delayMs: () => options.delayMs || 500, // Fixed function format for v2
      maxDelayMs: options.maxDelayMs || 10000, // Maximum delay of 10 seconds
      keyGenerator: (req) => {
        return req.user?.id || req.ip;
      },
      // onLimitReached is deprecated, functionality moved to delayMs callback
      validate: { delayMs: false }, // Disable deprecation warning
      ...options
    };

    return slowDown(slowDownOptions);
  }

  /**
   * Create IP-based rate limiter
   * @param {Object} options - Rate limiting options
   * @returns {Function} Rate limiting middleware
   */
  static createIpLimiter(options = {}) {
    return RateLimitingMiddleware.createApiLimiter({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 100, // 100 requests per IP per window
      keyGenerator: (req) => req.ip, // Always use IP
      message: {
        success: false,
        error: ERROR_TYPES.RATE_LIMITED,
        message: 'Too many requests from this IP address',
        details: 'IP-based rate limit exceeded',
        retryAfter: 900
      },
      ...options
    });
  }

  /**
   * Create user-based rate limiter
   * @param {Object} options - Rate limiting options
   * @returns {Function} Rate limiting middleware
   */
  static createUserLimiter(options = {}) {
    return RateLimitingMiddleware.createApiLimiter({
      windowMs: 60 * 60 * 1000, // 1 hour
      max: 1000, // 1000 requests per user per hour
      keyGenerator: (req) => {
        if (!req.user?.id) {
          // Fall back to IP if not authenticated
          return `anonymous:${req.ip}`;
        }
        return `user:${req.user.id}`;
      },
      message: {
        success: false,
        error: ERROR_TYPES.RATE_LIMITED,
        message: 'User rate limit exceeded',
        details: 'You have exceeded your hourly request limit',
        retryAfter: 3600
      },
      ...options
    });
  }

  /**
   * Create cost-based rate limiter (for expensive operations)
   * @param {Object} options - Rate limiting options
   * @returns {Function} Rate limiting middleware
   */
  static createCostLimiter(options = {}) {
    const costLimits = new Map(); // In production, use Redis or database
    
    return (req, res, next) => {
      const key = req.user?.id || req.ip;
      const windowMs = options.windowMs || 60 * 60 * 1000; // 1 hour
      const maxCost = options.maxCost || 10.0; // $10 per hour
      const now = Date.now();
      
      // Clean up old entries
      for (const [k, data] of costLimits.entries()) {
        if (now - data.windowStart > windowMs) {
          costLimits.delete(k);
        }
      }
      
      // Get or create cost tracking for this key
      let costData = costLimits.get(key);
      if (!costData || now - costData.windowStart > windowMs) {
        costData = {
          totalCost: 0,
          windowStart: now,
          requestCount: 0
        };
        costLimits.set(key, costData);
      }
      
      // Check if cost limit would be exceeded
      const estimatedCost = options.estimateCost ? options.estimateCost(req) : 0.1;
      
      if (costData.totalCost + estimatedCost > maxCost) {
        logger.warn('Cost limit exceeded', {
          key: key,
          currentCost: costData.totalCost,
          estimatedCost: estimatedCost,
          maxCost: maxCost,
          path: req.path
        });
        
        return res.status(API_RESPONSE_CODES.RATE_LIMITED).json({
          success: false,
          error: ERROR_TYPES.COST_LIMIT_ERROR,
          message: 'Cost limit exceeded',
          details: `You have exceeded your cost limit of $${maxCost} per hour`,
          currentCost: costData.totalCost,
          maxCost: maxCost,
          retryAfter: Math.ceil((windowMs - (now - costData.windowStart)) / 1000)
        });
      }
      
      // Add cost tracking to request
      req.costTracking = {
        addCost: (actualCost) => {
          costData.totalCost += actualCost;
          costData.requestCount += 1;
        },
        getCurrentCost: () => costData.totalCost,
        getRemainingCost: () => maxCost - costData.totalCost
      };
      
      next();
    };
  }

  /**
   * Create bypass middleware for certain conditions
   * @param {Function} condition - Condition function to check if rate limiting should be bypassed
   * @returns {Function} Bypass middleware
   */
  static createBypass(condition) {
    return (req, res, next) => {
      if (condition(req)) {
        // Skip rate limiting
        return next();
      }
      
      // Continue to rate limiting
      next();
    };
  }

  /**
   * Create whitelist middleware
   * @param {Array} whitelist - Array of IPs or user IDs to whitelist
   * @returns {Function} Whitelist middleware
   */
  static createWhitelist(whitelist = []) {
    return RateLimitingMiddleware.createBypass((req) => {
      const ip = req.ip;
      const userId = req.user?.id;
      
      return whitelist.includes(ip) || whitelist.includes(userId);
    });
  }

  /**
   * Create admin bypass middleware
   * @returns {Function} Admin bypass middleware
   */
  static createAdminBypass() {
    return RateLimitingMiddleware.createBypass((req) => {
      return req.user?.role === 'admin' || req.user?.role === 'superadmin';
    });
  }

  /**
   * Get rate limit info middleware
   * @returns {Function} Rate limit info middleware
   */
  static addRateLimitInfo() {
    return (req, res, next) => {
      // Add rate limit information to response headers
      const originalSend = res.send;
      
      res.send = function(data) {
        // Add custom rate limit headers if not already present
        if (!res.get('X-RateLimit-Limit')) {
          res.set('X-RateLimit-Limit', '100');
          res.set('X-RateLimit-Remaining', '99');
          res.set('X-RateLimit-Reset', new Date(Date.now() + 15 * 60 * 1000).toISOString());
        }
        
        return originalSend.call(this, data);
      };
      
      next();
    };
  }
}

module.exports = RateLimitingMiddleware;
