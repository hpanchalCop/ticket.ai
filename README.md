# ticket.ai — New Relic → ServiceNow Webhook Service

A production-ready Node.js webhook service that receives alert notifications from **New Relic APM** and automatically creates (or resolves) incidents in **ServiceNow**.

---

## Table of Contents

1. [Architecture](#architecture)
2. [Folder Structure](#folder-structure)
3. [Prerequisites](#prerequisites)
4. [Local Setup](#local-setup)
5. [Environment Variables](#environment-variables)
6. [Running the Service](#running-the-service)
7. [Docker](#docker)
8. [API Reference](#api-reference)
9. [Example Requests](#example-requests)
10. [Running Tests](#running-tests)
11. [Design Decisions](#design-decisions)

---

## Architecture

```
New Relic Alert
      │
      ▼  POST /webhook/newrelic
┌─────────────────────────────────┐
│         Auth Middleware         │  ← Token validation (X-Webhook-Token)
├─────────────────────────────────┤
│      Payload Validation         │  ← Joi schema (400 on invalid)
├─────────────────────────────────┤
│      Webhook Controller         │  ← Orchestrates the request lifecycle
├─────────────────────────────────┤
│       Webhook Service           │  ← Business logic: dedup, mapping
│   • Deduplication Service       │  ← Deterministic correlation ID (UUIDv5)
│   • Severity Mapper             │  ← CRITICAL/WARNING/INFO → urgency/impact
├─────────────────────────────────┤
│    ServiceNow Client            │  ← REST API integration
│   • Retry w/ exponential backoff│  ← Up to N attempts, jitter included
└─────────────────────────────────┘
```

### Layers

| Layer | Path | Responsibility |
|-------|------|----------------|
| Route | `src/routes/` | URL mounting, middleware chain |
| Controller | `src/controllers/` | HTTP request/response handling |
| Service | `src/services/` | Business logic, orchestration |
| Integration | `src/integrations/` | External API calls (ServiceNow) |
| Middleware | `src/middleware/` | Auth, payload validation |
| Utils | `src/utils/` | Logger, severity mapper, retry helper |

---

## Folder Structure

```
ticket.ai/
├── src/
│   ├── app.js                        # Express app factory
│   ├── routes/
│   │   ├── webhook.js                # POST /webhook/newrelic
│   │   └── health.js                 # GET /health
│   ├── controllers/
│   │   └── webhookController.js      # Request/response handling
│   ├── services/
│   │   ├── webhookService.js         # Core business logic
│   │   └── deduplicationService.js   # Correlation ID generation
│   ├── integrations/
│   │   └── serviceNowClient.js       # ServiceNow REST API client
│   ├── middleware/
│   │   ├── auth.js                   # Token authentication
│   │   └── validateWebhook.js        # Joi schema validation
│   └── utils/
│       ├── logger.js                 # Winston structured logger
│       ├── severityMapper.js         # Severity → urgency/impact
│       └── retry.js                  # Exponential backoff helper
├── tests/
│   ├── webhook.integration.test.js
│   ├── validateWebhook.test.js
│   ├── severityMapper.test.js
│   └── deduplicationService.test.js
├── docs/
│   ├── sample-payload.json           # Example ALERT webhook payload
│   └── sample-payload-close.json     # Example CLOSE webhook payload
├── index.js                          # Entry point, graceful shutdown
├── Dockerfile
├── .env.example
└── package.json
```

---

## Prerequisites

- **Node.js** ≥ 18
- **npm** ≥ 9
- A **ServiceNow** developer instance (free at [developer.servicenow.com](https://developer.servicenow.com))

---

## Local Setup

```bash
# 1. Clone the repository
git clone https://github.com/hpanchalCop/ticket.ai.git
cd ticket.ai

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Edit .env with your ServiceNow credentials and webhook secret
```

---

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `3000` | HTTP server port |
| `NODE_ENV` | No | `development` | `production` enables JSON log output |
| `LOG_LEVEL` | No | `info` | Winston log level |
| `WEBHOOK_SECRET` | Yes\* | — | Shared secret validated in `X-Webhook-Token` header. \*Optional in dev but required in prod. |
| `SERVICENOW_BASE_URL` | Yes | — | e.g. `https://yourinstance.service-now.com` |
| `SERVICENOW_USERNAME` | Yes | — | ServiceNow API user |
| `SERVICENOW_PASSWORD` | Yes | — | ServiceNow API password |
| `SERVICENOW_TIMEOUT_MS` | No | `10000` | HTTP timeout for ServiceNow calls (ms) |
| `RETRY_MAX_ATTEMPTS` | No | `3` | Total attempts before giving up |
| `RETRY_BASE_DELAY_MS` | No | `500` | Base delay for exponential backoff (ms) |

---

## Running the Service

```bash
# Development (auto-restart on file change)
npm run dev

# Production
npm start
```

---

## Docker

```bash
# Build the image
docker build -t ticket-ai .

# Run the container (pass env vars via --env-file)
docker run -p 3000:3000 --env-file .env ticket-ai
```

---

## API Reference

### `GET /health`

Liveness probe.

**Response `200`:**
```json
{
  "status": "ok",
  "service": "newrelic-servicenow-webhook",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "uptime": 123.45
}
```

---

### `POST /webhook/newrelic`

Receives a New Relic alert webhook and creates or resolves a ServiceNow incident.

**Headers:**

| Header | Value |
|--------|-------|
| `Content-Type` | `application/json` |
| `X-Webhook-Token` | Value of `WEBHOOK_SECRET` |

**Request body fields:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `condition_name` | string | ✅ | New Relic alert condition name |
| `policy_name` | string | ✅ | Alert policy name |
| `severity` | `CRITICAL` \| `WARNING` \| `INFO` | ✅ | Alert severity |
| `details` | string | No | Human-readable alert details |
| `timestamp` | number | No | Unix epoch in ms or s |
| `alert_id` | string | No | New Relic alert ID (improves deduplication) |
| `event_type` | `ALERT` \| `CLOSE` | No | Default: `ALERT`. Send `CLOSE` to auto-resolve. |
| `runbook_url` | string (URL) | No | Runbook link |
| `incident_url` | string (URL) | No | New Relic incident link |

**Responses:**

| Status | `action` | Description |
|--------|----------|-------------|
| `201` | `created` | New ServiceNow incident created |
| `201` | `resolved` | Existing incident resolved (CLOSE event) |
| `201` | `no_op` | CLOSE event but no open incident found |
| `200` | `duplicate` | Alert already has an open incident |
| `400` | — | Invalid payload |
| `401` | — | Missing auth token |
| `403` | — | Invalid auth token |
| `502` | — | ServiceNow API failed after all retries |

---

## Example Requests

### Create an incident (ALERT)

```bash
curl -X POST http://localhost:3000/webhook/newrelic \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Token: your-webhook-secret" \
  -d @docs/sample-payload.json
```

### Resolve an incident (CLOSE)

```bash
curl -X POST http://localhost:3000/webhook/newrelic \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Token: your-webhook-secret" \
  -d @docs/sample-payload-close.json
```

### Health check

```bash
curl http://localhost:3000/health
```

---

## Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage
```

The test suite covers:
- Severity mapping (unit)
- Joi payload validation (unit)
- Deduplication / correlation ID generation (unit)
- Full webhook endpoint integration tests (mocked ServiceNow client)

---

## Design Decisions

### Idempotency via UUIDv5 Correlation IDs
A deterministic UUIDv5 is derived from `alert_id + condition_name + policy_name + timestamp-minute-bucket`. The same alert delivered twice within the same 60-second window generates the same `correlation_id`, which is stored on the ServiceNow incident. Before creating a new incident the service queries ServiceNow for an existing open record with that `correlation_id`; if found, the duplicate is silently skipped.

### Exponential Backoff with Jitter
The retry helper applies `delay = baseDelay × 2^(attempt−1) + random(0–100ms)` jitter. Jitter prevents thundering-herd problems when multiple instances retry simultaneously after a ServiceNow outage.

### Stateless Design
No in-process state is stored. Deduplication relies entirely on ServiceNow's own database, making the service safe to run as multiple replicas (Kubernetes pods, ECS tasks, Lambda concurrency).

### Constant-Time Token Comparison
The auth middleware uses Node's `crypto.timingSafeEqual` to compare the incoming token with the expected secret, preventing timing-based enumeration attacks.

### Layered Architecture
Business logic is kept out of controllers (thin HTTP layer). Each layer has a single responsibility and can be unit-tested in isolation with mocks.

### Docker Multi-Stage Build
The final image is built from `node:20-alpine`, excludes dev dependencies, and runs as a non-root user — reducing attack surface and image size.
