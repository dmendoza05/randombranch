# Daily Unsplash photos (cron job)

Once a day the Cloudflare Worker fetches 10 random, free-to-use photos of branches
from the Unsplash API and saves their URLs and credits to R2. Slide 2 of the home
page (`components/DailyBranches.tsx`) shows them. The site then reads that list as a static
JSON file. The Unsplash access key stays on Cloudflare and never reaches the browser.

```
Cloudflare cron (08:00 UTC) ─▶ scheduled() ─▶ Unsplash API (secret key)
                                     │
                                     ▼
                         R2: unsplash/daily.json
                                     │
Browser ─▶ GET /images/unsplash/daily.json ─▶ fetch() ─▶ R2
Browser ─▶ <img src="https://images.unsplash.com/...">   (loaded from Unsplash)
```

## Where the cron job lives

It runs on **Cloudflare**, inside the same Worker that serves `/images/*`. There's
no separate server, and it runs whether or not your machine is on. It has three parts:

| Part | File | What it does |
| ---- | ---- | ------------ |
| Schedule | `wrangler.jsonc` → `triggers.crons` | `"0 8 * * *"`: every day at 08:00 **UTC**. Registered with Cloudflare on `npm run deploy`. |
| Entry point | `worker/index.ts` → `scheduled()` | Cloudflare calls this on schedule, the way it calls `fetch()` for a request. |
| Work | `worker/unsplash.ts` → `refreshDailyPhotos()` | Calls Unsplash, writes the list to R2, reports the photos as used. |

To change the time or frequency, edit the cron expression and redeploy. Cron
times are always UTC.

In the Cloudflare dashboard: **Workers & Pages → randombranch → Settings → Triggers**
shows the schedule, and the Worker's logs show each run and whether it succeeded.

## Which photos

- **Query:** a different branch-themed term each day from `TERMS` in
  `worker/unsplash.ts` ("bare branches", "frosted branches", "olive branch", ...).
  `termForDay()` walks the list in a fixed scrambled order (index = day × 7 mod 30),
  so each term comes up once every 30 days. Add or edit terms freely; keep the
  stride coprime with the list's length so every term is reached.
- **Randomness:** `/photos/random?query=…&count=30` returns a random draw from every
  match. The Worker shuffles those 30 and keeps the first 10 free ones, so a re-run
  on the same day gives a different set. Each request also carries a random `sig`,
  which Unsplash ignores, so no cache can return an earlier draw.
- **Free to use:** only photos under the Unsplash License. Unsplash+ (premium, served
  from `plus.unsplash.com`) and sponsored photos are dropped (`isFree()`).
- **Top-up:** if the day's term yields fewer than 10 free photos, the rest come from
  "tree branch".
- **Orientation:** any. The slide crops each photo to fill its tile.
- `content_filter=high` keeps results safe for work.

## What gets stored

One file in the `randombranch-images` R2 bucket (binding `IMAGES`):

| R2 key | Served at | Contents |
| ------ | --------- | -------- |
| `unsplash/daily.json` | `/images/unsplash/daily.json` (`Cache-Control: public, max-age=900`) | `{ date, query, photos: DailyPhoto[] }` (type in `worker/unsplash.ts`) |

Each run overwrites it. If the Unsplash call fails, the run throws an
error before writing anything, so the previous day's list stays in place.

Only URLs and metadata are stored, never the image files. Unsplash's API terms
require loading photos from their own URLs (hotlinking). The URLs accept resize
parameters, for example `${photo.url}&w=1600&q=80&fm=auto`.

## Showing a photo (Unsplash requirements)

1. **Hotlink:** load `photo.url` from Unsplash's CDN (resize with `w`, `q`, `fm`;
   keep its other parameters).
2. **Credit the photographer** with links to `photo.authorUrl` and Unsplash.
   `photo.photoUrl` and `photo.authorUrl` already include the required `utm_`
   parameters. `DailyBranches` shows the credit on hover, and always on touch screens.
3. **Report use:** the cron job calls each photo's `download_location` once when it
   picks the day's photos, since the site then uses them all day. The browser doesn't
   report anything, so visitors don't spend the API's hourly limit.

## Setup

1. Create an app at <https://unsplash.com/developers> and copy its **Access Key**.
2. Production secret (stored on Cloudflare, not in git):
   ```sh
   npx wrangler secret put UNSPLASH_ACCESS_KEY
   ```
3. Local dev: copy `.dev.vars.example` to `.dev.vars` (gitignored) and fill in the key.
4. Deploy: `npm run deploy`.

`/images/unsplash/daily.json` returns 404 until the first scheduled run after deploy.

The secret's type is declared in `worker/env.d.ts`, because `wrangler types`
(`npm run cf-typegen`) doesn't see secrets.

## Running it locally

`wrangler dev` doesn't run the cron on a timer. Start it with scheduled testing
enabled and trigger a run by hand:

```sh
npm run build
npx wrangler dev --test-scheduled
curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=0+8+*+*+*"
curl http://localhost:8787/images/unsplash/daily.json
```

Use `/cdn-cgi/handler/scheduled`, not the older `/__scheduled`. This Worker serves
static assets first, so `/__scheduled` returns the site's 404 page instead of
reaching the Worker.

Local runs write to Wrangler's local R2 copy (`.wrangler/state`), not the real bucket.

## Limits

The free (demo) Unsplash tier allows 50 requests per hour. A run uses at most 2
requests for the list (one if the day's term has 10 free photos) plus 10 download
reports, and visitors use none. Unsplash's production
tier raises the limit if the site gets more traffic than that.
