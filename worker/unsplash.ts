// Daily Unsplash picks. A cron trigger (wrangler.jsonc) calls refreshDailyPhotos
// once a day: it picks the day's branch-themed search term, asks Unsplash for random
// photos matching it with the secret access key, keeps COUNT free-to-use ones, and
// saves their URLs and credits to R2 as DAILY_KEY, which the browser reads at
// /images/unsplash/daily.json. The photos themselves are never copied: Unsplash's
// API terms require loading them from Unsplash's own URLs (hotlinking).

/** R2 key of the day's list; served at /images/<DAILY_KEY>. */
export const DAILY_KEY = "unsplash/daily.json";

const COUNT = 10;
/** Most photos /photos/random returns per call. We draw this many and pick COUNT. */
const DRAW = 30;
/** Sent with every link back to Unsplash, as their guidelines ask. */
const UTM = "utm_source=randombranch&utm_medium=referral";
/** Browsers may reuse the list this long; a new one appears once a day. */
const LIST_CACHE = "public, max-age=900";

/**
 * Search terms, one per day in turn (see termForDay). All are about branches, so
 * each day has a different take on the same theme.
 */
export const TERMS = [
  "tree branch",
  "bare branches",
  "branches against sky",
  "oak branches",
  "pine branch",
  "cherry blossom branch",
  "willow branches",
  "birch branches",
  "maple branch",
  "olive branch",
  "branch silhouette",
  "winter branches snow",
  "frosted branches",
  "branches in fog",
  "autumn branch leaves",
  "spring buds on branch",
  "moss covered branch",
  "twisted branches",
  "tree canopy branches",
  "branch macro",
  "magnolia branch",
  "eucalyptus branch",
  "fir branch",
  "apple tree branch",
  "dry branches",
  "branches at sunset",
  "bird on branch",
  "branches reflection water",
  "tangled branches",
  "driftwood branch",
] as const;

export type DailyPhoto = {
  id: string;
  /** Unsplash CDN URL. Add &w=, &q=, &fm= to resize; keep the existing params. */
  url: string;
  width: number;
  height: number;
  color: string | null;
  blurHash: string | null;
  alt: string | null;
  /** The photo's page on Unsplash. */
  photoUrl: string;
  author: string;
  /** The photographer's Unsplash profile, for the required credit link. */
  authorUrl: string;
};

export type DailyPhotos = {
  date: string;
  /** The search term the day's photos were drawn with. */
  query: string;
  photos: DailyPhoto[];
};

// The fields of Unsplash's photo object that we use.
type UnsplashPhoto = {
  id: string;
  width: number;
  height: number;
  color: string | null;
  blur_hash: string | null;
  alt_description: string | null;
  asset_type?: string;
  sponsorship: unknown;
  premium?: boolean;
  plus?: boolean;
  urls: { raw: string; regular: string };
  links: { html: string; download_location: string };
  user: { name: string; links: { html: string } };
};

const withUtm = (url: string) => `${url}${url.includes("?") ? "&" : "?"}${UTM}`;

function unsplash(env: Env, url: string) {
  return fetch(url, {
    headers: {
      Authorization: `Client-ID ${env.UNSPLASH_ACCESS_KEY}`,
      "Accept-Version": "v1",
    },
  });
}

/**
 * The day's term. Days walk the list in a fixed scrambled order (a stride coprime
 * with its length), so every term comes up once per cycle without running in the
 * order written. Depends only on the UTC date, so a re-run the same day agrees.
 */
export function termForDay(date: Date): string {
  const day = Math.floor(date.getTime() / 86_400_000);
  return TERMS[(day * 7) % TERMS.length];
}

/**
 * Free to use: under the Unsplash License. Drops Unsplash+ photos (premium, hosted
 * on plus.unsplash.com) and sponsored ones (ads), and anything that isn't a photo.
 */
function isFree(p: UnsplashPhoto): boolean {
  return (
    !p.premium &&
    !p.plus &&
    !p.sponsorship &&
    (p.asset_type ?? "photo") === "photo" &&
    new URL(p.urls.regular).hostname === "images.unsplash.com"
  );
}

/** Fisher–Yates, in place. */
function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** Up to DRAW random photos matching query, in random order. */
async function drawRandom(env: Env, query: string): Promise<UnsplashPhoto[]> {
  const params = new URLSearchParams({
    query,
    count: String(DRAW),
    content_filter: "high",
    // Unsplash ignores this; a fresh value keeps any cache between us and the API
    // from handing back an earlier draw.
    sig: crypto.randomUUID(),
  });
  const res = await unsplash(env, `https://api.unsplash.com/photos/random?${params}`);
  // 404: nothing matches the query.
  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(`Unsplash /photos/random "${query}": ${res.status} ${await res.text()}`);
  }
  return shuffle((await res.json()) as UnsplashPhoto[]);
}

/** Fetches today's photos and replaces the stored list. Throws (keeping yesterday's list) on failure. */
export async function refreshDailyPhotos(env: Env, now = new Date()): Promise<DailyPhotos> {
  const query = termForDay(now);

  // Draw for the day's term; if too few free photos come back, top up from the
  // broadest term.
  const picked = new Map<string, UnsplashPhoto>();
  for (const q of query === TERMS[0] ? [query] : [query, TERMS[0]]) {
    for (const p of await drawRandom(env, q)) {
      if (picked.size < COUNT && isFree(p)) picked.set(p.id, p);
    }
    if (picked.size >= COUNT) break;
  }
  if (picked.size === 0) throw new Error(`Unsplash: no free photos for "${query}"`);
  const raw = [...picked.values()];

  const daily: DailyPhotos = {
    date: now.toISOString().slice(0, 10),
    query,
    photos: raw.map((p) => ({
      id: p.id,
      url: p.urls.regular,
      width: p.width,
      height: p.height,
      color: p.color,
      blurHash: p.blur_hash,
      alt: p.alt_description,
      photoUrl: withUtm(p.links.html),
      author: p.user.name,
      authorUrl: withUtm(p.user.links.html),
    })),
  };

  await env.IMAGES.put(DAILY_KEY, JSON.stringify(daily), {
    httpMetadata: { contentType: "application/json", cacheControl: LIST_CACHE },
  });

  // The site uses these photos all day, which Unsplash's API terms count as a
  // download: report each one once, here, rather than once per visitor (the demo
  // tier allows 50 requests an hour). A failed report doesn't undo the new list.
  const reports = await Promise.allSettled(
    raw.map((p) => unsplash(env, p.links.download_location)),
  );
  const failed = reports.filter((r) => r.status === "rejected" || !r.value.ok).length;
  if (failed) console.warn(`Unsplash: ${failed} of ${raw.length} download reports failed`);

  return daily;
}
