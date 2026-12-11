// Logic shared by the local server (server.js) and the Vercel functions (api/*).
// No file or database access in here.

import crypto from 'node:crypto';
import { parsePost, CITIES } from '../parser.js';
import { sampleListings } from '../sample.js';

export { CITIES };

// India time. A concert is "done" once its day is over (or it is past 9pm IST on the day).
export const istNow = () => new Date(Date.now() + 5.5 * 3600000);
export const today = () => istNow().toISOString().slice(0, 10);
export function isDone(eventDate) {
  if (!eventDate) return false;
  const t = today();
  return eventDate < t || (eventDate === t && istNow().getUTCHours() >= 21);
}

const KEEP_DONE_DAYS = 7;

// What the page gets: recent rows with a `done` flag, or labelled samples when there is nothing yet.
export function visibleListings(all) {
  const withDone = (l) => ({ ...l, done: isDone(l.eventDate) });
  const cutoff = new Date(istNow().getTime() - KEEP_DONE_DAYS * 86400000).toISOString().slice(0, 10);
  const recent = all.filter((l) => !l.eventDate || l.eventDate >= cutoff);
  const sample = all.length === 0;
  const rows = (sample ? sampleListings() : recent).map(withDone);
  rows.sort((a, b) => (a.eventDate || '9999').localeCompare(b.eventDate || '9999') || b.postedAt.localeCompare(a.postedAt));
  return { listings: rows, sample };
}

export function makeListing({ text, url, author, postedAt, id, source }) {
  const parsed = parsePost(text, postedAt);
  if (!parsed) return null;
  const tweetId = id || (url && url.match(/status\/(\d+)/)?.[1]);
  return {
    id: tweetId || crypto.createHash('sha1').update(text.trim().toLowerCase()).digest('hex').slice(0, 16),
    ...parsed,
    text: text.trim(),
    url: url || (tweetId ? `https://x.com/i/status/${tweetId}` : null),
    author: author || null,
    postedAt: postedAt || new Date().toISOString(),
    source,
  };
}

// Newest numeric post id among stored listings (so we only ask X for newer ones).
export function newestId(listings) {
  const ids = listings.map((l) => l.id).filter((id) => /^\d{10,}$/.test(id));
  return ids.length ? ids.reduce((a, b) => (BigInt(a) > BigInt(b) ? a : b)) : null;
}

// Merge new rows into existing ones by id.
export function merge(existing, incoming) {
  const byId = new Map(existing.map((l) => [l.id, l]));
  for (const l of incoming) byId.set(l.id, { ...byId.get(l.id), ...l });
  return [...byId.values()];
}

// Re-run the parser over stored posts so parser improvements apply without re-calling X.
export function reparse(listings) {
  return listings.map((l) => {
    const p = parsePost(l.text, l.postedAt);
    return p ? { ...l, ...p } : l;
  });
}

// ---- X API (official, needs your own bearer token) -------------------------

const X_QUERY =
  '("fred again" OR fredagain OR "fred again..") ' +
  '(ticket OR tickets OR tix OR tkts OR pass OR passes) ' +
  '(selling OR sell OR buying OR buy OR wtb OR wts OR "looking for" OR need OR extra OR spare) ' +
  '-is:retweet';

// Reads at most maxPages x 100 posts, newer than sinceId when given. Returns { listings, newest }.
export async function fetchFromX({ token, sinceId, maxPages }) {
  const listings = [];
  let next;
  let newest = null;
  for (let page = 0; page < maxPages; page++) {
    const url = new URL('https://api.x.com/2/tweets/search/recent');
    url.searchParams.set('query', X_QUERY);
    url.searchParams.set('max_results', '100');
    url.searchParams.set('tweet.fields', 'created_at,author_id');
    url.searchParams.set('expansions', 'author_id');
    url.searchParams.set('user.fields', 'username');
    if (sinceId) url.searchParams.set('since_id', sinceId);
    if (next) url.searchParams.set('next_token', next);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`X API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const body = await res.json();
    if (page === 0) newest = body.meta?.newest_id || null;
    const users = Object.fromEntries((body.includes?.users || []).map((u) => [u.id, u.username]));
    for (const t of body.data || []) {
      const handle = users[t.author_id];
      const l = makeListing({
        text: t.text,
        id: t.id,
        url: handle ? `https://x.com/${handle}/status/${t.id}` : null,
        author: handle,
        postedAt: t.created_at,
        source: 'x',
      });
      if (l) listings.push(l);
    }
    next = body.meta?.next_token;
    if (!next) break;
  }
  return { listings, newest };
}

export const validVisitorId = (id) => /^[a-f0-9-]{16,40}$/i.test(id);

// Sent on every response. vercel.json repeats these for the live site (test/headers.test.js keeps them in sync).
export const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; " +
    "img-src 'self' data:; connect-src 'self'; frame-src https://open.spotify.com; media-src 'self'; " +
    "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
};

// Only ever link out to X.
export const safeXUrl = (u) => (typeof u === 'string' && /^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_/]+$/.test(u) ? u : null);
