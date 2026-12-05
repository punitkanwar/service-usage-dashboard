const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDashboard, cleanRows, detectLatencyRegression, summarize } = require('../server');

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

test('normalizes service casing, drops exact duplicates and invalid calendar dates', () => {
  const row = { date: '2026-10-19', service: 'Payments-API', requests: 20, errors: 1, p95_ms: null, cost_usd: -2 };
  const cleaned = cleanRows([row, { ...row, service: 'payments-api' }, { ...row, date: '2026-02-31' }]);

  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].service, 'payments-api');
  assert.equal(cleaned[0].cost_usd, -2);
  assert.equal(cleaned[0].p95_ms, null);
});

test('search filters by service or region and reports a material recent latency increase', () => {
  const rows = Array.from({ length: 14 }, (_, index) => ({
    date: new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10),
    service: 'search',
    region: 'eu-west-1',
    requests: 100,
    errors: 1,
    p95_ms: index < 7 ? 100 : 140,
    cost_usd: 1,
  }));
  const result = buildDashboard(rows, { search: 'EU-WEST' });

  assert.equal(result.rows.length, 14);
  assert.deepEqual(result.insight, { service: 'search', baselineMs: 100, recentMs: 140, changePercent: 40 });
  assert.equal(buildDashboard(rows, { search: 'missing' }).insight, null);
});

test('does not make a latency comparison for a window shorter than fourteen dates', () => {
  assert.equal(detectLatencyRegression([{ date: '2026-10-01', service: 'api', p95_ms: 100 }]), null);
});
