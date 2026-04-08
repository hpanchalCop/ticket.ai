'use strict';

const { Router } = require('express');
const authMiddleware = require('../middleware/auth');
const { handleNewRelicWebhook } = require('../controllers/webhookController');

const router = Router();

/**
 * POST /webhook/newrelic
 *
 * Protected by the shared-secret token middleware.
 * Auth must pass before the controller is invoked.
 */
router.post('/newrelic', authMiddleware, handleNewRelicWebhook);

module.exports = router;
