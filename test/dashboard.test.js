const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDashboard, summarize } = require('../server');

test('null latency, reversed dates, and missing service-day rows stay honest', () => {
  const rows = [
    { date: '2026-10-03', service: 'api', requests: 30, errors: 3, p95_ms: null, cost_usd: 3 },
    { date: '2026-10-01', service: 'api', requests: 10, errors: 1, p95_ms: 100, cost_usd: 1 },
  ];

  const result = buildDashboard(rows, { service: 'api', from: '2026-10-01', to: '2026-10-03' });

  assert.deepEqual(result.trend.dates, ['2026-10-01', '2026-10-03']);
  assert.deepEqual(result.trend.requests, [10, 30]);
  assert.equal(result.summary.requests, 40);
  assert.equal(result.summary.avgP95Ms, 100);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows.some((row) => row.date === '2026-10-02'), false);
});

test('latency is unavailable rather than zero when every observation is null', () => {
  assert.equal(summarize([{ requests: 10, errors: 0, p95_ms: null }]).avgP95Ms, null);
});
