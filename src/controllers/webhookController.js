'use strict';

const logger = require('../utils/logger');
const { validatePayload } = require('../middleware/validateWebhook');
const { processAlert } = require('../services/webhookService');

/**
 * POST /webhook/newrelic
 *
 * Receives a New Relic alert webhook, validates the payload, and delegates
 * processing to the webhook service which handles deduplication and
 * ServiceNow incident creation/resolution.
 */
async function handleNewRelicWebhook(req, res) {
  // 1. Validate the incoming payload
  const { value: payload, error } = validatePayload(req.body);

  if (error) {
    const messages = error.details.map((d) => d.message);
    logger.warn('Invalid webhook payload', { validation_errors: messages, body: req.body });
    return res.status(400).json({
      success: false,
      message: 'Invalid payload',
      errors: messages,
    });
  }

  // 2. Process the alert (idempotent)
  try {
    const result = await processAlert(payload);

    // Map internal action to an appropriate HTTP status
    const status = result.action === 'duplicate' ? 200 : 201;

    return res.status(status).json({
      success: true,
      action: result.action,
      incident: result.incident,
    });
  } catch (err) {
    logger.error('Failed to process New Relic webhook', {
      error: err.message,
      stack: err.stack,
      payload,
    });

    return res.status(502).json({
      success: false,
      message: 'Failed to create/update ServiceNow incident after retries',
    });
  }
}

module.exports = { handleNewRelicWebhook };
