// One-off: copy the local data/listings.json into Redis so the live site starts with today's list
// (and the first cron run only fetches newer posts). Usage: node scripts/seed.mjs  (reads .env.local)
import fs from 'node:fs';
for (const line of fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
  if (m) process.env[m[1]] ??= m[2];
}
const { setJson, getJson } = await import('../lib/redis.js');
const { newestId } = await import('../lib/core.js');
const local = JSON.parse(fs.readFileSync(new URL('../data/listings.json', import.meta.url), 'utf8'));
const live = await getJson('lost:listings', []);
if (live.length) {
  console.log(`Redis already has ${live.length} listings; not overwriting.`);
  process.exit(0);
}
await setJson('lost:listings', local.listings);
await setJson('lost:meta', { sinceId: local.sinceId || newestId(local.listings), lastFetched: local.lastFetched, lastError: null });
console.log(`Seeded ${local.listings.length} listings.`);
