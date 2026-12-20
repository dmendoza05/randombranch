"use client";

import { startTransition, useEffect, useRef, useState, ViewTransition } from "react";
import type { DailyPhoto } from "../photos";
import { PhotoCredit } from "../Credit";
import { clamp, useSize } from "../util";
import { usePhotoBackdrop } from "../backdrop";
import { usePreloadedPhotos } from "../preload";
import "./Spotlight.css";

/** The thumbnails' shape (width / height). */
const THUMB_ASPECT = 1.25;

/**
 * Layout 12: a spotlight. One photo large, with what's in it written over it,
 * and the rest in a row of thumbnails below. Clicking a thumbnail grows it into
 * the large spot while the photo that was there shrinks back into its place in
 * the row (a shared-element morph: React's ViewTransition, so the browser's View
 * Transitions API), and fills the page's background with it. Clicking the large
 * photo switches the background on and off; ←/→ step through.
 *
 * Every photo has one named element at a time, the large photo or its
 * thumbnail, so the browser can pair them up between before and after. Browsers
 * without view transitions just switch.
 */
export default function Spotlight({ photos }: { photos: DailyPhoto[] }) {
  const n = photos.length;
  const [areaRef, area] = useSize<HTMLDivElement>();
  const { selectedId, toggle, select } = usePhotoBackdrop();
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const indexRef = useRef(0);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  const railH = area ? clamp(area.height * 0.17, 56, 104) : 0;
  const thumbW = railH * THUMB_ASPECT;
  const widest = Math.max(1, ...photos.map((p) => p.width / p.height));

  // Every photo at two sizes, decoded ahead: large for the spotlight, small for
  // the row (so the row stays light to redraw while it shifts in the morph).
  const large = usePreloadedPhotos(
    photos,
    area ? Math.max(area.width, area.height) : 0,
  );
  const small = usePreloadedPhotos(photos, railH * Math.max(THUMB_ASPECT, widest));
  const revealed = large.revealed;

  // The photos fade in when they first arrive, but not when the morph puts one
  // somewhere new (a fade then would flicker through the morph).
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!revealed) return;
    const timer = setTimeout(() => setSettled(true), 600);
    return () => clearTimeout(timer);
  }, [revealed]);

  /** Brings photo i into the large spot, morphing. */
  const show = (i: number) => {
    const to = ((i % n) + n) % n;
    if (to === indexRef.current) return;
    indexRef.current = to;
    startTransition(() => setIndex(to));
  };

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [areaRef]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element).closest?.("input, textarea")) return;
      if (e.key === "ArrowRight") show(indexRef.current + 1);
      else if (e.key === "ArrowLeft") show(indexRef.current - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // show only reads refs and n.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, n]);

  const photo = photos[index];
  const picked = selectedId === photo.id;

  /**
   * A photo filling its box, large or small, once decoded (see
   * usePreloadedPhotos). Decoded already, so it's drawn at once (decoding
   * "sync"): an element the morph adds never shows a blank frame.
   */
  const picture = (i: number, size: "large" | "small") => {
    const set = size === "large" ? large : small;
    return set.isReady(i) ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        draggable={false}
        src={set.srcs[i]}
        decoding="sync"
        alt=""
        className={`h-full w-full object-cover ${settled ? "" : "spotlight-photo-in"}`}
      />
    ) : null;
  };

  /**
   * The picked photo's ring, drawn inside the box: an outside ring or shadow
   * would be caught in the morph's snapshot and squashed as it scales.
   */
  const pickedRing = (
    <span className="pointer-events-none absolute inset-0 rounded-[inherit] ring-2 ring-white/80 ring-inset" />
  );

  return (
    <div ref={areaRef} className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      {area && (
        <>
          {/* The large photo. */}
          <div className="relative min-h-0 flex-1">
            <ViewTransition
              key={photo.id}
              name={`spotlight-${photo.id}`}
              share="spotlight-morph"
              default="none"
            >
              <button
                type="button"
                aria-pressed={picked}
                aria-label={`Photo ${index + 1} of ${n}, by ${photo.author}${
                  photo.alt ? `: ${photo.alt}` : ""
                }. Set as background`}
                onClick={() => toggle(photo)}
                className={`pointer-events-auto absolute inset-0 cursor-pointer overflow-hidden rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                  revealed ? "" : "animate-pulse"
                }`}
                style={{ backgroundColor: photo.color ?? "#222" }}
              >
                {picture(index, "large")}
                {picked && pickedRing}
              </button>
            </ViewTransition>

            {/* What's in it, over the bottom of the photo. Outside the morph,
                so it doesn't stretch with the picture, but in the transition
                as its own layer (spotlight-caption), drawn over the growing
                photo instead of hidden under it and popping back at the end. */}
            <div
              style={{ viewTransitionName: "spotlight-caption" }}
              className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-4 rounded-b-xl bg-linear-to-t from-black/70 via-black/25 to-transparent p-4 pt-16 text-white sm:p-6 sm:pt-24">
              <div className="min-w-0">
                <div className="overflow-hidden">
                  <h3
                    key={photo.id}
                    className="spotlight-title line-clamp-2 max-w-3xl text-xl leading-tight font-medium tracking-tight text-balance first-letter:uppercase sm:text-3xl"
                  >
                    {photo.alt ?? photo.author}
                  </h3>
                </div>
                <p className="mt-1.5 truncate text-xs text-white/80 sm:text-sm" aria-live="polite">
                  <PhotoCredit
                    photo={photo}
                    linkClassName="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
                  />
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <span className="font-mono text-xs text-white/70 tabular-nums sm:text-sm">
                  {String(index + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
                </span>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm sm:text-xs ${
                    picked ? "bg-white text-black" : "bg-black/35 text-white ring-1 ring-white/50"
                  }`}
                  aria-hidden
                >
                  {picked ? "Background ✓" : "Click to set background"}
                </span>
              </div>
            </div>
          </div>

          {/* The rest, in a row (scrolls sideways when it doesn't fit). The
              large photo's own place is left out: it goes back there. */}
          <ul
            className="spotlight-rail pointer-events-auto flex shrink-0 gap-2 overflow-x-auto sm:gap-3"
            style={{ height: railH }}
            aria-label="Other photos"
          >
            {photos.map((p, i) =>
              i === index ? null : (
                <li key={p.id} className="h-full shrink-0" style={{ width: thumbW }}>
                  <ViewTransition
                    name={`spotlight-${p.id}`}
                    share="spotlight-morph"
                    default="none"
                  >
                    <button
                      type="button"
                      aria-label={`Show photo ${i + 1}, by ${p.author}, and set it as the background`}
                      onClick={() => {
                        select(p);
                        show(i);
                      }}
                      className={`spotlight-thumb relative block h-full w-full cursor-pointer overflow-hidden rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                        revealed ? "" : "animate-pulse"
                      }`}
                      style={{ backgroundColor: p.color ?? "#222" }}
                    >
                      {picture(i, "small")}
                      {selectedId === p.id && pickedRing}
                    </button>
                  </ViewTransition>
                </li>
              ),
            )}
          </ul>
        </>
      )}
    </div>
  );
}
