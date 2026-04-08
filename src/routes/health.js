'use strict';

const { Router } = require('express');

const router = Router();

/**
 * GET /health
 *
 * Lightweight liveness probe. Returns 200 with basic service metadata.
 * Can be extended to check downstream connectivity (ServiceNow reachability)
 * for a more thorough readiness probe.
 */
router.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'newrelic-servicenow-webhook',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

module.exports = router;
