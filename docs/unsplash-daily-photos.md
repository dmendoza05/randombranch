# Daily Unsplash photos (cron job)

Once a day the Cloudflare Worker fetches a few random photos from the Unsplash API
and saves their URLs and credits to R2. The site then reads that list as a static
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
| Work | `worker/unsplash.ts` → `refreshDailyPhotos()` | Calls Unsplash, writes the list to R2. |

To change the time or frequency, edit the cron expression and redeploy. Cron
times are always UTC.

In the Cloudflare dashboard: **Workers & Pages → randombranch → Settings → Triggers**
shows the schedule, and the Worker's logs show each run and whether it succeeded.

## What gets stored

Both files live in the `randombranch-images` R2 bucket (binding `IMAGES`):

| R2 key | Served? | Contents |
| ------ | ------- | -------- |
| `unsplash/daily.json` | Yes, at `/images/unsplash/daily.json` (`Cache-Control: public, max-age=900`) | `{ date, photos: DailyPhoto[] }` (type in `worker/unsplash.ts`) |
| `_private/unsplash-daily.json` | No: the router returns 404 for anything under `_private/` | The same list plus each photo's Unsplash `download_location` |

Each run overwrites both files. If the Unsplash call fails, the run throws an
error before writing anything, so the previous day's list stays in place.

Only URLs and metadata are stored, never the image files. Unsplash's API terms
require loading photos from their own URLs (hotlinking). The URLs accept resize
parameters, for example `${photo.url}&w=1600&q=80&fm=auto`.

## Showing a photo (Unsplash requirements)

When the frontend displays a photo it must:

1. **Credit the photographer** with links to `photo.authorUrl` and Unsplash
   (`photo.photoUrl`). Both already include the required `utm_` parameters.
2. **Report the photo as shown** by sending `POST /images/unsplash/track/<photo.id>`.
   The Worker forwards it to Unsplash's `download_location` with the secret key.
   It only accepts IDs in today's list; anything else returns 404.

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

The free (demo) Unsplash tier allows 50 requests per hour. This feature uses one
request per day for the list, plus one per tracked view. Unsplash's production
tier raises the limit if the site gets more traffic than that.
