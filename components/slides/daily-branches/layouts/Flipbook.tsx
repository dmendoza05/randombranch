"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type DailyPhoto, sized, BACKDROP_WIDTHS } from "../photos";
import { PhotoCredit } from "../Credit";
import { clamp, DRAG_THRESHOLD, useSize } from "../util";
import { usePhotoBackdrop } from "../backdrop";
import "./Flipbook.css";

/** Strips the frame is cut into while one photo turns into the next. */
const FLIP_STRIPS = 12;
/**
 * The point (0–1) between two photos at which each strip turns: the even strips
 * sweep across first, then the odd ones, like a lenticular print.
 */
const STRIP_TURN = Array.from(
  { length: FLIP_STRIPS },
  (_, k) =>
    ((k % 2) * (FLIP_STRIPS / 2) + Math.floor(k / 2) + 0.5) / FLIP_STRIPS,
);
/** Milliseconds for the flip through every photo and back, when the slide shows. */
const FLIP_INTRO_MS = 6000;
/** Milliseconds for one page turn from the buttons or arrow keys. */
const FLIP_TURN_MS = 450;

/**
 * The angle of the strips for each turn of the page, in CSS gradient degrees
 * (90 = vertical strips sweeping left to right), taken in turn so neighbouring
 * pages turn differently: vertical, diagonal, horizontal, the other diagonal.
 */
const STRIP_ANGLES = [90, 135, 180, 45, 110, 160];

/**
 * A CSS mask that shows only the strips that have turned at point t (0–1), for
 * the turn from photo `page` to the next.
 */
function stripMask(t: number, page: number) {
  const stops = STRIP_TURN.map((turn, k) => {
    const color = t >= turn ? "#000" : "transparent";
    return `${color} ${(k / FLIP_STRIPS) * 100}% ${((k + 1) / FLIP_STRIPS) * 100}%`;
  });
  const angle = STRIP_ANGLES[page % STRIP_ANGLES.length];
  return `linear-gradient(${angle}deg, ${stops.join(", ")})`;
}

/**
 * Layout 6: a flipbook. One frame holds every photo; moving the pointer across the
 * slide flips through them (each tenth of the width is a photo), dragging does on
 * touch screens, and ←/→ (or the prev/next buttons on small and touch screens)
 * turn a page at a time. Between two photos the
 * frame turns strip by strip (STRIP_TURN). A bar of the photos' colours tracks the
 * place, and clicking the frame fills the page's background with the photo on
 * show (again to clear it). When the slide first
 * shows, the book flips through once on its own.
 */
export default function Flipbook({ photos }: { photos: DailyPhoto[] }) {
  const n = photos.length;
  const rootRef = useRef<HTMLDivElement>(null);
  const { selectedId, toggle } = usePhotoBackdrop();
  const [areaRef, area] = useSize<HTMLDivElement>();
  /** The place in the book: 2.5 is halfway from the third photo to the fourth. */
  const [pos, setPos] = useState(0);
  /** pos as last set, for the page-turn animation to start from. */
  const posRef = useRef(0);
  const place = useCallback((p: number) => {
    posRef.current = p;
    setPos(p);
  }, []);
  /** The page-turn animation running (see turn), and the page it's heading to. */
  const turning = useRef<{ frame: number; to: number } | null>(null);
  const stopTurn = () => {
    if (turning.current) cancelAnimationFrame(turning.current.frame);
    turning.current = null;
  };
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const [visible, setVisible] = useState(false);
  /** Set once the reader has flipped by hand (or the intro has run): no intro. */
  const handled = useRef(false);
  /** Set once the reader has flipped by hand: the drag hint goes for good. */
  const acted = useRef(false);
  /** Whether the hint to drag across the frame is showing (after the intro). */
  const [hint, setHint] = useState(false);
  /** The reader takes over from the intro and the hint. */
  const takeOver = useCallback(() => {
    handled.current = true;
    acted.current = true;
    setHint(false);
  }, []);
  /** A touch drag in progress, and whether it moved enough not to be a click. */
  const press = useRef<{ x: number; moved: boolean } | null>(null);
  const wasDrag = useRef(false);

  // Only follow the pointer, and play the intro, while the slide is on screen.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting);
        // With reduced motion there's no intro: hint straight away.
        if (
          entry.isIntersecting &&
          !acted.current &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          setHint(true);
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /** Flips to the photo under clientX, across the whole layout. */
  const scrubTo = useCallback(
    (clientX: number) => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect?.width) return;
      takeOver();
      if (turning.current) cancelAnimationFrame(turning.current.frame);
      turning.current = null;
      const f = clamp((clientX - rect.left) / rect.width, 0, 1);
      place(clamp(f * n - 0.5, 0, n - 1));
    },
    [n, place, takeOver],
  );

  /**
   * Turns `step` pages (±1) from where the book is, or from where a turn in
   * progress is heading, animating through the strips so the turn shows.
   */
  const turn = (step: number) => {
    takeOver();
    const from = posRef.current;
    const to = clamp(
      (turning.current?.to ?? Math.round(from)) + step,
      0,
      n - 1,
    );
    stopTurn();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      place(to);
      return;
    }
    // Timed from the first frame (its timestamp), not from now.
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const p = Math.min(1, (now - start) / FLIP_TURN_MS);
      const eased = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      place(from + (to - from) * eased);
      if (p < 1 && turning.current)
        turning.current.frame = requestAnimationFrame(tick);
      else turning.current = null;
    };
    turning.current = { frame: requestAnimationFrame(tick), to };
  };

  // Stop a page turn if the layout goes away mid-turn.
  useEffect(
    () => () => {
      if (turning.current) cancelAnimationFrame(turning.current.frame);
    },
    [],
  );

  useEffect(() => {
    if (!visible) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") scrubTo(e.clientX);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [visible, scrubTo]);

  // The intro: through every photo and back, eased, until the reader takes over.
  useEffect(() => {
    if (
      !visible ||
      handled.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (handled.current) return;
      const p = Math.min(1, (now - start) / FLIP_INTRO_MS);
      place(((1 - Math.cos(p * 2 * Math.PI)) / 2) * (n - 1));
      if (p < 1) frame = requestAnimationFrame(tick);
      else {
        handled.current = true;
        if (!acted.current) setHint(true);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, n, place]);

  const base = Math.floor(pos);
  const next = Math.min(base + 1, n - 1);
  const t = pos - base;
  const currentIndex = Math.round(pos);
  const current = photos[currentIndex];

  /** "Photo by <photographer>", linked: the required credit for the photo on show. */
  const photoCredit = (
    <PhotoCredit
      photo={current}
      linkClassName="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
    />
  );

  /** A previous (-1) or next (1) button; `className` places and shows it. */
  const flipButton = (step: -1 | 1, className: string) => (
    <button
      type="button"
      aria-label={step < 0 ? "Previous photo" : "Next photo"}
      disabled={step < 0 ? currentIndex === 0 : currentIndex === n - 1}
      onClick={() => turn(step)}
      className={`pointer-events-auto items-center justify-center rounded-full bg-black/35 p-2.5 text-white shadow-lg backdrop-blur-sm transition active:scale-90 disabled:pointer-events-none disabled:opacity-0 ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={step < 0 ? "M15 18l-6-6 6-6" : "M9 6l6 6-6 6"} />
      </svg>
    </button>
  );

  // The frame fills all the space the layout has; photos crop to cover it.
  const frameW = area?.width ?? 0;
  const frameH = area?.height ?? 0;

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      <div
        ref={areaRef}
        className="flex min-h-0 flex-1 items-center justify-center"
      >
        {area && (
          <div className="relative">
            <div
              role="button"
              tabIndex={0}
              aria-pressed={selectedId === current.id}
              draggable={false}
              aria-label={`Photo ${Math.round(pos) + 1} of ${n}, by ${current.author}${
                current.alt ? `: ${current.alt}` : ""
              }. Left and right arrows flip; Enter sets it as the background.`}
              className="pointer-events-auto relative block cursor-pointer touch-pan-y overflow-hidden rounded-lg shadow-2xl select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              style={{
                width: frameW,
                height: frameH,
                backgroundColor: photos[base].color ?? undefined,
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  toggle(current);
                  return;
                }
                const step =
                  e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                turn(step);
              }}
              onPointerDown={(e) => {
                if (e.pointerType === "mouse") return;
                e.currentTarget.setPointerCapture(e.pointerId);
                press.current = { x: e.clientX, moved: false };
              }}
              onPointerMove={(e) => {
                const p = press.current;
                if (!p) return;
                if (Math.abs(e.clientX - p.x) > DRAG_THRESHOLD) p.moved = true;
                if (p.moved) scrubTo(e.clientX);
              }}
              onPointerUp={() => {
                wasDrag.current = press.current?.moved ?? false;
                press.current = null;
              }}
              onPointerCancel={() => {
                press.current = null;
              }}
              onClick={(e) => {
                // A drag isn't a click.
                if (wasDrag.current) {
                  wasDrag.current = false;
                  e.preventDefault();
                  return;
                }
                toggle(current);
              }}
            >
              {/* Every photo is in the frame, so all of them load up front; only
                the one on show, and the next one turning in, are visible. */}
              {photos.map((photo, i) => {
                const turning = i === next && next !== base && t > 0;
                const mask = turning ? stripMask(t, base) : undefined;
                return (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={photo.id}
                    draggable={false}
                    src={sized(photo.url, 1280)}
                    // The frame can be screen-sized: offer the larger widths.
                    srcSet={BACKDROP_WIDTHS.map(
                      (w) => `${sized(photo.url, w)} ${w}w`,
                    ).join(", ")}
                    sizes={`${Math.ceil(frameW)}px`}
                    alt=""
                    onLoad={() =>
                      setLoaded((l) =>
                        l[photo.id] ? l : { ...l, [photo.id]: true },
                      )
                    }
                    className="absolute inset-0 h-full w-full object-cover"
                    style={{
                      visibility: i === base || turning ? "visible" : "hidden",
                      zIndex: turning ? 2 : 1,
                      maskImage: mask,
                      WebkitMaskImage: mask,
                    }}
                  />
                );
              })}
            </div>

            {/* Once the intro has run, until the reader flips by hand: a
                fingertip dragging to the right, to show how to flip. */}
            {hint && (
              <div
                className="flipbook-hint pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center sm:bottom-6"
                aria-hidden
              >
                <div className="flex items-center gap-3 rounded-full bg-black/45 py-2 pr-4 pl-3 text-white shadow-lg backdrop-blur-sm">
                  <span className="relative flex h-6 w-24 items-center">
                    <span className="absolute inset-x-3 h-0.5 rounded-full bg-white/20" />
                    <span className="flipbook-hint-trail absolute right-3 left-3 h-0.5 rounded-full bg-white/70" />
                    <span className="flipbook-hint-finger absolute left-0 h-6 w-6 rounded-full border-2 border-white bg-white/40 shadow" />
                  </span>
                  <span className="font-mono text-xs whitespace-nowrap sm:text-sm">
                    <span className="[@media(hover:hover)]:hidden">Drag</span>
                    <span className="[@media(hover:none)]:hidden">Slide</span>{" "}
                    right to flip
                  </span>
                </div>
              </div>
            )}

            {/* Previous / next over the frame, on wide touch screens only;
                small and portrait screens get them in a row below. */}
            {flipButton(
              -1,
              "absolute top-1/2 left-2 z-10 hidden -translate-y-1/2 [@media(hover:none)_and_(min-width:768px)_and_(orientation:landscape)]:flex",
            )}
            {flipButton(
              1,
              "absolute top-1/2 right-2 z-10 hidden -translate-y-1/2 [@media(hover:none)_and_(min-width:768px)_and_(orientation:landscape)]:flex",
            )}
          </div>
        )}
      </div>

      {/* Small and portrait screens: previous / next under the frame, with the
          photographer between them. */}
      <div className="hidden items-center justify-between gap-3 max-md:flex portrait:flex">
        {flipButton(-1, "flex shrink-0")}
        <p
          className="min-w-0 truncate text-center font-mono text-xs text-white/80 drop-shadow sm:text-sm"
          aria-live="polite"
        >
          {photoCredit}
        </p>
        {flipButton(1, "flex shrink-0")}
      </div>

      {/* The day's colours, one segment per photo, each filling in as its photo
          loads; the marker shows the place in the book. */}
      <div className="relative" aria-hidden>
        <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full sm:h-2">
          {photos.map((photo) => (
            <span
              key={photo.id}
              className={`flex-1 origin-left bg-white/40 transition-transform duration-500 ease-out motion-reduce:transition-none ${
                loaded[photo.id] ? "scale-x-100" : "scale-x-0"
              }`}
              style={photo.color ? { backgroundColor: photo.color } : undefined}
            />
          ))}
        </div>
        <span
          className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-white shadow"
          style={{ left: `${((pos + 0.5) / n) * 100}%` }}
        />
      </div>

      {/* The place in the book; on wide screens the photographer's credit too
          (small screens show it above the bar). */}
      <footer className="flex items-baseline justify-between gap-4 text-xs drop-shadow sm:text-sm">
        <p className="min-w-0 truncate font-mono text-white/80">
          <span className="text-white/60">
            {String(currentIndex + 1).padStart(2, "0")}/
            {String(n).padStart(2, "0")}
          </span>
          <span className="max-md:hidden portrait:hidden" aria-live="polite">
            {" "}
            {photoCredit}
          </span>
        </p>
      </footer>
    </div>
  );
}
