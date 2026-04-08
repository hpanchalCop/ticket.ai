'use strict';

const { createLogger, format, transports } = require('winston');

const { combine, timestamp, errors, json, colorize, simple } = format;

const isProduction = process.env.NODE_ENV === 'production';

/**
 * Structured logger using Winston.
 * - In production: JSON output (suitable for log aggregators like CloudWatch, Datadog)
 * - In development: colourised human-readable output
 */
const logger = createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: isProduction
    ? combine(timestamp(), errors({ stack: true }), json())
    : combine(colorize(), timestamp({ format: 'HH:mm:ss' }), errors({ stack: true }), simple()),
  defaultMeta: { service: 'newrelic-servicenow-webhook' },
  transports: [new transports.Console()],
});

module.exports = logger;
