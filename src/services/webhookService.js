'use strict';

const logger = require('../utils/logger');
const { mapSeverity } = require('../utils/severityMapper');
const { buildCorrelationId } = require('./deduplicationService');
const {
  createIncident,
  resolveIncident,
  findIncidentByCorrelationId,
} = require('../integrations/serviceNowClient');

/**
 * Processes a validated New Relic alert webhook payload.
 *
 * Workflow:
 *  1. Build a deterministic correlation ID for idempotency.
 *  2. Check ServiceNow for an existing open incident with the same correlation ID.
 *  3a. If found and event_type is CLOSE → resolve the incident.
 *  3b. If found and event_type is ALERT → return the existing incident (skip duplicate).
 *  4. If not found → map fields and create a new incident.
 *
 * @param {Object} payload - validated New Relic webhook payload
 * @returns {Promise<{ action: string, incident: Object }>}
 */
async function processAlert(payload) {
  const {
    condition_name,
    policy_name,
    severity,
    details,
    timestamp,
    event_type = 'ALERT',
    runbook_url,
    incident_url,
  } = payload;

  const correlationId = buildCorrelationId(payload);

  logger.info('Processing New Relic alert', {
    correlationId,
    condition_name,
    policy_name,
    severity,
    event_type,
  });

  // Check for an existing incident to enforce idempotency
  const existingIncident = await findIncidentByCorrelationId(correlationId);

  // ── Resolution event ──────────────────────────────────────────────────────
  if (event_type.toUpperCase() === 'CLOSE') {
    if (existingIncident) {
      logger.info('Resolving existing ServiceNow incident', {
        sysId: existingIncident.sys_id,
        number: existingIncident.number,
        correlationId,
      });

      const resolved = await resolveIncident(
        existingIncident.sys_id,
        `Auto-resolved: New Relic condition "${condition_name}" cleared`
      );

      return { action: 'resolved', incident: resolved };
    }

    // No open incident to resolve – nothing to do
    logger.info('No open incident found to resolve; skipping', { correlationId });
    return { action: 'no_op', incident: null };
  }

  // ── Deduplication check (ALERT event) ─────────────────────────────────────
  if (existingIncident) {
    logger.info('Duplicate alert detected – returning existing incident', {
      number: existingIncident.number,
      correlationId,
    });
    return { action: 'duplicate', incident: existingIncident };
  }

  // ── Create new incident ───────────────────────────────────────────────────
  const { urgency, impact } = mapSeverity(severity);

  // Build a readable description
  const tsFormatted = timestamp ? new Date(Number(timestamp)).toISOString() : 'N/A';
  const descriptionLines = [
    `Alert condition : ${condition_name}`,
    `Policy          : ${policy_name}`,
    `Severity        : ${severity}`,
    `Timestamp       : ${tsFormatted}`,
    `Details         : ${details || 'N/A'}`,
    runbook_url ? `Runbook URL     : ${runbook_url}` : null,
    incident_url ? `Incident URL    : ${incident_url}` : null,
  ].filter(Boolean);

  const incidentData = {
    short_description: `[New Relic] ${condition_name} – ${policy_name} (${severity})`,
    description: descriptionLines.join('\n'),
    urgency,
    impact,
    correlation_id: correlationId,
    // Caller/caller_id can be mapped via env if desired; omitted here to stay generic
  };

  const created = await createIncident(incidentData);

  logger.info('ServiceNow incident created', {
    number: created.number,
    sys_id: created.sys_id,
    correlationId,
    urgency,
    impact,
  });

  return { action: 'created', incident: created };
}

module.exports = { processAlert };
