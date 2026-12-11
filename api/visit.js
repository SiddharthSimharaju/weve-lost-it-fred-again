import { redis, pipeline, redisConfigured } from '../lib/redis.js';
import { validVisitorId } from '../lib/core.js';

// Hands each browser a number, in order. Only a random id and its number are stored.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!redisConfigured()) return res.status(503).json({ error: 'Not counted.' });
  try {
    const id = String((typeof req.body === 'string' ? JSON.parse(req.body) : req.body)?.id || '');
    if (!validVisitorId(id)) return res.status(400).json({ error: 'Not counted.' });

    const known = await redis('HGET', 'lost:ids', id);
    if (known) return res.status(200).json({ n: Number(known) });

    // At most 30 new numbers per IP per hour, so nobody can pump the count.
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim().slice(0, 64) || 'unknown';
    const [hits] = await pipeline([['INCR', `lost:rl:${ip}`], ['EXPIRE', `lost:rl:${ip}`, 3600]]);
    if (hits > 30) return res.status(429).json({ error: 'Not counted.' });

    const n = await redis('INCR', 'lost:count');
    await redis('HSETNX', 'lost:ids', id, n);
    const mine = Number(await redis('HGET', 'lost:ids', id)); // in case two tabs raced
    return res.status(200).json({ n: mine });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Not counted.' });
  }
}
