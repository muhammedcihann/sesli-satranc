import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { prepareGameAnalysis } from './analysis/prepare.mjs';
import { generateMoveCommentary } from './providers/gemini.mjs';

function loadLocalEnv() {
  try {
    const contents = readFileSync(resolve(process.cwd(), '.env'), 'utf8');
    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match || process.env[match[1]] !== undefined) continue;
      const value = match[2].replace(/^(['"])(.*)\1$/, '$2');
      process.env[match[1]] = value;
    }
  } catch {
    // Local development can start without a provider key; the API reports that clearly.
  }
}

loadLocalEnv();

const PORT = Number(process.env.PORT || process.env.API_PORT || 5175);
const HOST = process.env.HOST || '0.0.0.0';
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const MAX_BODY_BYTES = 256 * 1024;
const RATE_LIMIT = 6;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const allowedOrigins = new Set((process.env.APP_ORIGINS || 'http://127.0.0.1:5174,http://localhost:5174').split(',').map((origin) => origin.trim()));
const requestTimes = new Map();
const distRoot = resolve(process.cwd(), 'dist');
const contentTypes = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.svg', 'image/svg+xml'], ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.woff2', 'font/woff2'], ['.json', 'application/json; charset=utf-8'],
  ['.wasm', 'application/wasm'], ['.gz', 'application/gzip'],
]);

function json(response, status, value, origin) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...(origin ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}),
  });
  response.end(JSON.stringify(value));
}

function readBody(request) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let bytes = 0;
    request.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        rejectBody(Object.assign(new Error('İstek gövdesi çok büyük.'), { status: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      try { resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { rejectBody(Object.assign(new Error('JSON isteği okunamadı.'), { status: 400 })); }
    });
    request.on('error', rejectBody);
  });
}

function consumeRateLimit(key) {
  const now = Date.now();
  const recent = (requestTimes.get(key) || []).filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) return false;
  recent.push(now);
  requestTimes.set(key, recent);
  return true;
}

async function serveFrontend(pathname, response) {
  try {
    const decoded = decodeURIComponent(pathname);
    const candidate = resolve(distRoot, `.${decoded}`);
    if (!candidate.startsWith(`${distRoot}/`) && candidate !== distRoot) return false;
    let file = candidate;
    try {
      const info = await stat(file);
      if (info.isDirectory()) file = resolve(file, 'index.html');
    } catch { file = resolve(distRoot, 'index.html'); }
    const body = await readFile(file);
    const extension = file.slice(file.lastIndexOf('.'));
    response.writeHead(200, { 'content-type': contentTypes.get(extension) || 'application/octet-stream', 'cache-control': extension === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable' });
    response.end(body);
    return true;
  } catch { return false; }
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    json(response, 403, { error: 'Bu kaynaktan API erişimine izin verilmiyor.' });
    return;
  }
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      ...(origin ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}),
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '600',
    });
    response.end();
    return;
  }
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (request.method === 'GET' && url.pathname === '/api/health') {
    json(response, 200, { ok: true, configured: Boolean(process.env.GEMINI_API_KEY), model: MODEL }, origin);
    return;
  }
  if (request.method === 'GET' && !url.pathname.startsWith('/api/')) {
    if (await serveFrontend(url.pathname, response)) return;
  }
  if (request.method !== 'POST' || url.pathname !== '/api/game-analysis') {
    json(response, 404, { error: 'API yolu bulunamadı.' }, origin);
    return;
  }
  const address = request.socket.remoteAddress || 'unknown';
  if (!consumeRateLimit(address)) {
    json(response, 429, { error: 'Çok sık analiz istendi. Birkaç dakika sonra yeniden deneyin.' }, origin);
    return;
  }
  if (!String(request.headers['content-type'] || '').includes('application/json')) {
    json(response, 415, { error: 'İstek application/json olmalı.' }, origin);
    return;
  }
  try {
    const payload = await readBody(request);
    const validated = prepareGameAnalysis(payload);
    const steps = await generateMoveCommentary(validated.steps, validated.finalFen, { apiKey: process.env.GEMINI_API_KEY, model: MODEL });
    json(response, 200, { steps, finalFen: validated.finalFen, model: MODEL }, origin);
  } catch (error) {
    json(response, Number(error?.status) || 400, { error: error instanceof Error ? error.message : 'Analiz başarısız oldu.' }, origin);
  }
});

server.listen(PORT, HOST, () => console.log(`Sesli Satranç server listening on ${HOST}:${PORT}`));
