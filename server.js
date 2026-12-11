// Zero-dependency server: static files + a tiny JSON API.
//   GET  /api/listings   -> { listings, meta }
// If X_BEARER_TOKEN is set it also polls X's official recent-search API.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CITIES, SECURITY_HEADERS, visibleListings, validVisitorId, fetchFromX, merge, newestId, reparse } from './lib/core.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(root, 'public');
const DB = path.join(root, 'data', 'listings.json');
const VISITS = path.join(root, 'data', 'visits.json');

// Tiny .env reader so there is no dotenv dependency.
try {
  for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
} catch {}

const PORT = Number(process.env.PORT) || 4747;
const TOKEN = process.env.X_BEARER_TOKEN || '';
const REFRESH_MS = (Number(process.env.REFRESH_MINUTES) || 1440) * 60000;

let store = { listings: [], lastFetched: null, lastError: null, sinceId: null };
try {
  store = { ...store, ...JSON.parse(fs.readFileSync(DB, 'utf8')) };
} catch {}

// Newest X post id we have seen, so each refresh only asks X for newer posts (cheaper).
if (!store.sinceId) store.sinceId = newestId(store.listings);
store.listings = reparse(store.listings);

function save() {
  fs.mkdirSync(path.dirname(DB), { recursive: true });
  fs.writeFileSync(DB, JSON.stringify(store, null, 2));
}

async function refreshFromX() {
  if (!TOKEN) return;
  try {
    const { listings, newest } = await fetchFromX({ token: TOKEN, sinceId: store.sinceId, maxPages: store.sinceId ? 2 : 3 });
    store.listings = merge(store.listings, listings);
    if (newest) store.sinceId = newest;
    store.lastFetched = new Date().toISOString();
    store.lastError = null;
    save();
    console.log(`[x] refreshed, ${listings.length} matching posts`);
  } catch (err) {
    store.lastError = String(err.message || err);
    console.error('[x]', store.lastError);
  }
}

// ---- HTTP ------------------------------------------------------------------

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
  res.end(JSON.stringify(body));
}

// ---- "Nth person lost it": one number per browser, handed out in order -----

let visits = { count: 99, ids: {} }; // the next visitor is the 100th person to lose it // ids: random browser id -> its number
try {
  visits = { ...visits, ...JSON.parse(fs.readFileSync(VISITS, 'utf8')) };
} catch {}
const recentNew = new Map(); // ip -> timestamps of new numbers handed out, to stop count-stuffing (30 new numbers per IP per hour)

function visit(id, ip) {
  if (!validVisitorId(id)) return null;
  if (visits.ids[id]) return visits.ids[id];
  const now = Date.now();
  const hits = (recentNew.get(ip) || []).filter((t) => now - t < 3600000);
  if (hits.length >= 30) return null;
  recentNew.set(ip, [...hits, now]);
  visits.count += 1;
  visits.ids[id] = visits.count;
  fs.mkdirSync(path.dirname(VISITS), { recursive: true });
  fs.writeFileSync(VISITS, JSON.stringify(visits));
  return visits.count;
}

function readBody(req, limit = 2000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/api/listings') {
      const { listings, sample } = visibleListings(store.listings);
      return json(res, 200, {
        listings,
        meta: {
          sample,
          cities: Object.keys(CITIES),
          liveFeed: Boolean(TOKEN),
          lastFetched: store.lastFetched,
        },
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/visit') {
      let id = '';
      try {
        id = String(JSON.parse(await readBody(req)).id || '');
      } catch {}
      const n = visit(id, req.socket.remoteAddress || '');
      return n ? json(res, 200, { n }) : json(res, 400, { error: 'Not counted.' });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed' });

    let file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
    if (!file.startsWith(PUBLIC + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    fs.readFile(file, (err, buf) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', ...SECURITY_HEADERS });
      res.end(buf);
    });
  } catch (err) {
    console.error(err);
    json(res, 500, { error: 'Something went wrong.' });
  }
});

server.listen(PORT, () => {
  console.log(`Fred again.. tickets → http://localhost:${PORT}`);
  console.log(TOKEN ? `Polling X every ${REFRESH_MS / 3600000} h` : 'No X_BEARER_TOKEN set: showing sample rows (see .env.example)');
});

if (TOKEN) {
  // Restarting the server should not spend credits: wait out whatever is left of the interval.
  const age = store.lastFetched ? Date.now() - new Date(store.lastFetched).getTime() : Infinity;
  setTimeout(() => {
    refreshFromX();
    setInterval(refreshFromX, REFRESH_MS);
  }, Math.max(0, REFRESH_MS - age));
}
