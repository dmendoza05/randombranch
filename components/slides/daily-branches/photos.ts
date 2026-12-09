// The day's photos and how to fetch them at a given size.

// Mirrors DailyPhotos in worker/unsplash.ts, which the cron job writes once a day.
// (The worker has its own tsconfig, so the type can't be imported from there.)
export type DailyPhoto = {
  id: string;
  url: string;
  width: number;
  height: number;
  color: string | null;
  alt: string | null;
  photoUrl: string;
  author: string;
  authorUrl: string;
};
export type DailyPhotos = { date: string; query?: string; photos: DailyPhoto[] };

export const DAILY_URL = "/images/unsplash/daily.json";
export const UNSPLASH_URL =
  "https://unsplash.com/?utm_source=randombranch&utm_medium=referral";
/** Widths offered to the browser; Unsplash's CDN resizes on request. */
export const WIDTHS = [400, 640, 960, 1280];
/** Tiles shown while the list loads. */
export const PLACEHOLDERS = 10;

/** The same photo at width w. Keeps Unsplash's own params (ixid etc.), as they ask. */
export function sized(url: string, w: number) {
  const u = new URL(url);
  u.searchParams.set("w", String(w));
  u.searchParams.set("fm", "auto");
  u.searchParams.set("q", "75");
  return u.toString();
}

/** Widths offered for a photo that fills the slide. */
export const BACKDROP_WIDTHS = [960, 1280, 1920, 2560];
