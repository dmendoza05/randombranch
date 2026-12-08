// Daily Unsplash picks. A cron trigger (wrangler.jsonc) calls refreshDailyPhotos
// once a day: it asks Unsplash for a few random photos with the secret access key
// and saves their URLs and credits to R2 as DAILY_KEY, which the browser reads at
// /images/unsplash/daily.json. The photos themselves are never copied: Unsplash's
// API terms require loading them from Unsplash's own URLs (hotlinking).

/** R2 key of the day's list; served at /images/<DAILY_KEY>. */
export const DAILY_KEY = "unsplash/daily.json";
/** POST /images/<TRACK_PREFIX><photo id> reports a photo as shown. */
export const TRACK_PREFIX = "unsplash/track/";

// /images/* serves any key in the bucket, so the copy with download_locations sits
// under a prefix the router refuses to serve (isPrivateKey).
const PRIVATE_PREFIX = "_private/";
const PRIVATE_KEY = `${PRIVATE_PREFIX}unsplash-daily.json`;
export const isPrivateKey = (key: string) => key.startsWith(PRIVATE_PREFIX);

const COUNT = 5;
/** Sent with every link back to Unsplash, as their guidelines ask. */
const UTM = "utm_source=randombranch&utm_medium=referral";
/** Browsers may reuse the list this long; a new one appears once a day. */
const LIST_CACHE = "public, max-age=900";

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

export type DailyPhotos = { date: string; photos: DailyPhoto[] };

// The fields of Unsplash's photo object that we use.
type UnsplashPhoto = {
  id: string;
  width: number;
  height: number;
  color: string | null;
  blur_hash: string | null;
  alt_description: string | null;
  urls: { raw: string; regular: string };
  links: { html: string; download_location: string };
  user: { name: string; links: { html: string } };
};

/** Saved next to the list but never sent to the browser. */
type StoredDaily = DailyPhotos & { downloadLocations: Record<string, string> };

const withUtm = (url: string) => `${url}${url.includes("?") ? "&" : "?"}${UTM}`;

function unsplash(env: Env, url: string) {
  return fetch(url, {
    headers: {
      Authorization: `Client-ID ${env.UNSPLASH_ACCESS_KEY}`,
      "Accept-Version": "v1",
    },
  });
}

/** Fetches today's photos and replaces the stored list. Throws (keeping yesterday's list) on failure. */
export async function refreshDailyPhotos(env: Env): Promise<DailyPhotos> {
  const res = await unsplash(
    env,
    `https://api.unsplash.com/photos/random?count=${COUNT}&orientation=landscape&content_filter=high`,
  );
  if (!res.ok) {
    throw new Error(`Unsplash /photos/random: ${res.status} ${await res.text()}`);
  }
  const raw = (await res.json()) as UnsplashPhoto[];

  const daily: DailyPhotos = {
    date: new Date().toISOString().slice(0, 10),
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

  // The public list, and a private copy with each photo's download_location.
  await Promise.all([
    env.IMAGES.put(DAILY_KEY, JSON.stringify(daily), {
      httpMetadata: { contentType: "application/json", cacheControl: LIST_CACHE },
    }),
    env.IMAGES.put(
      PRIVATE_KEY,
      JSON.stringify({
        ...daily,
        downloadLocations: Object.fromEntries(raw.map((p) => [p.id, p.links.download_location])),
      } satisfies StoredDaily),
    ),
  ]);
  return daily;
}

/**
 * Tells Unsplash a photo was shown, which their API terms require. Only photos in
 * today's list are accepted, so this can't be used to call Unsplash freely.
 */
export async function trackDownload(env: Env, id: string): Promise<Response> {
  const stored = await env.IMAGES.get(PRIVATE_KEY);
  if (!stored) return new Response("Not Found", { status: 404 });
  const { downloadLocations } = (await stored.json()) as StoredDaily;

  const location = Object.hasOwn(downloadLocations, id) ? downloadLocations[id] : undefined;
  if (!location) return new Response("Not Found", { status: 404 });

  const res = await unsplash(env, location);
  return new Response(null, { status: res.ok ? 204 : 502 });
}
