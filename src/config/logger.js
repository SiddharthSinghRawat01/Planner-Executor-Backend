const winston = require('winston');
const path = require('path');
const config = require('./environment');

/**
 * Custom log format for better readability
 */
const logFormat = winston.format.combine(
  winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss'
  }),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  winston.format.prettyPrint()
);

/**
 * Console format for development
 */
const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({
    format: 'HH:mm:ss'
  }),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let msg = `${timestamp} [${level}]: ${message}`;
    if (Object.keys(meta).length > 0) {
      msg += ` ${JSON.stringify(meta, null, 2)}`;
    }
    return msg;
  })
);

/**
 * Create logger instance
 */
const logger = winston.createLogger({
  level: config.logging.level,
  format: logFormat,
  defaultMeta: { service: 'ai-travel-agent' },
  transports: [
    // File transport for all logs
    new winston.transports.File({
      filename: config.logging.file,
      maxsize: config.logging.maxSize,
      maxFiles: config.logging.maxFiles,
      tailable: true,
    }),
    
    // Separate file for errors
    new winston.transports.File({
      filename: path.join(path.dirname(config.logging.file), 'error.log'),
      level: 'error',
      maxsize: config.logging.maxSize,
      maxFiles: config.logging.maxFiles,
      tailable: true,
    }),
  ],
});

// Add console transport for development
if (config.server.nodeEnv !== 'production') {
  logger.add(new winston.transports.Console({
    format: consoleFormat
  }));
}

/**
 * Create child logger for specific modules
 * @param {string} module - Module name
 * @returns {winston.Logger} Child logger instance
 */
logger.child = (module) => {
  return logger.child({ module });
};

/**
 * Log agent decisions and actions
 * @param {string} agentType - Type of agent (planner/executor)
 * @param {string} sessionId - Session identifier
 * @param {string} action - Action taken
 * @param {Object} data - Additional data
 */
logger.logAgentAction = (agentType, sessionId, action, data = {}) => {
  logger.info('Agent action', {
    agentType,
    sessionId,
    action,
    ...data,
    timestamp: new Date().toISOString()
  });
};

/**
 * Log tool executions
 * @param {string} toolName - Name of the tool
 * @param {string} sessionId - Session identifier
 * @param {Object} input - Tool input
 * @param {Object} output - Tool output
 * @param {number} duration - Execution duration in ms
 */
logger.logToolExecution = (toolName, sessionId, input, output, duration) => {
  logger.info('Tool execution', {
    toolName,
    sessionId,
    input,
    output: typeof output === 'object' ? JSON.stringify(output) : output,
    duration,
    timestamp: new Date().toISOString()
  });
};

/**
 * Log API requests
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {number} duration - Request duration in ms
 */
logger.logApiRequest = (req, res, duration) => {
  const logData = {
    method: req.method,
    url: req.originalUrl,
    statusCode: res.statusCode,
    duration,
    userAgent: req.get('User-Agent'),
    ip: req.ip,
    timestamp: new Date().toISOString()
  };

  if (res.statusCode >= 400) {
    logger.error('API request error', logData);
  } else {
    logger.info('API request', logData);
  }
};

/**
 * Log cost tracking for OpenAI usage
 * @param {string} sessionId - Session identifier
 * @param {number} tokens - Tokens used
 * @param {number} cost - Estimated cost
 * @param {string} model - Model used
 */
logger.logCostTracking = (sessionId, tokens, cost, model) => {
  logger.info('Cost tracking', {
    sessionId,
    tokens,
    cost,
    model,
    timestamp: new Date().toISOString()
  });
};

module.exports = logger;
