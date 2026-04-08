'use strict';

const { mapSeverity } = require('../src/utils/severityMapper');

describe('mapSeverity', () => {
  test('CRITICAL maps to urgency 1, impact 1', () => {
    expect(mapSeverity('CRITICAL')).toEqual({ urgency: 1, impact: 1 });
  });

  test('WARNING maps to urgency 2, impact 2', () => {
    expect(mapSeverity('WARNING')).toEqual({ urgency: 2, impact: 2 });
  });

  test('INFO maps to urgency 3, impact 3', () => {
    expect(mapSeverity('INFO')).toEqual({ urgency: 3, impact: 3 });
  });

  test('lowercase input is normalised', () => {
    expect(mapSeverity('critical')).toEqual({ urgency: 1, impact: 1 });
    expect(mapSeverity('warning')).toEqual({ urgency: 2, impact: 2 });
  });

  test('unknown severity defaults to INFO mapping', () => {
    expect(mapSeverity('UNKNOWN')).toEqual({ urgency: 3, impact: 3 });
    expect(mapSeverity('')).toEqual({ urgency: 3, impact: 3 });
    expect(mapSeverity(null)).toEqual({ urgency: 3, impact: 3 });
    expect(mapSeverity(undefined)).toEqual({ urgency: 3, impact: 3 });
  });
});
