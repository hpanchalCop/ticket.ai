'use strict';

const { v5: uuidv5 } = require('uuid');

/**
 * Deterministic UUID namespace for New Relic alert deduplication.
 * Any fixed UUID can serve as the namespace; this one was generated randomly.
 */
const NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

/**
 * Generates a stable, deterministic correlation ID from alert fields so that
 * retried or duplicate webhook deliveries for the *same alert* always produce
 * the same ID — enabling idempotent incident creation in ServiceNow.
 *
 * The ID is derived from:
 *   - alert_id   (if provided by New Relic)
 *   - condition_name
 *   - policy_name
 *   - timestamp  (rounded to the nearest minute to absorb minor delivery jitter)
 *
 * @param {Object} payload - validated New Relic webhook payload
 * @returns {string} UUIDv5 correlation ID
 */
function buildCorrelationId(payload) {
  const { alert_id, condition_name, policy_name, timestamp } = payload;

  // Normalise to milliseconds (timestamps > 1e12 are already ms; smaller values are seconds)
  const tsMs = timestamp ? (Number(timestamp) > 1e12 ? Number(timestamp) : Number(timestamp) * 1000) : 0;
  // Round to the nearest 60-second window to tolerate delivery jitter
  const tsMinute = tsMs ? Math.floor(tsMs / 60000) : 0;

  const seed = [
    alert_id || '',
    condition_name || '',
    policy_name || '',
    String(tsMinute),
  ].join('|');

  return uuidv5(seed, NAMESPACE);
}

module.exports = { buildCorrelationId };
