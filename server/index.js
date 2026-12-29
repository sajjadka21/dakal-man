import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  confirmCommunityTower,
  getStatsAndSyncStatus,
  listTowers,
  submitCommunityTower,
} from './db.js';
import { runAllSyncs, startDailyCron } from './sync.js';
import { validateTowerPayload } from './validation.js';

const PORT = Number.parseInt(process.env.PORT || '8080', 10) || 8080;
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const MAX_BODY_BYTES = 64 * 1024;

// Simple in-memory sliding rate limiter per IP
const rateBuckets = new Map();
function checkRateLimit(ip, maxRequests = 25, windowMs = 60_000) {
  const now = Date.now();
  const bucket = (rateBuckets.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (bucket.length >= maxRequests) {
    rateBuckets.set(ip, bucket);
    return false;
  }
  bucket.push(now);
  rateBuckets.set(ip, bucket);
  return true;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': process.env.CORS_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,X-Reporter-Id,X-Admin-Key',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function resolveReporterId(req, bodyReporter) {
  const headerId = typeof req.headers['x-reporter-id'] === 'string' ? req.headers['x-reporter-id'].trim() : '';
  const raw = (headerId || (typeof bodyReporter === 'string' ? bodyReporter.trim() : '')).slice(0, 100);
  const ip = getClientIp(req);
  const ua = String(req.headers['user-agent'] || '').slice(0, 120);
  const seed = raw.length >= 12 ? `tok:${raw}` : `ipua:${ip}:${ua}`;
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, 32);
}

function serveStatic(res, urlPath) {
  const safePath = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.(\/|\\|$))+/, '');
  let target = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!target.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    target = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(target)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend build (dist/) not found. Run npm run build first.');
    return;
  }

  const ext = path.extname(target).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl =
    target.endsWith('index.html') || target.endsWith('sw.js')
      ? 'no-cache'
      : 'public, max-age=604800, immutable';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  });
  fs.createReadStream(target).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const method = req.method || 'GET';
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = url.pathname;

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': process.env.CORS_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,X-Reporter-Id,X-Admin-Key',
    });
    res.end();
    return;
  }

  try {
    if (pathname === '/api/health' && method === 'GET') {
      sendJson(res, 200, { ok: true, time: new Date().toISOString() });
      return;
    }

    if (pathname === '/api/sync/status' && method === 'GET') {
      sendJson(res, 200, getStatsAndSyncStatus());
      return;
    }

    if (pathname === '/api/sync/run' && method === 'POST') {
      const adminKey = process.env.SYNC_ADMIN_KEY;
      if (adminKey && req.headers['x-admin-key'] !== adminKey) {
        sendJson(res, 401, { error: 'کلید دسترسی معتبر نیست.' });
        return;
      }
      const outcome = await runAllSyncs();
      sendJson(res, outcome.busy ? 409 : 200, outcome);
      return;
    }

    if (pathname === '/api/towers' && method === 'GET') {
      const reporterId = resolveReporterId(req);
      const parseNum = (k) => {
        const v = url.searchParams.get(k);
        if (v === null || v === '') return NaN;
        return Number(v);
      };
      const towers = listTowers({
        south: parseNum('south'),
        west: parseNum('west'),
        north: parseNum('north'),
        east: parseNum('east'),
        includePending: url.searchParams.get('includePending') !== '0',
        source: url.searchParams.get('source') || undefined,
        reporterId,
        limit: parseNum('limit') || 1500,
      });
      sendJson(res, 200, { towers, ...getStatsAndSyncStatus() });
      return;
    }

    if (pathname === '/api/towers/submit' && method === 'POST') {
      const ip = getClientIp(req);
      if (!checkRateLimit(ip, 15, 60_000)) {
        sendJson(res, 429, { error: 'تعداد درخواست‌های شما زیاد است؛ کمی صبر کنید.' });
        return;
      }

      const body = await readJsonBody(req);
      const validated = validateTowerPayload(body);
      if (validated.error) {
        sendJson(res, 400, { error: validated.error });
        return;
      }

      const reporterId = resolveReporterId(req, body.reporterId);
      const result = submitCommunityTower(validated.data, reporterId);
      sendJson(res, result.matched ? 200 : 201, result);
      return;
    }

    const confirmMatch = pathname.match(/^\/api\/towers\/(.+)\/confirm$/);
    if (confirmMatch && method === 'POST') {
      const ip = getClientIp(req);
      if (!checkRateLimit(ip, 25, 60_000)) {
        sendJson(res, 429, { error: 'تعداد درخواست‌های شما زیاد است؛ کمی صبر کنید.' });
        return;
      }

      const towerId = decodeURIComponent(confirmMatch[1]);
      const body = await readJsonBody(req).catch(() => ({}));
      const reporterId = resolveReporterId(req, body.reporterId);
      const result = confirmCommunityTower(towerId, reporterId);

      if (result.notFound) {
        sendJson(res, 404, { error: 'دکل موردنظر پیدا نشد.' });
        return;
      }
      if (result.invalidSource) {
        sendJson(res, 400, { error: 'فقط دکل‌های ثبت‌شده توسط کاربران نیاز به تایید دارند.' });
        return;
      }

      sendJson(res, 200, result);
      return;
    }

    if (pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'مسیر API پیدا نشد.' });
      return;
    }

    serveStatic(res, pathname);
  } catch (err) {
    if (err?.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: 'حجم داده‌ی ارسالی بیش از حد مجاز است.' });
      return;
    }
    if (err?.message === 'INVALID_JSON') {
      sendJson(res, 400, { error: 'قالب JSON نامعتبر است.' });
      return;
    }
    console.error('[server] Error:', err);
    sendJson(res, 500, { error: 'خطای داخلی سرور رخ داد.' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Dakal-e Man server listening on http://0.0.0.0:${PORT}`);
  startDailyCron();
});
