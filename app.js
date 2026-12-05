const serviceFilter = document.querySelector('#service-filter');
const fromFilter = document.querySelector('#from-filter');
const toFilter = document.querySelector('#to-filter');
const searchFilter = document.querySelector('#search-filter');
const chart = document.querySelector('#chart');
const errorMessage = document.querySelector('#error-message');
const numberFormat = new Intl.NumberFormat('en-US');
let activeRequest;
let searchTimer;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function chartMarkup(trend) {
  const { dates, requests } = trend;
  if (!dates.length) return '<div class="chart-loading">No service rows match this selection.</div>';
  const width = 900;
  const height = 126;
  const max = Math.max(...requests, 1);
  const roundedMax = Math.ceil(max / 10000) * 10000 || 1;
  const points = requests.map((value, index) => ({ x: dates.length < 2 ? width / 2 : (index / (dates.length - 1)) * width, y: height - (value / roundedMax) * (height - 4), value, date: dates[index] }));
  const line = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  const labels = dates.length < 5 ? dates : [dates[0], dates[Math.floor((dates.length - 1) / 3)], dates[Math.floor(2 * (dates.length - 1) / 3)], dates.at(-1)];
  const uniqueLabels = [...new Set(labels)];
  const ticks = [roundedMax, Math.round(roundedMax * 2 / 3), Math.round(roundedMax / 3), 0];
  const formatAxis = (number) => number === 0 ? '0' : `${(number / 1000).toFixed(number % 1000 ? 1 : 0)}k`;
  return `<div class="chart-y-axis">${ticks.map((tick) => `<span>${formatAxis(tick)}</span>`).join('')}</div><svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#81d9a0" stop-opacity=".16"/><stop offset="100%" stop-color="#81d9a0" stop-opacity="0"/></linearGradient></defs>${ticks.map((tick) => { const y = height - (tick / roundedMax) * (height - 4); return `<line class="chart-grid" x1="0" y1="${y}" x2="${width}" y2="${y}"/>`; }).join('')}<path class="chart-area" d="${area}"/><path class="chart-line" d="${line}"/>${points.length <= 12 ? points.map((point) => `<circle class="chart-point" cx="${point.x}" cy="${point.y}" r="3"><title>${escapeHtml(point.date)}: ${numberFormat.format(point.value)} requests</title></circle>`).join('') : ''}</svg><div class="chart-x-axis">${uniqueLabels.map((date) => `<span>${escapeHtml(date.slice(5))}</span>`).join('')}</div>`;
}

function displayData(data) {
  const { summary, trend, services, insight } = data;
  const selectedService = serviceFilter.value;
  serviceFilter.innerHTML = '<option value="">All services</option>' + services.map((service) => `<option value="${escapeHtml(service)}">${escapeHtml(service)}</option>`).join('');
  serviceFilter.value = selectedService;
  document.querySelector('#requests-value').textContent = numberFormat.format(summary.requests);
  document.querySelector('#errors-value').textContent = summary.errorRate === null ? '—' : `${(summary.errorRate * 100).toFixed(2)}%`;
  document.querySelector('#error-count').textContent = numberFormat.format(summary.errors);
  document.querySelector('#latency-value').textContent = summary.avgP95Ms === null ? '—' : `${numberFormat.format(summary.avgP95Ms)} ms`;
  document.querySelector('#cost-value').textContent = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(summary.costUsd);
  document.querySelector('#window-label').textContent = trend.dates.length ? `${trend.dates[0]} — ${trend.dates.at(-1)}` : 'NO MATCHING DATES';
  document.querySelector('#report-date').textContent = trend.dates.length ? `UPDATED ${trend.dates.at(-1)}` : 'USAGE OVERVIEW';
  document.querySelector('#footer-count').textContent = `${trend.dates.length} ${trend.dates.length === 1 ? 'DAY' : 'DAYS'} IN VIEW`;
  chart.innerHTML = chartMarkup(trend);
  const insightCard = document.querySelector('#insight-card');
  insightCard.hidden = !insight;
  if (insight) {
    document.querySelector('#insight-copy').textContent = `${insight.service} p95 latency is up ${insight.changePercent}%: ${numberFormat.format(insight.baselineMs)} ms in the prior 7 days to ${numberFormat.format(insight.recentMs)} ms in the latest 7.`;
  }
}

async function refresh() {
  const query = new URLSearchParams();
  if (serviceFilter.value) query.set('service', serviceFilter.value);
  if (fromFilter.value) query.set('from', fromFilter.value);
  if (toFilter.value) query.set('to', toFilter.value);
  if (searchFilter.value.trim()) query.set('search', searchFilter.value.trim());
  errorMessage.hidden = true;
  if (activeRequest) activeRequest.abort();
  const request = new AbortController();
  activeRequest = request;
  chart.setAttribute('aria-busy', 'true');
  try {
    const apiBase = window.USAGE_API_BASE_URL || '';
    const response = await fetch(`${apiBase}/api/usage?${query}`, { signal: request.signal });
    if (!response.ok) throw new Error(`Usage API responded with ${response.status}`);
    displayData(await response.json());
  } catch (error) {
    if (error.name === 'AbortError') return;
    errorMessage.textContent = `Could not load the usage dashboard. ${error.message}`;
    errorMessage.hidden = false;
  } finally {
    if (activeRequest === request) chart.removeAttribute('aria-busy');
  }
}

serviceFilter.addEventListener('change', refresh);
fromFilter.addEventListener('change', refresh);
toFilter.addEventListener('change', refresh);
searchFilter.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(refresh, 180);
});
document.querySelector('#clear-filters').addEventListener('click', () => { serviceFilter.value = ''; fromFilter.value = ''; toFilter.value = ''; searchFilter.value = ''; refresh(); });
refresh();
