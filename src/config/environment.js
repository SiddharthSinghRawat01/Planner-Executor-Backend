const dotenv = require('dotenv');
const path = require('path');

// Load environment variables
dotenv.config();

/**
 * Environment configuration with validation and defaults
 */
const config = {
  // Server Configuration
  server: {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT, 10) || 3000,
    host: process.env.HOST || 'localhost',
  },

  // OpenAI Configuration
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || 'gpt-4-1106-preview',
    maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS, 10) || 2000, // Reduced to prevent rate limits
    temperature: parseFloat(process.env.OPENAI_TEMPERATURE) || 0.7,
  },

  // JWT Configuration
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000, // 15 minutes
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || 100,
    skipSuccessfulRequests: process.env.RATE_LIMIT_SKIP_SUCCESSFUL_REQUESTS === 'true',
  },

  // External APIs
  apis: {
    weather: {
      key: process.env.WEATHER_API_KEY,
      url: process.env.WEATHER_API_URL || 'https://api.openweathermap.org/data/2.5',
    },
    beach: {
      url: process.env.BEACH_API_URL || 'https://api.example.com/beaches',
      key: process.env.BEACH_API_KEY,
    },
    accommodation: {
      url: process.env.ACCOMMODATION_API_URL || 'https://api.example.com/accommodations',
      key: process.env.ACCOMMODATION_API_KEY,
    },
  },

  // Agent Configuration
  agent: {
    conversationTimeout: parseInt(process.env.AGENT_CONVERSATION_TIMEOUT, 10) || 300000, // 5 minutes
    maxIterations: parseInt(process.env.AGENT_MAX_ITERATIONS, 10) || 20,
    costLimit: parseFloat(process.env.AGENT_COST_LIMIT) || 10.0,
  },

  // Logging Configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: process.env.LOG_FILE || path.join(__dirname, '../../logs/app.log'),
    maxSize: process.env.LOG_MAX_SIZE || '10m',
    maxFiles: parseInt(process.env.LOG_MAX_FILES, 10) || 5,
  },

  // Security Configuration
  security: {
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS, 10) || 12,
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    helmetCspEnabled: process.env.HELMET_CSP_ENABLED === 'true',
  },

  // Cache Configuration
  cache: {
    ttl: parseInt(process.env.CACHE_TTL, 10) || 3600, // 1 hour
    checkPeriod: parseInt(process.env.CACHE_CHECK_PERIOD, 10) || 600, // 10 minutes
  },

  // Monitoring Configuration
  monitoring: {
    enableMetrics: process.env.ENABLE_METRICS === 'true',
    metricsPort: parseInt(process.env.METRICS_PORT, 10) || 9090,
  },
};

/**
 * Validate required environment variables
 */
function validateConfig() {
  const requiredVars = [
    'OPENAI_API_KEY',
    'JWT_SECRET',
  ];

  const missingVars = requiredVars.filter(varName => !process.env[varName]);

  if (missingVars.length > 0) {
    throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
  }

  // Validate OpenAI API key format
  if (!config.openai.apiKey.startsWith('sk-')) {
    throw new Error('Invalid OpenAI API key format');
  }

  // Validate JWT secret length
  if (config.jwt.secret.length < 32) {
    throw new Error('JWT secret must be at least 32 characters long');
  }
}

// Validate configuration in production
if (config.server.nodeEnv === 'production') {
  validateConfig();
}

module.exports = config;
