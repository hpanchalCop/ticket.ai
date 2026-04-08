'use strict';

require('dotenv').config();

const { createApp } = require('./src/app');
const logger = require('./src/utils/logger');

const PORT = parseInt(process.env.PORT || '3000', 10);

const app = createApp();

const server = app.listen(PORT, () => {
  logger.info(`Server listening on port ${PORT}`, { port: PORT, env: process.env.NODE_ENV || 'development' });
});

// ── Graceful shutdown ──────────────────────────────────────────────────────

function shutdown(signal) {
  logger.info(`Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });

  // Force-exit if graceful shutdown takes too long
  setTimeout(() => {
    logger.error('Graceful shutdown timed out – forcing exit');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', { reason: String(reason) });
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', { error: err.message, stack: err.stack });
  process.exit(1);
});

module.exports = server; // exported for testing
