# We've lost it

A calm, benji.org-style board of people buying and selling Fred again tickets on X.
Filter by Selling/Buying, city and event date. Each row links to the original post.

Not affiliated with Fred again.. or X. The posts themselves are not in this repo: bring your own X API
token (see below) and it fetches them.

    npm start        # http://localhost:4747
    npm test         # parser tests

No dependencies (Node 18+).

## Getting posts in

Copy `.env.example` to `.env` and set `X_BEARER_TOKEN`. The server polls X's official recent-search
endpoint once a day (`REFRESH_MINUTES`). It only asks for posts newer than the last one it saw,
and a restart does not trigger a fetch, so it reads as few posts as possible. Without a token the page shows
clearly labelled sample rows.

## Past dates

A listing whose concert day has passed (or it is after 9pm IST on the day) stays for 7 days, struck through and
dimmed. In the normal list they are buried at the bottom under "Earlier". The single "Early bird" pill under Date
shows only them, with a small heckle ("Pretty early, huh?") and one section per day, each with its count.

## Visitor count

Each browser gets a random id in localStorage and a number from the server, in order ("12th person
lost", counting from the 100th). Only the id and number are stored, in `data/visits.json`. No IP addresses are kept.

## Music

A Spotify embed plays in the background; the speaker icon (top right) toggles it. Browsers block
sound until you interact, so it starts on your first click or key press. If the browser is not
logged in to Spotify it plays a 30 second preview on loop.

Why not scrape x.com directly? Search there needs a logged-in session and scraping breaks X's terms,
so this uses the official API.

## How a post becomes a row

`parser.js` requires "Fred again" plus a ticket word, then picks out buying vs selling (earliest
signal wins, so "anyone selling…" is a buyer), quantity, city (Bangalore → Bengaluru, Gurgaon → Delhi NCR),
event date (dd/mm, "13 Dec", "Dec 13th") and price. Posts it can't classify are dropped.
Add cities in `CITIES`, phrases in `SELL_RE` / `BUY_RE`.


## Deploying on Vercel

`api/` holds the serverless functions (`listings`, `visit`, and `refresh`, which Vercel Cron calls once a day).
They store data in Upstash Redis (add it from the Vercel dashboard: Storage, Upstash for Redis, Free plan).
Secrets, set in the Vercel project (never committed): `X_BEARER_TOKEN`, `CRON_SECRET`. The Upstash variables
are added by the integration. `node scripts/seed.mjs` copies the local list into Redis once so day one costs nothing.
`vercel.json` sends strict security headers (CSP with no third-party scripts, HSTS, nosniff).

## Poster

`poster/poster.html` renders to `poster/poster.png` (1080x1350) and `poster/og.html` to `public/og.png`
(1200x630 link preview). Re-render with headless Chrome after editing.

## Security notes

No dependencies. Secrets only in `.env` / Vercel env. The page builds all text with `textContent`, links only to x.com,
the CSP blocks inline and third-party scripts, error text from X never reaches the public API, the cron endpoint needs
a secret, and new visitor numbers are rate limited. Known limit: posts that people later delete on X stay in the list
until they cross off (X asks apps to honour deletions; a compliance job would be the next step).
