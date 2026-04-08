'use strict';

const axios = require('axios');
const logger = require('../utils/logger');
const { retryWithBackoff } = require('../utils/retry');

/**
 * Low-level ServiceNow REST API client.
 *
 * All credentials and base URL are read from environment variables so that
 * nothing sensitive is ever hardcoded.
 */

function buildClient() {
  const baseURL = process.env.SERVICENOW_BASE_URL;
  const username = process.env.SERVICENOW_USERNAME;
  const password = process.env.SERVICENOW_PASSWORD;

  if (!baseURL || !username || !password) {
    throw new Error(
      'ServiceNow credentials are not fully configured. ' +
      'Please set SERVICENOW_BASE_URL, SERVICENOW_USERNAME, and SERVICENOW_PASSWORD.'
    );
  }

  return axios.create({
    baseURL,
    auth: { username, password },
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    timeout: parseInt(process.env.SERVICENOW_TIMEOUT_MS || '10000', 10),
  });
}

/**
 * Creates a new incident in ServiceNow.
 *
 * @param {Object} incidentData - fields to set on the incident record
 * @param {string} incidentData.short_description
 * @param {string} incidentData.description
 * @param {number} incidentData.urgency  (1=High, 2=Medium, 3=Low)
 * @param {number} incidentData.impact   (1=High, 2=Medium, 3=Low)
 * @param {string} [incidentData.correlation_id] - used for deduplication
 * @returns {Promise<Object>} created incident record from ServiceNow
 */
async function createIncident(incidentData) {
  const client = buildClient();
  const maxAttempts = parseInt(process.env.RETRY_MAX_ATTEMPTS || '3', 10);
  const baseDelayMs = parseInt(process.env.RETRY_BASE_DELAY_MS || '500', 10);

  return retryWithBackoff(
    async () => {
      logger.info('Calling ServiceNow API to create incident', {
        short_description: incidentData.short_description,
        urgency: incidentData.urgency,
        impact: incidentData.impact,
      });

      const response = await client.post('/api/now/table/incident', incidentData);
      return response.data.result;
    },
    { maxAttempts, baseDelayMs, label: 'ServiceNow createIncident' }
  );
}

/**
 * Closes / resolves an existing incident in ServiceNow.
 *
 * ServiceNow requires state=6 (Resolved) together with a close_code and
 * close_notes to resolve an incident via the REST API.
 *
 * @param {string} sysId      - ServiceNow sys_id of the incident
 * @param {string} [notes]    - resolution notes
 * @returns {Promise<Object>} updated incident record
 */
async function resolveIncident(sysId, notes = 'Auto-resolved by New Relic alert closure') {
  const client = buildClient();
  const maxAttempts = parseInt(process.env.RETRY_MAX_ATTEMPTS || '3', 10);
  const baseDelayMs = parseInt(process.env.RETRY_BASE_DELAY_MS || '500', 10);

  return retryWithBackoff(
    async () => {
      logger.info('Calling ServiceNow API to resolve incident', { sysId });

      const response = await client.patch(`/api/now/table/incident/${sysId}`, {
        state: 6,           // Resolved
        close_code: 'Solved (Permanently)',
        close_notes: notes,
      });
      return response.data.result;
    },
    { maxAttempts, baseDelayMs, label: 'ServiceNow resolveIncident' }
  );
}

/**
 * Searches for an existing incident by its correlation_id.
 * Used to implement idempotency (avoid duplicate tickets).
 *
 * @param {string} correlationId
 * @returns {Promise<Object|null>} existing incident or null
 */
async function findIncidentByCorrelationId(correlationId) {
  const client = buildClient();

  try {
    const response = await client.get('/api/now/table/incident', {
      params: {
        sysparm_query: `correlation_id=${correlationId}^state!=7`, // state 7 = Closed
        sysparm_limit: 1,
        sysparm_fields: 'sys_id,number,state,short_description,correlation_id',
      },
    });

    const results = response.data.result;
    return results && results.length > 0 ? results[0] : null;
  } catch (err) {
    // Non-critical – if lookup fails we proceed to creation
    logger.warn('Could not query ServiceNow for existing incident', {
      correlationId,
      error: err.message,
    });
    return null;
  }
}

module.exports = { createIncident, resolveIncident, findIncidentByCorrelationId };
