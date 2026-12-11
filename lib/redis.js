// Minimal Upstash Redis client over REST (no SDK). Vercel's Upstash integration sets these env vars.

const URL_ = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const redisConfigured = () => Boolean(URL_() && TOKEN());

async function call(path, body) {
  const res = await fetch(URL_() + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  return res.json();
}

// redis('GET', 'key')  ->  value
export async function redis(...cmd) {
  const out = await call('', cmd);
  if (out.error) throw new Error(out.error);
  return out.result;
}

// pipeline([['INCR','a'],['EXPIRE','a',60]]) -> [results]
export async function pipeline(cmds) {
  const out = await call('/pipeline', cmds);
  return out.map((o) => {
    if (o.error) throw new Error(o.error);
    return o.result;
  });
}

export async function getJson(key, fallback) {
  const v = await redis('GET', key);
  return v ? JSON.parse(v) : fallback;
}
export const setJson = (key, value) => redis('SET', key, JSON.stringify(value));
