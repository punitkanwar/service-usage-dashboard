const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const dataPath = path.join(__dirname, 'service-usage.json');
const mimeTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };

function readRows() {
  const rows = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  if (!Array.isArray(rows)) throw new Error('service-usage.json must contain an array');
  return rows.filter((row) => row && typeof row.service === 'string' && row.service && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && Number.isFinite(Date.parse(`${row.date}T00:00:00Z`)));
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

function buildDashboard(rows, { service = '', from = '', to = '' } = {}) {
  const filtered = rows.filter((row) => (!service || row.service === service) && (!from || row.date >= from) && (!to || row.date <= to));
  const dates = [...new Set(filtered.map((row) => row.date))].sort();
  const services = [...new Set(rows.map((row) => row.service))].sort();
  const trend = dates.map((date) => summarize(filtered.filter((row) => row.date === date)).requests);
  return { summary: summarize(filtered), trend: { dates, requests: trend }, services, rows: filtered.slice().sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service)) };
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': mimeTypes['.json'], 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/api/usage') {
    try { return sendJson(res, 200, buildDashboard(readRows(), Object.fromEntries(url.searchParams))); }
    catch (error) { return sendJson(res, 500, { error: 'Could not read usage data', detail: error.message }); }
  }

  const requested = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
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
module.exports = { buildDashboard, readRows, server, summarize };
