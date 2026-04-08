'use strict';

const logger = require('../utils/logger');

/**
 * Express middleware that validates the shared-secret token sent in the
 * `X-Webhook-Token` request header.
 *
 * The expected token is read from the WEBHOOK_SECRET environment variable.
 * If the variable is not set the middleware passes the request through (useful
 * during local development), but logs a warning.
 */
function authMiddleware(req, res, next) {
  const secret = process.env.WEBHOOK_SECRET;

  if (!secret) {
    logger.warn('WEBHOOK_SECRET is not configured – skipping token validation');
    return next();
  }

  const provided = req.headers['x-webhook-token'];

  if (!provided) {
    logger.warn('Rejected request: missing X-Webhook-Token header', { path: req.path });
    return res.status(401).json({ success: false, message: 'Missing authentication token' });
  }

  // Constant-time comparison to prevent timing attacks
  if (!timingSafeEqual(provided, secret)) {
    logger.warn('Rejected request: invalid X-Webhook-Token', { path: req.path });
    return res.status(403).json({ success: false, message: 'Invalid authentication token' });
  }

  next();
}

/**
 * Constant-time string comparison to prevent timing-based token enumeration.
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;

  // Use Node's built-in crypto module for a true constant-time comparison
  const { timingSafeEqual: cryptoEqual } = require('crypto');
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);

  if (bufA.length !== bufB.length) {
    // Lengths differ – compare bufA with itself to burn constant time, then return false
    cryptoEqual(bufA, bufA);
    return false;
  }

  return cryptoEqual(bufA, bufB);
}

module.exports = authMiddleware;
