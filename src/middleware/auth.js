const jwt = require('jsonwebtoken');
const { API_RESPONSE_CODES, ERROR_TYPES } = require('../utils/constants');
const config = require('../config/environment');
const logger = require('../config/logger');

/**
 * JWT Authentication Middleware
 */
class AuthMiddleware {
  /**
   * Generate JWT token
   * @param {Object} payload - Token payload
   * @param {Object} options - Token options
   * @returns {string} JWT token
   */
  static generateToken(payload, options = {}) {
    const tokenOptions = {
      expiresIn: options.expiresIn || config.jwt.expiresIn,
      issuer: 'ai-travel-agent',
      audience: 'travel-planning-api',
      ...options
    };

    return jwt.sign(payload, config.jwt.secret, tokenOptions);
  }

  /**
   * Verify JWT token
   * @param {string} token - JWT token
   * @returns {Object} Decoded token payload
   */
  static verifyToken(token) {
    try {
      return jwt.verify(token, config.jwt.secret, {
        issuer: 'ai-travel-agent',
        audience: 'travel-planning-api'
      });
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw new Error('Token expired');
      } else if (error.name === 'JsonWebTokenError') {
        throw new Error('Invalid token');
      } else {
        throw new Error('Token verification failed');
      }
    }
  }

  /**
   * Extract token from request
   * @param {Object} req - Express request object
   * @returns {string|null} JWT token or null
   */
  static extractToken(req) {
    // Check Authorization header
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }

    // Check query parameter (for development/testing)
    if (req.query.token) {
      return req.query.token;
    }

    // Check cookies
    if (req.cookies && req.cookies.authToken) {
      return req.cookies.authToken;
    }

    return null;
  }

  /**
   * Authentication middleware - requires valid JWT
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Next middleware function
   */
  static authenticate(req, res, next) {
    try {
      const token = AuthMiddleware.extractToken(req);

      if (!token) {
        return res.status(API_RESPONSE_CODES.UNAUTHORIZED).json({
          success: false,
          error: ERROR_TYPES.AUTHENTICATION_ERROR,
          message: 'Authentication token required',
          details: 'Please provide a valid JWT token in the Authorization header'
        });
      }

      const decoded = AuthMiddleware.verifyToken(token);
      
      // Add user information to request
      req.user = {
        id: decoded.sub || decoded.userId,
        email: decoded.email,
        role: decoded.role || 'user',
        permissions: decoded.permissions || [],
        tokenIat: decoded.iat,
        tokenExp: decoded.exp
      };

      // Log authentication
      logger.debug('User authenticated', {
        userId: req.user.id,
        email: req.user.email,
        role: req.user.role,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });

      next();

    } catch (error) {
      logger.warn('Authentication failed', {
        error: error.message,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path
      });

      return res.status(API_RESPONSE_CODES.UNAUTHORIZED).json({
        success: false,
        error: ERROR_TYPES.AUTHENTICATION_ERROR,
        message: error.message,
        details: 'Please provide a valid authentication token'
      });
    }
  }

  /**
   * Optional authentication middleware - doesn't require token but validates if present
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Next middleware function
   */
  static optionalAuth(req, res, next) {
    try {
      const token = AuthMiddleware.extractToken(req);

      if (token) {
        try {
          const decoded = AuthMiddleware.verifyToken(token);
          req.user = {
            id: decoded.sub || decoded.userId,
            email: decoded.email,
            role: decoded.role || 'user',
            permissions: decoded.permissions || [],
            tokenIat: decoded.iat,
            tokenExp: decoded.exp
          };

          logger.debug('Optional auth - user authenticated', {
            userId: req.user.id,
            email: req.user.email
          });
        } catch (error) {
          // Invalid token, but continue without authentication
          logger.debug('Optional auth - invalid token ignored', {
            error: error.message,
            ip: req.ip
          });
        }
      }

      next();

    } catch (error) {
      // Continue without authentication on any error
      logger.debug('Optional auth - error ignored', {
        error: error.message,
        ip: req.ip
      });
      next();
    }
  }

  /**
   * Role-based authorization middleware
   * @param {Array|string} allowedRoles - Allowed roles
   * @returns {Function} Middleware function
   */
  static authorize(allowedRoles) {
    const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

    return (req, res, next) => {
      if (!req.user) {
        return res.status(API_RESPONSE_CODES.UNAUTHORIZED).json({
          success: false,
          error: ERROR_TYPES.AUTHENTICATION_ERROR,
          message: 'Authentication required for this resource'
        });
      }

      if (!roles.includes(req.user.role)) {
        logger.warn('Authorization failed', {
          userId: req.user.id,
          userRole: req.user.role,
          requiredRoles: roles,
          path: req.path
        });

        return res.status(API_RESPONSE_CODES.FORBIDDEN).json({
          success: false,
          error: ERROR_TYPES.AUTHORIZATION_ERROR,
          message: 'Insufficient permissions for this resource',
          details: `Required roles: ${roles.join(', ')}`
        });
      }

      next();
    };
  }

  /**
   * Permission-based authorization middleware
   * @param {Array|string} requiredPermissions - Required permissions
   * @returns {Function} Middleware function
   */
  static requirePermissions(requiredPermissions) {
    const permissions = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];

    return (req, res, next) => {
      if (!req.user) {
        return res.status(API_RESPONSE_CODES.UNAUTHORIZED).json({
          success: false,
          error: ERROR_TYPES.AUTHENTICATION_ERROR,
          message: 'Authentication required for this resource'
        });
      }

      const userPermissions = req.user.permissions || [];
      const hasAllPermissions = permissions.every(permission => 
        userPermissions.includes(permission)
      );

      if (!hasAllPermissions) {
        logger.warn('Permission check failed', {
          userId: req.user.id,
          userPermissions: userPermissions,
          requiredPermissions: permissions,
          path: req.path
        });

        return res.status(API_RESPONSE_CODES.FORBIDDEN).json({
          success: false,
          error: ERROR_TYPES.AUTHORIZATION_ERROR,
          message: 'Insufficient permissions for this resource',
          details: `Required permissions: ${permissions.join(', ')}`
        });
      }

      next();
    };
  }

  /**
   * Generate API key for service-to-service communication
   * @param {Object} serviceInfo - Service information
   * @returns {string} API key
   */
  static generateApiKey(serviceInfo) {
    const payload = {
      type: 'api_key',
      service: serviceInfo.name,
      version: serviceInfo.version,
      permissions: serviceInfo.permissions || [],
      iat: Math.floor(Date.now() / 1000)
    };

    return jwt.sign(payload, config.jwt.secret, {
      expiresIn: '1y', // API keys expire in 1 year
      issuer: 'ai-travel-agent',
      audience: 'api-services'
    });
  }

  /**
   * API key authentication middleware
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @param {Function} next - Next middleware function
   */
  static authenticateApiKey(req, res, next) {
    try {
      const apiKey = req.headers['x-api-key'] || req.query.apiKey;

      if (!apiKey) {
        return res.status(API_RESPONSE_CODES.UNAUTHORIZED).json({
          success: false,
          error: ERROR_TYPES.AUTHENTICATION_ERROR,
          message: 'API key required',
          details: 'Please provide a valid API key in the X-API-Key header'
        });
      }

      const decoded = jwt.verify(apiKey, config.jwt.secret, {
        issuer: 'ai-travel-agent',
        audience: 'api-services'
      });

      if (decoded.type !== 'api_key') {
        throw new Error('Invalid API key type');
      }

      req.service = {
        name: decoded.service,
        version: decoded.version,
        permissions: decoded.permissions || [],
        keyIat: decoded.iat
      };

      logger.debug('Service authenticated', {
        service: req.service.name,
        version: req.service.version,
        ip: req.ip
      });

      next();

    } catch (error) {
      logger.warn('API key authentication failed', {
        error: error.message,
        ip: req.ip,
        path: req.path
      });

      return res.status(API_RESPONSE_CODES.UNAUTHORIZED).json({
        success: false,
        error: ERROR_TYPES.AUTHENTICATION_ERROR,
        message: 'Invalid API key',
        details: error.message
      });
    }
  }

  /**
   * Create a demo user token for testing
   * @returns {string} Demo JWT token
   */
  static createDemoToken() {
    const payload = {
      sub: 'demo-user-123',
      email: 'demo@example.com',
      role: 'user',
      permissions: ['travel:plan', 'travel:view'],
      demo: true
    };

    return AuthMiddleware.generateToken(payload, { expiresIn: '24h' });
  }
}

module.exports = AuthMiddleware;
