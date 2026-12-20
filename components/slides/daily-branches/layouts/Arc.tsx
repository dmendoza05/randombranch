"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyPhoto } from "../photos";
import { PhotoCredit } from "../Credit";
import { clamp, DRAG_THRESHOLD, useSize } from "../util";
import { usePhotoBackdrop } from "../backdrop";
import { usePreloadedPhotos } from "../preload";
import "./Arc.css";

/** The cards' shape (width / height). */
const CARD_ASPECT = 4 / 5;
/** Space along the wheel per card, in card widths. */
const SPACING = 1.12;
/** Share of the way to its resting place the wheel turns each 60fps frame. */
const SETTLE = 0.12;
/** How far a throw carries on, in photos per (px/ms) of drag speed. */
const THROW = 2.5;
/** Horizontal wheel travel (px) that turns one photo. */
const WHEEL_STEP = 60;
/** Cards further round than this (radians from the top) are hidden. */
const MAX_ANGLE = 1.35;

/** Wraps d into [-n/2, n/2): the shortest way round the wheel. */
const around = (d: number, n: number) => ((((d + n / 2) % n) + n) % n) - n / 2;
const wrapIndex = (i: number, n: number) => ((i % n) + n) % n;

/**
 * Layout 11: an arc. The photos stand round the top of a big wheel, mostly
 * below the slide, each turned to follow the curve; the one at the top is the
 * biggest and brightest, the rest shrink and dim round either side, and the
 * wheel goes all the way round. Drag it (it spins on, then settles with a photo
 * at the top), use the horizontal wheel or ←/→, or click a photo to turn it up.
 * What's in the top photo shows large above, with its credit. Clicking a side photo
 * turns it up and fills the page's background with it; clicking the top photo
 * does the same, and again clears it.
 */
export default function Arc({ photos }: { photos: DailyPhoto[] }) {
  const n = photos.length;
  const [stageRef, stage] = useSize<HTMLDivElement>();
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const { selectedId, toggle, select } = usePhotoBackdrop();
  /** The photo at the top, as drawn (updated as the wheel turns past each). */
  const [current, setCurrent] = useState(0);
  /** Which way the wheel last turned, for the title's slide. */
  const [direction, setDirection] = useState<1 | -1>(1);
  const [visible, setVisible] = useState(false);

  /** The wheel: where it's turned to (in photos), and where it's settling. */
  const wheel = useRef({ rot: 0, target: 0 });
  const currentRef = useRef(0);
  const press = useRef<{
    id: number;
    x: number;
    from: number;
    moved: boolean;
    lastX: number;
    lastT: number;
    v: number;
  } | null>(null);
  const wasDrag = useRef(false);
  const wheelDelta = useRef(0);

  // The wheel's size for the stage: cards about a fifth of the width on wide
  // screens, half on phones; the circle wide enough that its top is a gentle curve.
  const cardH = stage
    ? Math.min(stage.height * 0.78, (stage.width * (stage.width < 640 ? 0.5 : 0.2)) / CARD_ASPECT)
    : 0;
  const cardW = cardH * CARD_ASPECT;
  const radius = stage ? Math.max(stage.width * (stage.width < 640 ? 1.1 : 0.95), cardW * 3) : 0;
  /** Radians between neighbouring cards. */
  const step = radius ? (cardW * SPACING) / radius : 0;
  /** Where the top card's middle sits. */
  const topY = stage ? stage.height * 0.06 + cardH / 2 : 0;

  const widest = Math.max(CARD_ASPECT, ...photos.map((p) => p.width / p.height));
  const { srcs, revealed, isReady } = usePreloadedPhotos(photos, cardH * widest);

  /** Turns the wheel by `by` photos from where it's settling. */
  const turn = (by: number) => {
    wheel.current.target = Math.round(wheel.current.target) + by;
  };
  /** Turns photo i to the top, the shorter way round. */
  const turnTo = (i: number) => {
    const w = wheel.current;
    w.target = Math.round(w.rot + around(i - w.rot, n));
  };

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [stageRef]);

  // The frame loop: settle the wheel, and place each card round it.
  useEffect(() => {
    if (!stage || !step) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last: number | null = null;
    const place = () => {
      const { rot } = wheel.current;
      cardRefs.current.forEach((el, i) => {
        if (!el) return;
        const d = around(i - rot, n);
        const angle = d * step;
        const far = Math.abs(angle) > MAX_ANGLE;
        const x = stage.width / 2 + radius * Math.sin(angle) - cardW / 2;
        const y = topY + radius * (1 - Math.cos(angle)) - cardH / 2;
        const scale = 1 - Math.min(Math.abs(d), 4) * 0.07;
        el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${angle}rad) scale(${scale})`;
        el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
        el.style.visibility = far ? "hidden" : "visible";
        el.style.setProperty("--dim", String(Math.min(1, Math.abs(d) * 0.28)));
      });
      const top = wrapIndex(Math.round(rot), n);
      if (top !== currentRef.current) {
        const ahead = around(top - currentRef.current, n) > 0;
        currentRef.current = top;
        setDirection(ahead ? 1 : -1);
        setCurrent(top);
      }
    };
    place();
    if (!visible) return;
    const tick = (now: number) => {
      const frames60 = Math.min(50, now - (last ?? now)) / (1000 / 60);
      last = now;
      const w = wheel.current;
      if (!press.current) {
        const k = still ? 1 : 1 - (1 - SETTLE) ** frames60;
        w.rot += (w.target - w.rot) * k;
        if (Math.abs(w.target - w.rot) < 0.0005) w.rot = w.target;
      }
      place();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, stage, step, radius, cardW, cardH, topY, n]);

  // ←/→ turn the wheel while the slide is on screen.
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element).closest?.("input, textarea")) return;
      if (e.key === "ArrowRight") turn(1);
      else if (e.key === "ArrowLeft") turn(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible]);

  const photo = photos[current];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-4">
      {/* The top photo: number, what's in it (large), and the credit. */}
      <div className="pointer-events-none flex flex-col items-center text-center text-white drop-shadow">
        <p className="font-mono text-xs text-white/60 tabular-nums sm:text-sm">
          {String(current + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
        </p>
        {/* Room for two lines always, so the wheel doesn't jump as it changes. */}
        <div className="flex min-h-[2.3em] max-w-4xl items-center justify-center overflow-hidden px-2 py-1 text-2xl leading-[1.1] sm:text-4xl">
          <h3
            key={current}
            className={`arc-title line-clamp-2 font-medium tracking-tight text-balance first-letter:uppercase ${
              direction > 0 ? "arc-title-next" : "arc-title-prev"
            }`}
          >
            {/* Not every photo has a description: then who took it. */}
            {photo.alt ?? photo.author}
          </h3>
        </div>
        <p className="max-w-[90%] truncate text-xs text-white/75 sm:text-sm" aria-live="polite">
          <PhotoCredit
            photo={photo}
            linkClassName="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
          />
        </p>
      </div>

      <div
        ref={stageRef}
        role="group"
        aria-roledescription="carousel"
        aria-label="Today's photos"
        className="pointer-events-auto relative min-h-0 flex-1 touch-pan-y overflow-hidden select-none"
        onWheel={(e) => {
          // Vertical wheel is left to the slideshow; sideways turns the wheel.
          if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
          e.stopPropagation();
          wheelDelta.current += e.deltaX;
          if (Math.abs(wheelDelta.current) < WHEEL_STEP) return;
          turn(Math.sign(wheelDelta.current));
          wheelDelta.current = 0;
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 || press.current) return;
          wasDrag.current = false;
          press.current = {
            id: e.pointerId,
            x: e.clientX,
            from: wheel.current.rot,
            moved: false,
            lastX: e.clientX,
            lastT: e.timeStamp,
            v: 0,
          };
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p || p.id !== e.pointerId || !step) return;
          if (!p.moved) {
            if (Math.abs(e.clientX - p.x) < DRAG_THRESHOLD) return;
            p.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          const dt = Math.max(1, e.timeStamp - p.lastT);
          p.v = p.v * 0.5 + ((e.clientX - p.lastX) / dt) * 0.5;
          p.lastX = e.clientX;
          p.lastT = e.timeStamp;
          // A card's width of drag turns one photo.
          const w = wheel.current;
          w.rot = p.from - (e.clientX - p.x) / (cardW * SPACING);
          w.target = w.rot;
        }}
        onPointerUp={(e) => {
          const p = press.current;
          if (!p || p.id !== e.pointerId) return;
          press.current = null;
          wasDrag.current = p.moved;
          if (!p.moved) return;
          const w = wheel.current;
          // A throw spins on; held still first, it settles where it is.
          const v = e.timeStamp - p.lastT > 80 ? 0 : p.v;
          w.target = Math.round(w.rot - clamp(v * THROW, -4, 4));
        }}
        onPointerCancel={() => {
          press.current = null;
          const w = wheel.current;
          w.target = Math.round(w.rot);
        }}
      >
        {stage &&
          photos.map((p, i) => {
            const isTop = i === current;
            return (
              <div
                key={p.id}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                className="absolute top-0 left-0 will-change-transform"
                style={{ width: cardW, height: cardH, transformOrigin: "50% 50%" }}
              >
                <button
                  type="button"
                  tabIndex={isTop ? 0 : -1}
                  aria-label={`Photo ${i + 1} of ${n}, by ${p.author}${
                    p.alt ? `: ${p.alt}` : ""
                  }${isTop ? ". Set as background" : ""}`}
                  aria-pressed={isTop ? selectedId === p.id : undefined}
                  draggable={false}
                  onClick={(e) => {
                    if (wasDrag.current) {
                      wasDrag.current = false;
                      e.preventDefault();
                      return;
                    }
                    // The top photo switches the background on and off; a
                    // side photo turns up and becomes the background.
                    if (isTop) toggle(p);
                    else {
                      turnTo(i);
                      select(p);
                    }
                  }}
                  className={`arc-card relative block h-full w-full cursor-pointer overflow-hidden rounded-lg shadow-2xl ring-white/80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                    selectedId === p.id ? "ring-2" : ""
                  } ${revealed ? "" : "animate-pulse"}`}
                  style={{ backgroundColor: p.color ?? "#222" }}
                >
                  {isReady(i) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      draggable={false}
                      src={srcs[i]}
                      decoding="async"
                      alt=""
                      className="arc-photo h-full w-full object-cover"
                    />
                  )}
                  {/* Dims the cards round the sides (--dim, set as it turns). */}
                  <span className="arc-dim pointer-events-none absolute inset-0" aria-hidden />
                </button>
              </div>
            );
          })}
      </div>
    </div>
  );
}
