'use strict';

const Joi = require('joi');

/**
 * Schema for an inbound New Relic alert webhook payload.
 *
 * Required fields are those that must be present for incident creation.
 * Optional fields are accepted but not required.
 */
const newRelicPayloadSchema = Joi.object({
  // Core alert fields
  condition_name: Joi.string().trim().min(1).required(),
  policy_name:    Joi.string().trim().min(1).required(),
  severity:       Joi.string().valid('CRITICAL', 'WARNING', 'INFO').uppercase().required(),
  details:        Joi.string().trim().allow('').optional(),
  timestamp:      Joi.number().integer().positive().optional(), // Unix epoch (ms or s)

  // Optional but useful for deduplication
  alert_id:       Joi.string().trim().optional(),

  // Resolution event support
  event_type:     Joi.string().valid('ALERT', 'CLOSE').uppercase().optional(),

  // Additional New Relic fields (passed through)
  runbook_url:    Joi.string().uri().optional(),
  incident_url:   Joi.string().uri().optional(),
  account_id:     Joi.alternatives().try(Joi.string(), Joi.number()).optional(),
}).options({ allowUnknown: true }); // accept extra fields from New Relic without rejecting

/**
 * Validates an incoming webhook payload against the New Relic schema.
 *
 * @param {Object} payload - raw request body
 * @returns {{ value: Object, error: import('joi').ValidationError | undefined }}
 */
function validatePayload(payload) {
  return newRelicPayloadSchema.validate(payload, { abortEarly: false });
}

module.exports = { validatePayload, newRelicPayloadSchema };
