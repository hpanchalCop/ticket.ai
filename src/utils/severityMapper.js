'use strict';

/**
 * Maps New Relic severity levels to ServiceNow urgency/impact values.
 *
 * ServiceNow urgency/impact scale:
 *   1 = Critical / High
 *   2 = Medium
 *   3 = Low
 */
const SEVERITY_MAP = {
  CRITICAL: { urgency: 1, impact: 1 },
  WARNING:  { urgency: 2, impact: 2 },
  INFO:     { urgency: 3, impact: 3 },
};

/**
 * Returns ServiceNow urgency and impact for the given New Relic severity.
 * Defaults to INFO (urgency: 3, impact: 3) if the severity is unrecognised.
 *
 * @param {string} severity - New Relic severity string (e.g. "CRITICAL")
 * @returns {{ urgency: number, impact: number }}
 */
function mapSeverity(severity) {
  const key = (severity || '').toUpperCase();
  return SEVERITY_MAP[key] || SEVERITY_MAP.INFO;
}

module.exports = { mapSeverity, SEVERITY_MAP };
