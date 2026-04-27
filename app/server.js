/**
 * Frontend service for the multi-service Embr sample.
 *
 * Calls the sibling `embr-multiservice-api` service via its PUBLIC URL, because
 * Embr does not yet support internal/private service-to-service networking.
 * Authentication is a shared SERVICE_TOKEN — set the same value on both apps.
 */
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '64kb' }));
app.use('/static', express.static(path.join(__dirname, 'static')));

const API_URL = (process.env.API_URL || '').replace(/\/+$/, '');
const SERVICE_TOKEN = process.env.SERVICE_TOKEN || '';
const PORT = Number(process.env.PORT || 8000);

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    api_url_configured: Boolean(API_URL),
    service_token_configured: Boolean(SERVICE_TOKEN),
  });
});

app.get('/api/config', (_req, res) => {
  res.json({
    api_url: API_URL || null,
    has_token: Boolean(SERVICE_TOKEN),
  });
});

async function callApi(pathname, init = {}) {
  if (!API_URL) throw new Error('API_URL not configured');
  if (!SERVICE_TOKEN) throw new Error('SERVICE_TOKEN not configured');
  const r = await fetch(`${API_URL}${pathname}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      'x-service-token': SERVICE_TOKEN,
      ...(init.headers || {}),
    },
  });
  const text = await r.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  return { status: r.status, body };
}

app.post('/api/summarize', async (req, res) => {
  const { text } = req.body || {};
  if (!text) return res.status(400).json({ error: 'text required' });
  try {
    const t0 = Date.now();
    const { status, body } = await callApi('/api/summarize', {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    res.status(status).json({ ...body, frontend_round_trip_ms: Date.now() - t0 });
  } catch (err) {
    res.status(502).json({ error: 'upstream_call_failed', detail: String(err) });
  }
});

app.get('/api/stats', async (_req, res) => {
  try {
    const { status, body } = await callApi('/api/stats');
    res.status(status).json(body);
  } catch (err) {
    res.status(502).json({ error: 'upstream_call_failed', detail: String(err) });
  }
});

app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'static', 'index.html')));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`frontend listening on :${PORT}; API_URL=${API_URL || '(unset)'}`);
});
