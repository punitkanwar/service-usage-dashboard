# Service usage dashboard

A compact, dependency free dashboard for the included `service-usage.json` dataset. The Node.js standard library serves the API and dashboard from the same process.

## Run it

Install [Node.js](https://nodejs.org/) 18 or later, then, from the checkout root, run:

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000). To run the focused data handling tests, use `npm test`.

## Data choices

- `p95_ms: null` is excluded from the mean latency; the dashboard shows an em dash if there are no numeric latency observations.
- Dates are sorted as calendar dates before charting, regardless of source row order.
- A missing service/date row stays missing. The request trend only uses observed dates, sums the actual rows for each date, and never inserts a zero-valued record for an absent observation.
- Invalid date or service-key rows are ignored. Absent numeric request, error, or cost fields contribute zero to that particular total; no row is created for them.

## Next time

I would agree the exact meaning of the latency metric with stakeholders first: this first version reports the arithmetic mean of available daily service-level p95 values, which is easy to explain, but is not a request-weighted or overall p95 latency.
