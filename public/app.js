const $ = (s, el = document) => el.querySelector(s);
const state = { type: 'all', city: 'all', date: 'all' };
let data = { listings: [], meta: {} };

// Filters live in the URL so a filtered view can be shared.
const params = new URLSearchParams(location.search);
for (const k of Object.keys(state)) if (params.get(k)) state[k] = params.get(k);
if (state.date === 'done') state.date = 'all';

const fmtDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
};
const title = (l) => `${l.type === 'buying' ? 'Buying' : 'Selling'} ${l.qty === 1 ? '1 ticket' : l.qty ? l.qty + ' tickets' : 'tickets'}`;
const price = (n) => '₹' + (n >= 1000 && n % 1000 === 0 ? n / 1000 + 'k' : n.toLocaleString('en-IN'));

function el(tag, attrs = {}, text) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
}

// 'early' is the one pill that holds every past day.
const dateMatch = (l, value) => value === 'all' || (value === 'early' ? l.done : l.eventDate === value);

function matches(l, skip) {
  return (skip === 'type' || state.type === 'all' || l.type === state.type)
    && (skip === 'city' || state.city === 'all' || l.city === state.city)
    && (skip === 'date' || dateMatch(l, state.date));
}

// One pill: its count is "how many rows you would see if you picked it".
function renderPills(key, options) {
  const wrap = $(`[data-filter="${key}"] .pills`);
  wrap.replaceChildren();
  for (const [value, label, cls] of options) {
    const test = (l) => (key === 'date' ? dateMatch(l, value) : value === 'all' || l[key] === value);
    const count = data.listings.filter((l) => matches(l, key) && test(l)).length;
    const b = el('button', { class: 'pill' + (cls ? ' ' + cls : ''), type: 'button', 'aria-pressed': String(state[key] === value) }, label);
    if (value !== 'all') b.append(el('small', {}, String(count)));
    b.addEventListener('click', () => {
      state[key] = value;
      sync();
    });
    wrap.append(b);
  }
}

function row(l) {
  const li = el('li');
  const line = el('div', { class: 'line' + (/^https:\/\/(x|twitter)\.com\//.test(l.url || '') ? '' : ' static') });
  const href = /^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_/]+$/.test(l.url || '') ? l.url : null;
  const inner = href ? el('a', { href, target: '_blank', rel: 'noopener noreferrer' }) : el('span');
  inner.title = l.text;
  inner.append(el('span', { class: 'name' }, title(l)));
  const note = [l.city, l.price ? price(l.price) + ' each' : null].filter(Boolean).join(' · ');
  if (note) inner.append(el('span', { class: 'note' }, ', ' + note));
  const when = l.eventDate ? fmtDate(l.eventDate) : 'Date unknown';
  line.append(inner, el('span', { class: 'when' }, when));
  li.append(line);
  return li;
}

function section(heading, rows, cls) {
  const sec = el('section', cls ? { class: cls } : {});
  sec.append(el('h2', {}, `${heading} · ${rows.length}`));
  const ul = el('ul');
  rows.forEach((l) => ul.append(row(l)));
  sec.append(ul);
  return sec;
}

function render() {
  const upcoming = data.listings.filter((l) => !l.done);
  renderPills('type', [['all', 'All'], ['selling', 'Selling'], ['buying', 'Buying']]);
  const cities = data.meta.cities.filter((c) => data.listings.some((l) => l.city === c));
  renderPills('city', [['all', 'All cities'], ...cities.map((c) => [c, c])]);
  const uniq = (rows) => [...new Set(rows.map((l) => l.eventDate).filter(Boolean))];
  const dates = uniq(upcoming).sort();
  const pastDates = uniq(data.listings.filter((l) => l.done)).sort();
  if (pastDates.includes(state.date)) state.date = 'early'; // an old link to a single past day
  renderPills('date', [['all', 'Any date'], ...dates.map((d) => [d, fmtDate(d)]), ...(pastDates.length ? [['early', 'Early bird', 'past']] : [])]);
  renderDateNote();

  const list = $('#list');
  list.replaceChildren();
  const shown = data.listings.filter((l) => matches(l));
  if (!shown.length) {
    list.append(el('p', { class: 'empty' }, data.listings.length ? 'Nothing matches those filters.' : 'No posts yet.'));
    return;
  }
  if (state.date === 'early') {
    // One section per day, oldest first, each with its own count.
    for (const d of pastDates) {
      const rows = shown.filter((l) => l.eventDate === d);
      if (rows.length) list.append(section(fmtDate(d), rows, 'done'));
    }
    return;
  }
  for (const [type, heading] of [['selling', 'Selling'], ['buying', 'Buying']]) {
    const group = shown.filter((l) => !l.done && l.type === type);
    if (group.length) list.append(section(heading, group));
  }
  // Old tickets stay, but buried at the very bottom, newest first.
  const done = shown.filter((l) => l.done).sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  if (done.length) list.append(section('Earlier', done, 'done'));
}

// The early bird tab gets a little heckle above its tickets.
function renderDateNote() {
  const box = $('#dateNote');
  if (state.date !== 'early') {
    box.hidden = true;
    return;
  }
  box.replaceChildren(el('strong', {}, 'Pretty early, huh? These shows are already behind us.'), el('span', {}, "Here's what people were buying and selling anyway."));
  box.hidden = false;
}

function sync() {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(state)) if (v !== 'all') q.set(k, v);
  history.replaceState(null, '', q.toString() ? `?${q}` : location.pathname);
  render();
}

function banner() {
  const b = $('#banner');
  const m = data.meta;
  const msgs = [];
  if (m.sample) msgs.push('These are sample rows, not real posts. Set X_BEARER_TOKEN to pull real ones from X.');
  b.hidden = !msgs.length;
  b.textContent = msgs.join(' ');
}

async function load() {
  const res = await fetch('/api/listings');
  data = await res.json();
  banner();
  render();
}

load().catch(() => {
  $('#list').replaceChildren(el('p', { class: 'empty' }, 'Could not load listings. Is the server running?'));
});

// ---- Background music (Spotify embed, toggled from the icon in the heading) -----
// We talk to Spotify's embed with plain postMessage instead of loading Spotify's script,
// so no third-party code runs on this page (and the CSP can stay strict).
// Browsers block sound until you interact, so it starts on your first click or key press,
// or when you press the icon. Without a Spotify login in this browser, Spotify plays a 30s preview, on loop.

const SPOTIFY = 'https://open.spotify.com';
const musicBtn = $('#music');
const frame = el('iframe', {
  src: `${SPOTIFY}/embed/track/5Z8Dj3LtbyCMiwE86rhg2f`,
  width: '300',
  height: '152',
  allow: 'autoplay; encrypted-media',
  title: 'Background music',
  tabindex: '-1',
});
$('#spotify').append(frame);

let ready = false;
let isPlaying = false;
let touched = false; // the person has used the icon themselves

const send = (command) => ready && frame.contentWindow.postMessage({ command }, SPOTIFY);

function showMusic(on) {
  isPlaying = on;
  musicBtn.setAttribute('aria-pressed', String(on));
  musicBtn.setAttribute('aria-label', on ? 'Turn music off' : 'Turn music on');
}

addEventListener('message', (e) => {
  if (e.origin !== SPOTIFY || e.source !== frame.contentWindow) return;
  const { type, payload } = e.data || {};
  if (type === 'ready') ready = true;
  if (type === 'playback_update' && payload) {
    const { isPaused, isBuffering, position, duration } = payload;
    showMusic(!isPaused || Boolean(isBuffering));
    if (duration && isPaused && position >= duration - 400) send('play_from_start'); // loop
  }
});

musicBtn.addEventListener('click', () => {
  touched = true;
  send('toggle');
});

function startOnFirstGesture(e) {
  if (touched || !ready || isPlaying || musicBtn.contains(e.target)) return;
  touched = true; // only ever auto-start once
  send('play');
}
addEventListener('pointerdown', startOnFirstGesture);
addEventListener('keydown', startOnFirstGesture);

// ---- The face pointer --------------------------------------------------------

const face = $('#face');
let fx = 0, fy = 0;
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  fx = e.clientX;
  fy = e.clientY;
  // Position first, then reveal, so it never flashes at the top-left corner.
  face.style.transform = `translate3d(${fx}px, ${fy}px, 0)`;
  document.documentElement.classList.add('face-on');
});
document.documentElement.addEventListener('mouseleave', () => document.documentElement.classList.remove('face-on'));

// ---- "Nth person lost it" ----------------------------------------------------

const ordinal = (n) => {
  const v = n % 100;
  return n + (['th', 'st', 'nd', 'rd'][(v - 20) % 10] || ['th', 'st', 'nd', 'rd'][v] || 'th');
};

const showLost = (n) => {
  const lost = $('#lost');
  lost.textContent = n === 1 ? 'first to lose it' : n === 69 ? '69th person lost (nice)' : `${ordinal(n)} person lost`;
  lost.hidden = false;
};

async function countMe() {
  const saved = Number(localStorage.getItem('lost-n'));
  if (saved > 0) return showLost(saved); // already counted, no request needed
  let id = localStorage.getItem('lost-id');
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    localStorage.setItem('lost-id', id);
  }
  try {
    const res = await fetch('/api/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
    if (!res.ok) throw new Error();
    const { n } = await res.json();
    localStorage.setItem('lost-n', String(n));
    showLost(n);
  } catch {
    // no number, no joke
  }
}
countMe();
