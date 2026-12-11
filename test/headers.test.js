import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SECURITY_HEADERS, safeXUrl } from '../lib/core.js';

const vj = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const live = Object.fromEntries(vj.headers[0].headers.map((h) => [h.key, h.value]));
assert.deepEqual(live, SECURITY_HEADERS, 'vercel.json headers drifted from lib/core.js');

assert.equal(safeXUrl('https://x.com/someone/status/123'), 'https://x.com/someone/status/123');
for (const bad of ['javascript:alert(1)', 'http://x.com/a', 'https://x.com.evil.com/a', 'https://evil.com/x.com/', 'https://x.com/a?b=<script>', null])
  assert.equal(safeXUrl(bad), null, `should reject ${bad}`);
console.log('ok: headers in sync, url allow-list');
