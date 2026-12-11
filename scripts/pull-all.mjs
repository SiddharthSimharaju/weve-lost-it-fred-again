// One-off full pull: reads everything X's recent search (last 7 days) returns for the query,
// up to MAX_PAGES x 100 posts, and merges it into data/listings.json. Usage: node scripts/pull-all.mjs
import fs from 'node:fs';
for (const line of fs.readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] ??= m[2];
}
const { fetchFromX, merge, newestId } = await import('../lib/core.js');
const DB = new URL('../data/listings.json', import.meta.url);
const MAX_PAGES = 10;

const store = JSON.parse(fs.readFileSync(DB, 'utf8'));
const before = store.listings.length;
const { listings, newest } = await fetchFromX({ token: process.env.X_BEARER_TOKEN, sinceId: null, maxPages: MAX_PAGES });
store.listings = merge(store.listings, listings);
store.sinceId = newest || newestId(store.listings);
store.lastFetched = new Date().toISOString();
store.lastError = null;
fs.writeFileSync(DB, JSON.stringify(store, null, 2));
console.log(`matched posts this pull: ${listings.length}`);
console.log(`stored listings: ${before} -> ${store.listings.length} (+${store.listings.length - before} new)`);
console.log(`newest post id: ${store.sinceId}`);
