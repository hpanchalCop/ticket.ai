'use strict';

const { validatePayload } = require('../src/middleware/validateWebhook');

describe('validatePayload', () => {
  const validPayload = {
    condition_name: 'High CPU',
    policy_name:    'Production Alerts',
    severity:       'CRITICAL',
    details:        'CPU above 90% for 5 minutes',
    timestamp:      1700000000,
  };

  test('accepts a valid payload', () => {
    const { error } = validatePayload(validPayload);
    expect(error).toBeUndefined();
  });

  test('normalises severity to uppercase', () => {
    const { value } = validatePayload({ ...validPayload, severity: 'critical' });
    expect(value.severity).toBe('CRITICAL');
  });

  test('rejects missing condition_name', () => {
    const { error } = validatePayload({ ...validPayload, condition_name: undefined });
    expect(error).toBeDefined();
    expect(error.details[0].message).toMatch(/condition_name/);
  });

  test('rejects missing policy_name', () => {
    const { error } = validatePayload({ ...validPayload, policy_name: undefined });
    expect(error).toBeDefined();
  });

  test('rejects invalid severity', () => {
    const { error } = validatePayload({ ...validPayload, severity: 'EXTREME' });
    expect(error).toBeDefined();
  });

  test('accepts optional fields', () => {
    const { error } = validatePayload({
      ...validPayload,
      alert_id:     'abc-123',
      event_type:   'CLOSE',
      runbook_url:  'https://example.com/runbook',
    });
    expect(error).toBeUndefined();
  });

  test('rejects invalid runbook_url', () => {
    const { error } = validatePayload({ ...validPayload, runbook_url: 'not-a-url' });
    expect(error).toBeDefined();
  });
});
