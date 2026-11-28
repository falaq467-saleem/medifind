// MediFind local server: serves the static site and (optionally) reads prescription
// images with Claude.
// Usage: node server.js [port]
// To turn AI reading on, put ANTHROPIC_API_KEY=... in a .env file next to this file
// (or set it as an environment variable). Without a key the site uses in-browser OCR.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.argv[2] || process.env.PORT || 8080);
const MODEL = 'claude-opus-5-5';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.csv': 'text/csv', '.md': 'text/plain; charset=utf-8',
};
const BLOCKED = /^[\\/](node_modules|\.env|\.git)([\\/]|$)|^[\\/](server\.js|package(-lock)?\.json)$/i;

// ---- minimal .env loader (keeps the key out of the code and out of git) ----
try {
  fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch (e) { /* no .env file */ }

let clientPromise = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!clientPromise) clientPromise = import('@anthropic-ai/sdk').then((m) => ({ Anthropic: m.default, client: new m.default() }));
  return clientPromise;
}

const SYSTEM = `You read photos of medical prescriptions for a pharmacy search app in Pakistan.
Your only job is to transcribe which medicines are prescribed, so the patient can search for them in nearby pharmacies.

- List every prescribed medicine, in the order written. Prescriptions are often handwritten and messy; read carefully and include all of them.
- Give the medicine name exactly as the doctor wrote it (usually a brand name, e.g. Augmentin, Panadol, Risek, Glucophage). If handwriting is unclear, give your best reading and set "legible" to false.
- strength: as written (e.g. "625mg", "100mg/5ml"); empty string if not written.
- form: expand abbreviations (Tab -> Tablet, Cap -> Capsule, Syp/Syr -> Syrup, Inj -> Injection, Susp -> Suspension, Oint -> Ointment); empty string if not written.
- directions: the dosing text as written (e.g. "1+0+1 x 5 days"); empty string if none.
- Do not include the doctor, patient, clinic, diagnosis, lab tests or general advice.
- Never add, substitute, correct or recommend medicines or doses. Transcribe only.
- If the image is not a prescription, set is_prescription to false and return an empty list.`;

const SCHEMA = {
  type: 'object',
  properties: {
    is_prescription: { type: 'boolean' },
    medicines: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          strength: { type: 'string' },
          form: { type: 'string' },
          directions: { type: 'string' },
          legible: { type: 'boolean' },
        },
        required: ['name', 'strength', 'form', 'directions', 'legible'],
        additionalProperties: false,
      },
    },
  },
  required: ['is_prescription', 'medicines'],
  additionalProperties: false,
};

const LICENSE_SYSTEM = `You check documents uploaded by pharmacies registering on a pharmacy marketplace in Pakistan.
Read the uploaded image and report what it says. Do not guess values that are not visible.

- is_drug_sale_license: true only if this is a drug sale licence / pharmacy licence issued by a Pakistani drug control authority
  (e.g. Pharmacy Services & Drug Control ICT, Punjab Health Department / District Licensing Authority, Sindh, KP or Balochistan drug control).
- license_number, pharmacy_name, proprietor_or_pharmacist, address, issuing_authority: exactly as printed; empty string if not visible.
- valid_until: expiry date as YYYY-MM-DD; empty string if not visible.
- concerns: list anything suspicious (edited text, mismatched fonts, missing stamp/signature, screenshot of a screen, blurry key fields). Empty list if none.`;

const LICENSE_SCHEMA = {
  type: 'object',
  properties: {
    is_drug_sale_license: { type: 'boolean' },
    license_number: { type: 'string' },
    pharmacy_name: { type: 'string' },
    proprietor_or_pharmacist: { type: 'string' },
    address: { type: 'string' },
    issuing_authority: { type: 'string' },
    valid_until: { type: 'string' },
    concerns: { type: 'array', items: { type: 'string' } },
  },
  required: ['is_drug_sale_license', 'license_number', 'pharmacy_name', 'proprietor_or_pharmacist', 'address', 'issuing_authority', 'valid_until', 'concerns'],
  additionalProperties: false,
};

const readPrescription = (dataUrl) => readImage(dataUrl, SYSTEM, SCHEMA, 'List the medicines prescribed in this image.');
const readLicense = (dataUrl) => readImage(dataUrl, LICENSE_SYSTEM, LICENSE_SCHEMA, 'Read this drug sale licence.');

async function readImage(dataUrl, system, schema, instruction) {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
  if (!m) throw Object.assign(new Error('Send the image as a JPEG/PNG data URL.'), { status: 400 });
  const { Anthropic, client } = await getClient();
  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default', // if a request is declined, the API retries it on a fallback model
      system,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
          { type: 'text', text: instruction },
        ],
      }],
    });
    if (response.stop_reason === 'refusal') throw Object.assign(new Error('The AI declined to read this image.'), { status: 422 });
    if (response.stop_reason === 'max_tokens') throw Object.assign(new Error('The AI response was cut off.'), { status: 502 });
    const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return JSON.parse(text);
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw Object.assign(new Error('The Anthropic API key is invalid.'), { status: 500 });
    if (e instanceof Anthropic.RateLimitError) throw Object.assign(new Error('AI is busy (rate limit). Try again in a moment.'), { status: 429 });
    if (e instanceof Anthropic.APIConnectionError) throw Object.assign(new Error('Could not reach the AI service.'), { status: 502 });
    if (e instanceof Anthropic.APIError) throw Object.assign(new Error('AI service error: ' + e.message), { status: 502 });
    throw e;
  }
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);

  if (urlPath === '/api/status') return sendJson(res, 200, { ai: !!process.env.ANTHROPIC_API_KEY, model: MODEL });
  const readers = { '/api/read-prescription': readPrescription, '/api/read-license': readLicense };
  if (readers[urlPath] && req.method === 'POST') {
    if (!getClient()) return sendJson(res, 503, { error: 'AI reading is not configured on this server.' });
    let body = '', tooBig = false;
    req.on('data', (c) => { body += c; if (body.length > 12e6) { tooBig = true; req.destroy(); } });
    req.on('end', async () => {
      if (tooBig) return sendJson(res, 413, { error: 'Image too large.' });
      try {
        const { image } = JSON.parse(body || '{}');
        sendJson(res, 200, await readers[urlPath](image));
      } catch (e) {
        console.error(urlPath, e.message);
        sendJson(res, e.status || 500, { error: e.message || 'Failed to read the image.' });
      }
    });
    return;
  }

  let p = urlPath.endsWith('/') ? urlPath + 'index.html' : urlPath;
  if (BLOCKED.test(p)) { res.writeHead(404); return res.end('Not found'); }
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(PORT, () => {
  console.log(`MediFind running:
  Customer site  : http://localhost:${PORT}/
  Pharmacy portal: http://localhost:${PORT}/pharmacy.html
  AI prescription reading: ${process.env.ANTHROPIC_API_KEY ? 'ON (' + MODEL + ')' : 'OFF – add ANTHROPIC_API_KEY to a .env file to enable'}
Press Ctrl+C to stop.`);
});
