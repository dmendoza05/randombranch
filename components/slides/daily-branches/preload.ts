"use client";

// Loading the day's photos ahead of time, so layouts that move them around
// (Cover Flow, the infinite canvas) never show one half-drawn or stall mid-glide.

import { useEffect, useState } from "react";
import { type DailyPhoto, sized, WIDTHS } from "./photos";

/** Most ms to wait for every photo before showing the layout anyway. */
const PRELOAD_TIMEOUT_MS = 3500;

/**
 * The file width to fetch for photos drawn up to `size` px wide: the smallest of
 * WIDTHS that stays sharp on this screen. It only ever grows, so shrinking the
 * window never fetches the photos again (and a smaller file never replaces a
 * sharper one already on screen).
 */
export function useFileWidth(size: number) {
  const [width, setWidth] = useState(0);
  // size is only known once measured in the browser, so window is there.
  if (size) {
    const need = size * (window.devicePixelRatio || 1);
    const w = WIDTHS.find((w) => w >= need) ?? WIDTHS[WIDTHS.length - 1];
    if (w > width) setWidth(w);
  }
  return width;
}

/**
 * Downloads and decodes each URL off screen, so a photo is ready to paint the
 * moment it shows. Returns the URLs that are ready; one that fails counts as
 * ready, so it can't hold the rest up.
 */
function useDecoded(urls: string[]) {
  const [ready, setReady] = useState<ReadonlySet<string>>(new Set());
  const key = urls.join("\n");
  useEffect(() => {
    let live = true;
    for (const url of key ? key.split("\n") : []) {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      img
        .decode()
        .catch(() => {})
        .then(() => {
          if (live) setReady((r) => (r.has(url) ? r : new Set(r).add(url)));
        });
    }
    return () => {
      live = false;
    };
  }, [key]);
  return ready;
}

/**
 * The photos, each as one file sized for `size` px (see useFileWidth), loaded and
 * decoded ahead of time. `srcs[i]` is photo i's URL (empty until measured);
 * `isReady(i)` says whether it can be put on screen. `revealed` turns true once
 * every photo is ready, or after PRELOAD_TIMEOUT_MS so a slow connection can't
 * hold the layout up (the rest then show as they arrive); `allReady` says
 * whether it was every photo, e.g. to stagger a reveal only then.
 */
export function usePreloadedPhotos(photos: DailyPhoto[], size: number) {
  const fileWidth = useFileWidth(size);
  const srcs = fileWidth ? photos.map((p) => sized(p.url, fileWidth)) : [];
  const decoded = useDecoded(srcs);
  const allReady = srcs.length > 0 && srcs.every((src) => decoded.has(src));
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), PRELOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);
  const revealed = allReady || timedOut;
  return {
    srcs,
    allReady,
    revealed,
    isReady: (i: number) =>
      revealed && srcs[i] !== undefined && decoded.has(srcs[i]),
  };
}
