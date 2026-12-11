import crypto from 'node:crypto';
import { fetchFromX, merge, newestId, reparse } from '../lib/core.js';
import { getJson, setJson, redisConfigured } from '../lib/redis.js';

export const config = { maxDuration: 30 };

// Called once a day by Vercel Cron (see vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(String(req.headers.authorization || ''));
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== want.length || !crypto.timingSafeEqual(given, want)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = process.env.X_BEARER_TOKEN;
  if (!token || !redisConfigured()) return res.status(503).json({ error: 'Not configured' });

  const meta = await getJson('lost:meta', {});
  try {
    const stored = await getJson('lost:listings', []);
    const sinceId = meta.sinceId || newestId(stored);
    const { listings, newest } = await fetchFromX({ token, sinceId, maxPages: sinceId ? 2 : 3 });
    const all = reparse(merge(stored, listings));
    await setJson('lost:listings', all);
    await setJson('lost:meta', { ...meta, sinceId: newest || sinceId, lastFetched: new Date().toISOString(), lastError: null });
    return res.status(200).json({ added: listings.length, total: all.length });
  } catch (err) {
    await setJson('lost:meta', { ...meta, lastError: String(err.message || err) });
    console.error(err);
    return res.status(502).json({ error: 'Refresh failed' });
  }
}
