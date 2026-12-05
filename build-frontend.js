const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const output = path.join(root, 'dist');
const apiUrl = (process.env.USAGE_API_URL || '').trim().replace(/\/+$/, '');

if (apiUrl) {
  let parsedUrl;
  try { parsedUrl = new URL(apiUrl); }
  catch { throw new Error('USAGE_API_URL must be an absolute HTTP(S) URL'); }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('USAGE_API_URL must use HTTP or HTTPS');
}

fs.mkdirSync(output, { recursive: true });
for (const filename of ['index.html', 'app.js', 'styles.css']) {
  fs.copyFileSync(path.join(root, filename), path.join(output, filename));
}
fs.writeFileSync(path.join(output, 'api-config.js'), `window.USAGE_API_BASE_URL = ${JSON.stringify(apiUrl)};\n`);
console.log(`Frontend built into dist${apiUrl ? ` with API ${apiUrl}` : ' with same-origin API'}`);
