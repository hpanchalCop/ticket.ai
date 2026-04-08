'use strict';

const { buildCorrelationId } = require('../src/services/deduplicationService');

describe('buildCorrelationId', () => {
  const basePayload = {
    alert_id:       'alert-123',
    condition_name: 'High CPU',
    policy_name:    'Production Alerts',
    timestamp:      1700000000000, // ms
  };

  test('returns a non-empty string', () => {
    const id = buildCorrelationId(basePayload);
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });

  test('is deterministic – same input always produces same id', () => {
    const id1 = buildCorrelationId(basePayload);
    const id2 = buildCorrelationId({ ...basePayload });
    expect(id1).toBe(id2);
  });

  test('different condition_name produces different id', () => {
    const id1 = buildCorrelationId(basePayload);
    const id2 = buildCorrelationId({ ...basePayload, condition_name: 'Low Disk' });
    expect(id1).not.toBe(id2);
  });

  test('timestamps within the same minute share the same id', () => {
    const ts = 1700000010000; // firmly within a 60-second bucket
    const id1 = buildCorrelationId({ ...basePayload, timestamp: ts });
    const id2 = buildCorrelationId({ ...basePayload, timestamp: ts + 10000 }); // +10 s
    expect(id1).toBe(id2);
  });

  test('timestamps in different minutes produce different ids (no alert_id)', () => {
    const payload = { condition_name: 'CPU', policy_name: 'Prod', timestamp: 1700000060000 };
    const id1 = buildCorrelationId({ ...payload, timestamp: 1700000000000 });
    const id2 = buildCorrelationId({ ...payload, timestamp: 1700000060000 });
    expect(id1).not.toBe(id2);
  });
});
