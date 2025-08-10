#!/usr/bin/env node

/**
 * AI Travel Agent - Main Application Entry Point
 * 
 * Production-ready Node.js Express API implementing a Planner-Executor AI Travel Agent
 * using the Autogen framework for Indian blue flag beaches.
 */

const Server = require('./src/server');
const logger = require('./src/config/logger');

// Create and start server
const server = new Server();

server.start()
  .then(() => {
    logger.info('AI Travel Agent API is running successfully');
  })
  .catch(error => {
    logger.error('Failed to start AI Travel Agent API', {
      error: error.message,
      stack: error.stack
    });
    process.exit(1);
  });
