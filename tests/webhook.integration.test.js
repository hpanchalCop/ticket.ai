'use strict';

const request = require('supertest');
const { createApp } = require('../src/app');

// Mock the ServiceNow client so integration tests do not make real HTTP calls
jest.mock('../src/integrations/serviceNowClient', () => ({
  findIncidentByCorrelationId: jest.fn(),
  createIncident: jest.fn(),
  resolveIncident: jest.fn(),
}));

const serviceNowClient = require('../src/integrations/serviceNowClient');

const app = createApp();

const VALID_PAYLOAD = {
  condition_name: 'High CPU',
  policy_name:    'Production Alerts',
  severity:       'CRITICAL',
  details:        'CPU above 90% for 5 minutes',
  timestamp:      1700000000,
};

const TOKEN = 'test-secret';

beforeEach(() => {
  process.env.WEBHOOK_SECRET = TOKEN;
  jest.clearAllMocks();
});

afterAll(() => {
  delete process.env.WEBHOOK_SECRET;
});

describe('GET /health', () => {
  test('returns 200 with status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('POST /webhook/newrelic', () => {
  test('returns 401 when token is missing', async () => {
    const res = await request(app)
      .post('/webhook/newrelic')
      .send(VALID_PAYLOAD);
    expect(res.status).toBe(401);
  });

  test('returns 403 when token is wrong', async () => {
    const res = await request(app)
      .post('/webhook/newrelic')
      .set('X-Webhook-Token', 'wrong-token')
      .send(VALID_PAYLOAD);
    expect(res.status).toBe(403);
  });

  test('returns 400 for invalid payload (missing condition_name)', async () => {
    const res = await request(app)
      .post('/webhook/newrelic')
      .set('X-Webhook-Token', TOKEN)
      .send({ ...VALID_PAYLOAD, condition_name: undefined });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('creates a new incident (action: created)', async () => {
    serviceNowClient.findIncidentByCorrelationId.mockResolvedValue(null);
    serviceNowClient.createIncident.mockResolvedValue({
      sys_id: 'sys-001',
      number: 'INC0001',
    });

    const res = await request(app)
      .post('/webhook/newrelic')
      .set('X-Webhook-Token', TOKEN)
      .send(VALID_PAYLOAD);

    expect(res.status).toBe(201);
    expect(res.body.action).toBe('created');
    expect(serviceNowClient.createIncident).toHaveBeenCalledTimes(1);
    const callArg = serviceNowClient.createIncident.mock.calls[0][0];
    expect(callArg.urgency).toBe(1);
    expect(callArg.impact).toBe(1);
  });

  test('returns existing incident for duplicate alert (action: duplicate)', async () => {
    serviceNowClient.findIncidentByCorrelationId.mockResolvedValue({
      sys_id: 'sys-001',
      number: 'INC0001',
    });

    const res = await request(app)
      .post('/webhook/newrelic')
      .set('X-Webhook-Token', TOKEN)
      .send(VALID_PAYLOAD);

    expect(res.status).toBe(200);
    expect(res.body.action).toBe('duplicate');
    expect(serviceNowClient.createIncident).not.toHaveBeenCalled();
  });

  test('resolves an existing incident on CLOSE event (action: resolved)', async () => {
    serviceNowClient.findIncidentByCorrelationId.mockResolvedValue({
      sys_id: 'sys-001',
      number: 'INC0001',
    });
    serviceNowClient.resolveIncident.mockResolvedValue({
      sys_id: 'sys-001',
      number: 'INC0001',
      state: '6',
    });

    const res = await request(app)
      .post('/webhook/newrelic')
      .set('X-Webhook-Token', TOKEN)
      .send({ ...VALID_PAYLOAD, event_type: 'CLOSE' });

    expect(res.status).toBe(201);
    expect(res.body.action).toBe('resolved');
    expect(serviceNowClient.resolveIncident).toHaveBeenCalledWith(
      'sys-001',
      expect.stringContaining('High CPU')
    );
  });

  test('returns no_op when CLOSE event has no matching open incident', async () => {
    serviceNowClient.findIncidentByCorrelationId.mockResolvedValue(null);

    const res = await request(app)
      .post('/webhook/newrelic')
      .set('X-Webhook-Token', TOKEN)
      .send({ ...VALID_PAYLOAD, event_type: 'CLOSE' });

    expect(res.status).toBe(201);
    expect(res.body.action).toBe('no_op');
  });

  test('returns 502 when ServiceNow throws after retries', async () => {
    serviceNowClient.findIncidentByCorrelationId.mockResolvedValue(null);
    serviceNowClient.createIncident.mockRejectedValue(new Error('ServiceNow down'));

    const res = await request(app)
      .post('/webhook/newrelic')
      .set('X-Webhook-Token', TOKEN)
      .send(VALID_PAYLOAD);

    expect(res.status).toBe(502);
    expect(res.body.success).toBe(false);
  });

  test('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/unknown');
    expect(res.status).toBe(404);
  });
});
