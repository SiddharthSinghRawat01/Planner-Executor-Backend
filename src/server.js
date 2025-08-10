const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
require('express-async-errors');

// Import configuration and utilities
const config = require('./config/environment');
const logger = require('./config/logger');

// Import middleware
const {
  AuthMiddleware,
  ValidationMiddleware,
  RateLimitingMiddleware,
  ErrorHandler
} = require('./middleware');

// Import routes
const apiRoutes = require('./routes');

/**
 * Express Application Setup
 */
class Server {
  constructor() {
    this.app = express();
    this.port = config.server.port;
    this.host = config.server.host;
    
    this.setupGlobalErrorHandlers();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  /**
   * Setup global error handlers
   */
  setupGlobalErrorHandlers() {
    ErrorHandler.setupGlobalHandlers();
  }

  /**
   * Setup Express middleware
   */
  setupMiddleware() {
    // Trust proxy for accurate IP addresses
    this.app.set('trust proxy', 1);

    // Security middleware
    this.app.use(helmet({
      contentSecurityPolicy: config.security.helmetCspEnabled,
      crossOriginEmbedderPolicy: false
    }));

    // CORS configuration
    this.app.use(cors({
      origin: config.security.corsOrigin,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Request-ID']
    }));

    // Compression middleware
    this.app.use(compression());

    // Request parsing middleware
    this.app.use(express.json({ 
      limit: '10mb',
      strict: true
    }));
    this.app.use(express.urlencoded({ 
      extended: true, 
      limit: '10mb' 
    }));

    // Request logging
    if (config.server.nodeEnv !== 'test') {
      this.app.use(morgan('combined', {
        stream: {
          write: (message) => logger.info(message.trim())
        }
      }));
    }

    // Request ID middleware
    this.app.use((req, res, next) => {
      req.id = req.headers['x-request-id'] || 
               `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      res.set('X-Request-ID', req.id);
      next();
    });

    // Request timing middleware
    this.app.use((req, res, next) => {
      req.startTime = Date.now();
      
      const originalSend = res.send;
      res.send = function(data) {
        const duration = Date.now() - req.startTime;
        res.set('X-Response-Time', `${duration}ms`);
        
        // Log API request
        logger.logApiRequest(req, res, duration);
        
        return originalSend.call(this, data);
      };
      
      next();
    });

    // Rate limiting middleware
    this.app.use('/api/', RateLimitingMiddleware.addRateLimitInfo());
    this.app.use('/api/', RateLimitingMiddleware.createIpLimiter());
    this.app.use('/api/', RateLimitingMiddleware.createSlowDown());

    // Input validation and sanitization
    this.app.use('/api/', ValidationMiddleware.validateRequestSize());
    this.app.use('/api/', ValidationMiddleware.validateContentType());
    this.app.use('/api/', ValidationMiddleware.sanitizeInput());

    // Optional authentication for all API routes
    this.app.use('/api/', AuthMiddleware.optionalAuth);
  }

  /**
   * Setup application routes
   */
  setupRoutes() {
    // Health check endpoint (before rate limiting)
    this.app.get('/health', (req, res) => {
      res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        version: '1.0.0'
      });
    });

    // Root endpoint
    this.app.get('/', (req, res) => {
      res.status(200).json({
        message: 'AI Travel Agent API',
        version: '1.0.0',
        description: 'Production-ready Node.js Express API implementing a Planner-Executor AI Travel Agent',
        documentation: '/api',
        health: '/health',
        environment: config.server.nodeEnv
      });
    });

    // API routes
    this.app.use('/api', apiRoutes);

    // Demo endpoint for testing authentication
    this.app.get('/demo/token', (req, res) => {
      if (config.server.nodeEnv === 'production') {
        return res.status(404).json({
          success: false,
          message: 'Demo endpoint not available in production'
        });
      }

      const demoToken = AuthMiddleware.createDemoToken();
      res.json({
        success: true,
        message: 'Demo authentication token',
        token: demoToken,
        usage: 'Include this token in the Authorization header as "Bearer <token>"',
        expires: '24 hours'
      });
    });
  }

  /**
   * Setup error handling middleware
   */
  setupErrorHandling() {
    // 404 handler
    this.app.use(ErrorHandler.notFoundHandler);

    // Global error handler
    this.app.use(ErrorHandler.globalErrorHandler);
  }

  /**
   * Start the server
   * @returns {Promise<void>}
   */
  async start() {
    try {
      // Validate environment configuration
      if (config.server.nodeEnv === 'production') {
        logger.info('Validating production configuration...');
        // Add any production-specific validation here
      }

      // Start server
      const server = this.app.listen(this.port, this.host, () => {
        logger.info('Server started successfully', {
          port: this.port,
          host: this.host,
          environment: config.server.nodeEnv,
          nodeVersion: process.version,
          pid: process.pid
        });

        // Log available endpoints
        logger.info('Available endpoints', {
          root: `http://${this.host}:${this.port}/`,
          api: `http://${this.host}:${this.port}/api/`,
          health: `http://${this.host}:${this.port}/health`,
          demo: config.server.nodeEnv !== 'production' ? 
            `http://${this.host}:${this.port}/demo/token` : 'N/A'
        });
      });

      // Graceful shutdown handling
      const gracefulShutdown = (signal) => {
        logger.info(`${signal} received, starting graceful shutdown...`);
        
        server.close((err) => {
          if (err) {
            logger.error('Error during server shutdown', { error: err.message });
            process.exit(1);
          }
          
          logger.info('Server closed successfully');
          process.exit(0);
        });

        // Force shutdown after 30 seconds
        setTimeout(() => {
          logger.error('Forced shutdown after timeout');
          process.exit(1);
        }, 30000);
      };

      process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
      process.on('SIGINT', () => gracefulShutdown('SIGINT'));

      return server;

    } catch (error) {
      logger.error('Failed to start server', {
        error: error.message,
        stack: error.stack
      });
      process.exit(1);
    }
  }

  /**
   * Get Express app instance
   * @returns {Express} Express application
   */
  getApp() {
    return this.app;
  }
}

// Start server if this file is run directly
if (require.main === module) {
  const server = new Server();
  server.start().catch(error => {
    logger.error('Server startup failed', { error: error.message });
    process.exit(1);
  });
}

module.exports = Server;
