import { visibleListings, CITIES } from '../lib/core.js';
import { getJson, redisConfigured } from '../lib/redis.js';

export default async function handler(req, res) {
  try {
    const all = redisConfigured() ? await getJson('lost:listings', []) : [];
    const meta = redisConfigured() ? await getJson('lost:meta', {}) : {};
    const { listings, sample } = visibleListings(all);
    // The list changes once a day, so the edge can serve it for a few minutes at a time.
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    res.status(200).json({
      listings,
      meta: {
        sample,
        cities: Object.keys(CITIES),
        liveFeed: Boolean(process.env.X_BEARER_TOKEN),
        lastFetched: meta.lastFetched || null,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong.' });
  }
}
