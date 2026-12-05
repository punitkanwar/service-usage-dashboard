# Service usage dashboard

A compact, dependency free dashboard for the included `service-usage.json` dataset. The Node.js standard library serves the API and dashboard from the same process.

## Run it

Install [Node.js](https://nodejs.org/) 18 or later, then, from the checkout root, run:

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000). To run the focused data handling tests, use `npm test`.

The dashboard includes request volume, error rate, mean reported p95 latency, and cost. Filter by service, date range, or search for a service/region. The latency watch calls out a service when its latest seven available days average at least 25% above its preceding seven days; it stays hidden when either comparison period has fewer than five observations.

The JSON endpoint is available at `/api/usage` and accepts `service`, `from`, `to`, and `search` query parameters.

## Deploy separately

The repo includes a Render Blueprint for the API and a Vercel static build for the page:

1. In Render, create a new Blueprint from this repository. It deploys the API as `service-usage-api`; copy the actual service URL Render assigns.
2. In Vercel, import the same repository with the included `vercel.json` settings. Set the build environment variable `USAGE_API_URL` to the Render service URL (no trailing slash), then deploy.
3. In the Render service settings, set `FRONTEND_ORIGINS` to the exact Vercel site origin (for example, `https://your-project.vercel.app`) and redeploy/restart the API.

The Vercel build copies only the frontend files into `dist` and embeds the API URL. For local development, the default API URL stays same-origin; `npm start` continues to run the full app. No platform credentials or secrets are needed in the repository.

## Data choices

- `p95_ms: null` is excluded from the mean latency; the dashboard shows an em dash if there are no numeric latency observations.
- Service identifiers are trimmed and lowercased, so `Payments-API` is grouped with `payments-api`. Exact duplicate rows are counted only once.
- Negative costs are retained as supplied because they may represent credits or adjustments.
- Dates are sorted as calendar dates before charting, regardless of source row order.
- A missing service/date row stays missing. The request trend only uses observed dates, sums the actual rows for each date, and never inserts a zero-valued record for an absent observation.
- Invalid calendar dates or blank service names are ignored. Absent numeric request, error, or cost fields contribute zero to that particular total; no row is created for them.

## Next time

I would agree the exact meaning of the latency metric with stakeholders first: this first version reports the arithmetic mean of available daily service-level p95 values, which is easy to explain, but is not a request-weighted or overall p95 latency.
