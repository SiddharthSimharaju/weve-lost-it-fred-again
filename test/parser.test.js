import assert from 'node:assert/strict';
import { parsePost } from '../parser.js';

const posted = '2026-12-01T10:00:00Z';
const cases = [
  ['Selling 2 Fred again tickets for Mumbai, Dec 13. DM', { type: 'selling', qty: 2, city: 'Mumbai', eventDate: '2026-12-13' }],
  ['WTB 2 tix Fred again.. Bangalore 14th Dec, will pay ₹8,000 each', { type: 'buying', qty: 2, city: 'Bengaluru', eventDate: '2026-12-14', price: 8000 }],
  ['anyone selling fred again tickets in delhi? need two for 15/12', { type: 'buying', qty: 2, city: 'Delhi NCR', eventDate: '2026-12-15' }],
  ["Can't make it :( have 3 extra Fred again.. tickets Hyderabad 20 Dec 6k each", { type: 'selling', qty: 3, city: 'Hyderabad', eventDate: '2026-12-20', price: 6000 }],
  ['Looking for 1 ticket to Fred again Pune on 18 December', { type: 'buying', qty: 1, city: 'Pune', eventDate: '2026-12-18' }],
  ['Need to sell a pair of fred again tickets, Gurgaon, Dec 13-14', { type: 'selling', qty: 2, city: 'Delhi NCR', eventDate: '2026-12-13' }],
  ['selling fred again GA tickets x4 Chennai', { type: 'selling', qty: 4, city: 'Chennai', eventDate: null }],
  ['Looking for buyers for my 2 Fred again tickets Kolkata 21 Dec', { type: 'selling', qty: 2, city: 'Kolkata', eventDate: '2026-12-21' }],
  ['Fred again.. tickets for 13 dec Mumbai, selling 2', { type: 'selling', qty: 2, eventDate: '2026-12-13' }],
  ['Selling 3 Fred again GA tickets for tomorrows concert in Bangalore', { type: 'selling', qty: 3, city: 'Bengaluru', eventDate: '2026-12-02' }],
  ['got an extra pass for fred again tonight, Mumbai', { type: 'selling', qty: 1, eventDate: '2026-12-01' }],
  ['wtb fred again tickets', { type: 'buying', qty: null, city: null, eventDate: null }],
];
for (const [text, want] of cases) {
  const got = parsePost(text, posted);
  assert.ok(got, `no parse: ${text}`);
  for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${text}\n  ${k}: got ${got[k]}, want ${v}`);
}
for (const text of ['Fred again was amazing last night', 'selling my old laptop', 'Coldplay tickets selling 2 Mumbai Dec 13', '']) {
  assert.equal(parsePost(text, posted), null, `should ignore: ${text}`);
}
console.log(`ok: ${cases.length} parses, 4 rejects`);
