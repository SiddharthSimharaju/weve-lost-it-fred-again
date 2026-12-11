// Turns the text of a post into { type, qty, city, eventDate, price } or null.
// Pure functions, no I/O, so it is easy to test.

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
};
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const NUM = `\\d{1,2}|${Object.keys(NUMBER_WORDS).join('|')}`;

// Canonical city -> aliases. Delhi NCR is one bucket because that is how people post.
export const CITIES = {
  Mumbai: ['mumbai', 'bombay', 'navi mumbai'],
  'Delhi NCR': ['delhi', 'new delhi', 'ncr', 'gurgaon', 'gurugram', 'noida'],
  Bengaluru: ['bengaluru', 'bangalore', 'bengalore', 'blr'],
  Hyderabad: ['hyderabad', 'hyd'],
  Pune: ['pune'],
  Chennai: ['chennai'],
  Kolkata: ['kolkata', 'calcutta'],
  Goa: ['goa'],
  Ahmedabad: ['ahmedabad'],
  Jaipur: ['jaipur'],
  Chandigarh: ['chandigarh'],
};

const FRED_RE = /\bfred\s*again|\bfredagain|\bfred\s*a\.?g\b/i;
const TICKET_RE = /\b(tickets?|tix|tkts?|passes|pass|entry|entries|ga\b|vip)\b/i;

// Earliest match wins, so "anyone selling" reads as a buyer and "selling, not buying" as a seller.
const SELL_RE = new RegExp(
  [
    '\\bsell(?:ing)?\\b', '\\bfor\\s+sale\\b', '\\bwts\\b',
    '\\blooking\\s+for\\s+(?:buyers?|takers?)\\b', '\\b(?:need|want|wanna)\\s+to\\s+(?:sell|offload)\\b', '\\boffload(?:ing)?\\b',
    '\\bextra\\b', '\\bspare\\b', '\\bavailable\\b', '\\bresell\\b',
    "\\b(?:can'?t|cannot|unable\\s+to)\\s+(?:make\\s+it|go|attend)\\b",
    '\\bgot\\s+(?:\\d+|one|two|three|four)\\b', '\\bhave\\s+(?:\\d+|one|two|three|four)\\b',
  ].join('|'),
  'i',
);
const BUY_RE = new RegExp(
  [
    '\\bbuy(?:ing)?\\b', '\\bwtb\\b', '\\blf\\b', '\\blooking\\s+for\\b(?!\\s+(?:buyers?|takers?))',
    '\\bneed(?:ed|s)?\\b(?!\\s+to\\s+(?:sell|offload))', '\\bwant(?:ed|s)?\\b(?!\\s+to\\s+sell)',
    '\\bwanna\\s+(?!sell)', '\\bseeking\\b', '\\bsearching\\b',
    '\\b(?:anyone|anybody|someone|who(?:\\s+is)?)\\s+(?:selling|has|have|got|with)\\b',
    '\\bplease\\s+sell\\b', '\\bpls\\s+sell\\b',
  ].join('|'),
  'i',
);

function pad(n) {
  return String(n).padStart(2, '0');
}

function toIso(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1) return null; // e.g. 31 Feb
  return `${year}-${pad(month)}-${pad(day)}`;
}

// If the post says "Dec 13" and was posted in Dec, the year is that year;
// a month that already passed long ago means next year.
function inferYear(month, day, postedAt) {
  const ref = postedAt ? new Date(postedAt) : new Date();
  let year = ref.getUTCFullYear();
  const guess = Date.UTC(year, month - 1, day);
  if (guess < ref.getTime() - 45 * 86400000) year += 1;
  return year;
}

// "today / tonight / tomorrow" relative to when the post was written (India time).
function findRelativeDate(text, postedAt) {
  const m = text.match(/\b(today|tonight|tomorrow|tmrw|tmrw's|tomorrows?|tmr)\b/i);
  if (!m) return null;
  const ref = postedAt ? new Date(postedAt) : new Date();
  const ist = new Date(ref.getTime() + 5.5 * 3600000);
  const add = /^(?:tomorrow|tmr)/i.test(m[1]) ? 1 : 0;
  const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + add));
  return { iso: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, span: [m.index, m.index + m[0].length] };
}

function findDate(text, postedAt) {
  const dayFirst = new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*(?:-|–|&|and|/|,)\\s*\\d{1,2}(?:st|nd|rd|th)?)?\\s*(?:of\\s+)?(${MONTH_RE})\\b\\.?`,
    'i',
  );
  const monthFirst = new RegExp(`\\b(${MONTH_RE})\\.?\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i');
  const numeric = /\b(\d{1,2})[/.-](\d{1,2})(?![\d/.-]*\d{2,}\b)(?:[/.-]\d{2,4})?\b/;

  let m = text.match(dayFirst);
  if (m) {
    const month = MONTHS[m[2].toLowerCase()];
    const day = Number(m[1]);
    const iso = toIso(inferYear(month, day, postedAt), month, day);
    if (iso) return { iso, span: [m.index, m.index + m[0].length] };
  }
  m = text.match(monthFirst);
  if (m) {
    const month = MONTHS[m[1].toLowerCase()];
    const day = Number(m[2]);
    const iso = toIso(inferYear(month, day, postedAt), month, day);
    if (iso) return { iso, span: [m.index, m.index + m[0].length] };
  }
  m = text.match(numeric); // Indian convention: dd/mm
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const iso = toIso(inferYear(month, day, postedAt), month, day);
    if (iso) return { iso, span: [m.index, m.index + m[0].length] };
  }
  return findRelativeDate(text, postedAt);
}

function findQty(text) {
  const val = (s) => (/^\d/.test(s) ? Number(s) : NUMBER_WORDS[s.toLowerCase()]);
  const ok = (n) => (n >= 1 && n <= 10 ? n : null);
  let m;

  m = text.match(new RegExp(`\\b(${NUM})\\s*(?:x\\s*)?(?:[a-z]+\\s+){0,2}?(?:tickets?|tix|tkts?|passes|entries)\\b`, 'i'));
  if (m && ok(val(m[1]))) return val(m[1]);

  m = text.match(/\b(?:tickets?|tix|tkts?)\s*(?:x|:|-)?\s*(\d{1,2})\b/i);
  if (m && ok(Number(m[1]))) return Number(m[1]);

  m = text.match(/\b(\d{1,2})\s*x\b|\bx\s*(\d{1,2})\b/i);
  if (m && ok(Number(m[1] || m[2]))) return Number(m[1] || m[2]);

  if (/\b(?:pair|couple)\b/i.test(text)) return 2;
  if (/\b(?:an?|one)\s+(?:extra|spare)\s+(?:ga\+?\s+)?(?:ticket|pass|tix)\b/i.test(text)) return 1;
  if (/\b(?:a|1|one)\s+(?:single\s+)?(?:ticket|tix)\b|\bsingle\s+ticket\b/i.test(text)) return 1;

  m = text.match(new RegExp(`\\b(?:got|have|need|want|buy|sell|selling|buying|extra|spare)\\s+(${NUM})\\b`, 'i'));
  if (m && ok(val(m[1]))) return val(m[1]);
  return null;
}

function findCity(text) {
  let best = null;
  for (const [city, aliases] of Object.entries(CITIES)) {
    for (const alias of aliases) {
      const m = text.match(new RegExp(`\\b${alias.replace(/ /g, '\\s+')}\\b`, 'i'));
      if (m && (best === null || m.index < best.index)) best = { city, index: m.index };
    }
  }
  return best ? best.city : null;
}

function findPrice(text) {
  const patterns = [
    /(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d+)?)\s*(k)?\b/i, // ₹8,000  Rs 8k
    /\b([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:rs\b|inr\b|rupees|each\b|per\s+(?:ticket|head|pop)\b|\/-)/i, // 8000 each
    /\b(\d+(?:\.\d+)?)\s*(k)\b/i, // 6k
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (!m) continue;
    const n = Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1);
    if (Number.isFinite(n) && n >= 500) return Math.round(n);
  }
  return null;
}

function firstIndex(re, text) {
  const m = text.match(re);
  return m ? m.index : Infinity;
}

export function parsePost(rawText, postedAt) {
  if (!rawText) return null;
  const text = rawText.replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!FRED_RE.test(text) || !TICKET_RE.test(text)) return null;

  const sellAt = firstIndex(SELL_RE, text);
  const buyAt = firstIndex(BUY_RE, text);
  if (sellAt === Infinity && buyAt === Infinity) return null;
  const type = buyAt < sellAt ? 'buying' : 'selling';

  const date = findDate(text, postedAt);
  // Remove the date so "13 dec tickets" is not read as thirteen tickets.
  const withoutDate = date ? text.slice(0, date.span[0]) + ' ' + text.slice(date.span[1]) : text;

  return {
    type,
    qty: findQty(withoutDate),
    city: findCity(text),
    eventDate: date ? date.iso : null,
    price: findPrice(text),
  };
}

export function titleFor(l) {
  const verb = l.type === 'buying' ? 'Buying' : 'Selling';
  const what = l.qty === 1 ? '1 ticket' : l.qty ? `${l.qty} tickets` : 'tickets';
  return `${verb} ${what}`;
}
