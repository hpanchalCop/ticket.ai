'use strict';

const logger = require('./logger');

/**
 * Retries an async function with exponential backoff.
 *
 * @param {Function} fn          - async function to retry (must return a Promise)
 * @param {Object}  [options]
 * @param {number}  [options.maxAttempts=3]    - total number of attempts
 * @param {number}  [options.baseDelayMs=500]  - base delay in milliseconds
 * @param {string}  [options.label='operation'] - label used in log messages
 * @returns {Promise<*>} - resolves with the result of `fn` or rejects after all retries
 */
async function retryWithBackoff(fn, { maxAttempts = 3, baseDelayMs = 500, label = 'operation' } = {}) {
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const isLastAttempt = attempt === maxAttempts;

      if (isLastAttempt) {
        logger.error(`${label} failed after ${maxAttempts} attempts`, {
          error: err.message,
          attempts: maxAttempts,
        });
        break;
      }

      // Exponential backoff with jitter: delay = baseDelay * 2^(attempt-1) + random jitter
      const delay = baseDelayMs * Math.pow(2, attempt - 1) + Math.random() * 100;
      logger.warn(`${label} failed on attempt ${attempt}/${maxAttempts}. Retrying in ${Math.round(delay)}ms`, {
        error: err.message,
        attempt,
      });
      await sleep(delay);
    }
  }

  throw lastError;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { retryWithBackoff };
