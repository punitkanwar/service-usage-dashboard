const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const dataPath = path.join(__dirname, 'service-usage.json');
const mimeTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };

function cleanRows(rows) {
  if (!Array.isArray(rows)) throw new Error('service-usage.json must contain an array');
  const seen = new Set();
  return rows.reduce((validRows, row) => {
    if (!row || typeof row.service !== 'string' || !row.service.trim() || typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return validRows;
    const timestamp = Date.parse(`${row.date}T00:00:00Z`);
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== row.date) return validRows;

    const normalized = { ...row, service: row.service.trim().toLowerCase() };
    const fingerprint = JSON.stringify(Object.keys(normalized).sort().map((key) => [key, normalized[key]]));
    if (!seen.has(fingerprint)) {
      seen.add(fingerprint);
      validRows.push(normalized);
    }
    return validRows;
  }, []);
}

function readRows() {
  return cleanRows(JSON.parse(fs.readFileSync(dataPath, 'utf8')));
}

function summarize(rows) {
  const totals = rows.reduce((result, row) => {
    result.requests += Number.isFinite(row.requests) ? row.requests : 0;
    result.errors += Number.isFinite(row.errors) ? row.errors : 0;
    result.cost += Number.isFinite(row.cost_usd) ? row.cost_usd : 0;
    if (Number.isFinite(row.p95_ms)) { result.latencyTotal += row.p95_ms; result.latencyCount += 1; }
    return result;
  }, { requests: 0, errors: 0, cost: 0, latencyTotal: 0, latencyCount: 0 });
  return { requests: totals.requests, errors: totals.errors, errorRate: totals.requests ? totals.errors / totals.requests : null, costUsd: Number(totals.cost.toFixed(2)), avgP95Ms: totals.latencyCount ? Math.round(totals.latencyTotal / totals.latencyCount) : null };
}

function detectLatencyRegression(rows) {
  const dates = [...new Set(rows.map((row) => row.date))].sort();
  if (dates.length < 14) return null;

  const baselineDates = new Set(dates.slice(-14, -7));
  const recentDates = new Set(dates.slice(-7));
  const byService = new Map();
  for (const row of rows) {
    if (!Number.isFinite(row.p95_ms)) continue;
    if (!byService.has(row.service)) byService.set(row.service, { baseline: [], recent: [] });
    const values = byService.get(row.service);
    if (baselineDates.has(row.date)) values.baseline.push(row.p95_ms);
    if (recentDates.has(row.date)) values.recent.push(row.p95_ms);
  }

  const regressions = [];
  for (const [service, values] of byService) {
    if (values.baseline.length < 5 || values.recent.length < 5) continue;
    const baselineMs = values.baseline.reduce((sum, value) => sum + value, 0) / values.baseline.length;
    const recentMs = values.recent.reduce((sum, value) => sum + value, 0) / values.recent.length;
    if (baselineMs <= 0) continue;
    const changePercent = ((recentMs - baselineMs) / baselineMs) * 100;
    if (changePercent >= 25) regressions.push({ service, baselineMs: Math.round(baselineMs), recentMs: Math.round(recentMs), changePercent: Math.round(changePercent) });
  }
  return regressions.sort((a, b) => b.changePercent - a.changePercent)[0] || null;
}

function buildDashboard(rows, { service = '', from = '', to = '', search = '' } = {}) {
  const normalizedRows = cleanRows(rows);
  const term = search.trim().toLowerCase();
  const filtered = normalizedRows.filter((row) => (!service || row.service === service.toLowerCase()) && (!from || row.date >= from) && (!to || row.date <= to) && (!term || `${row.service} ${row.region || ''}`.toLowerCase().includes(term)));
  const dates = [...new Set(filtered.map((row) => row.date))].sort();
  const services = [...new Set(normalizedRows.map((row) => row.service))].sort();
  const trend = dates.map((date) => summarize(filtered.filter((row) => row.date === date)).requests);
  return { summary: summarize(filtered), trend: { dates, requests: trend }, insight: detectLatencyRegression(filtered), services, rows: filtered.slice().sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service)) };
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': mimeTypes['.json'], 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  const allowedOrigins = (process.env.FRONTEND_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean);
  res.setHeader('Vary', 'Origin');
  if (origin && allowedOrigins.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/api/usage') {
    applyCors(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-max-age': '86400' });
      return res.end();
    }
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' });
    try { return sendJson(res, 200, buildDashboard(readRows(), Object.fromEntries(url.searchParams))); }
    catch (error) { return sendJson(res, 500, { error: 'Could not read usage data', detail: error.message }); }
  }

  let requested;
  try { requested = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1)); }
  catch { res.writeHead(400); return res.end('Bad request'); }
  const filename = path.resolve(__dirname, requested);
  if (!filename.startsWith(`${__dirname}${path.sep}`)) {
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.readFile(filename, (error, content) => {
    if (error) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': mimeTypes[path.extname(filename)] || 'application/octet-stream' });
    res.end(content);
  });
});

if (require.main === module) server.listen(PORT, HOST, () => console.log(`Dashboard and API ready at http://${HOST}:${PORT}`));
module.exports = { buildDashboard, cleanRows, detectLatencyRegression, readRows, server, summarize };
