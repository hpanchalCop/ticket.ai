'use strict';

require('dotenv').config();

const express = require('express');
const logger = require('./utils/logger');

// ── Route imports ──────────────────────────────────────────────────────────
const webhookRouter = require('./routes/webhook');
const healthRouter  = require('./routes/health');

// ── App factory ────────────────────────────────────────────────────────────

/**
 * Creates and configures the Express application.
 * Separating app creation from server listening makes the app testable
 * without actually binding to a port.
 *
 * @returns {import('express').Application}
 */
function createApp() {
  const app = express();

  // Parse JSON bodies; cap at 1 MB to mitigate oversized-payload attacks
  app.use(express.json({ limit: '1mb' }));

  // ── Routes ────────────────────────────────────────────────────────────────
  app.use('/webhook', webhookRouter);
  app.use('/health',  healthRouter);

  // ── 404 handler ───────────────────────────────────────────────────────────
  app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Not found' });
  });

  // ── Global error handler ──────────────────────────────────────────────────
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    logger.error('Unhandled error', { error: err.message, stack: err.stack });
    res.status(500).json({ success: false, message: 'Internal server error' });
  });

  return app;
}

module.exports = { createApp };
