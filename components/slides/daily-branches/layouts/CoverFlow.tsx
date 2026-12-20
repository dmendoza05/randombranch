"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DailyPhoto } from "../photos";
import { PhotoCredit } from "../Credit";
import { clamp, DRAG_THRESHOLD, useSize } from "../util";
import { usePhotoBackdrop } from "../backdrop";
import { usePreloadedPhotos } from "../preload";
import "./CoverFlow.css";

/** Degrees the photos either side of the centre turn away. */
const TILT = 62;
/** Gap from the centre photo to its first neighbour, as a share of a photo's side. */
const FIRST_GAP = 0.62;
/** Gap between neighbours further out, as a share of a photo's side. */
const STACK_GAP = 0.2;
/** How far the side photos sit back, as a share of a photo's side. */
const DEPTH = 0.5;
/** Where the middle of the photos sits, as a share of the stage's height. */
const CARD_TOP = 0.44;
/** How far down the reflection shows before it fades out (see CoverFlow.css). */
const REFLECTION_FADE = 0.45;
/** Delay (ms) between photos fading in, outward from the middle. */
const REVEAL_STAGGER_MS = 70;
/** Horizontal wheel travel (px) that moves one photo. */
const WHEEL_STEP = 60;

/**
 * Where a photo sits for its offset `d` from the place in the flow (0 = centre,
 * 1.5 = halfway between the first and second on the right). Between -1 and 1 it
 * turns and slides back gradually, so a drag glides through the middle.
 */
function placement(d: number, side: number) {
  const a = clamp(d, -1, 1);
  const x = a * side * FIRST_GAP + (d - a) * side * STACK_GAP;
  const z = -Math.abs(a) * side * DEPTH;
  return `translate3d(${x}px, 0, ${z}px) rotateY(${-a * TILT}deg)`;
}

/**
 * Layout 8: Cover Flow. The photos stand in a row on a shiny floor: the one in
 * the middle faces the reader, the rest turn away and stack up either side, each
 * with its reflection below. Dragging, the horizontal wheel, ←/→ or a click on
 * a side photo bring another to the middle; clicking the middle one fills the
 * page's background with it (again to clear it). Every photo is downloaded and
 * decoded before the row shows (usePreloadedPhotos), then they fade in together, from
 * the middle out; colour tiles stand in until then.
 */
export default function CoverFlow({ photos }: { photos: DailyPhoto[] }) {
  const n = photos.length;
  const rootRef = useRef<HTMLDivElement>(null);
  const [areaRef, area] = useSize<HTMLDivElement>();
  const { selectedId, toggle } = usePhotoBackdrop();
  /** The place in the flow: 2.5 is halfway from the third photo to the fourth. */
  const [pos, setPos] = useState(Math.floor((n - 1) / 2));
  const posRef = useRef(pos);
  const place = useCallback((p: number) => {
    posRef.current = p;
    setPos(p);
  }, []);
  const [dragging, setDragging] = useState(false);
  const [visible, setVisible] = useState(false);
  /** A drag in progress: where it started, and whether it moved past a click. */
  const press = useRef<{
    x: number;
    from: number;
    moved: boolean;
    lastX: number;
    lastT: number;
    v: number;
  } | null>(null);
  const wasDrag = useRef(false);
  const wheel = useRef(0);

  const go = useCallback(
    (i: number) => place(clamp(Math.round(i), 0, n - 1)),
    [n, place],
  );

  // Only take ←/→ while the slide is on screen.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element).closest?.("input, textarea")) return;
      if (e.key === "ArrowRight") go(posRef.current + 1);
      else if (e.key === "ArrowLeft") go(posRef.current - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, go]);

  const side = area
    ? Math.max(
        80,
        Math.min(area.height * 0.64, area.width * (area.width < 640 ? 0.56 : 0.4)),
      )
    : 0;
  const current = Math.round(pos);

  // One file per photo, at a width that suits the screen, shared by the photo
  // and its reflection, and decoded before it shows.
  const {
    srcs,
    allReady: allDecoded,
    revealed,
    isReady,
  } = usePreloadedPhotos(photos, side);
  /** The place in the flow when the row first showed, for the reveal's order. */
  const [revealFrom, setRevealFrom] = useState<number | null>(null);
  if (revealed && revealFrom === null) setRevealFrom(current);

  return (
    <div
      ref={rootRef}
      className="relative flex min-h-0 flex-1 flex-col gap-2 sm:gap-3"
    >
      <div
        ref={areaRef}
        role="group"
        aria-roledescription="carousel"
        aria-label="Today's photos"
        className="coverflow-stage pointer-events-auto relative min-h-0 flex-1 touch-pan-y select-none"
        style={{ perspective: side * 3 }}
        onWheel={(e) => {
          // Vertical wheel is left to the slideshow; sideways flicks the flow.
          if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
          e.stopPropagation();
          wheel.current += e.deltaX;
          if (Math.abs(wheel.current) < WHEEL_STEP) return;
          go(posRef.current + Math.sign(wheel.current));
          wheel.current = 0;
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          wasDrag.current = false;
          press.current = {
            x: e.clientX,
            from: posRef.current,
            moved: false,
            lastX: e.clientX,
            lastT: e.timeStamp,
            v: 0,
          };
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p || !side) return;
          const dx = e.clientX - p.x;
          if (!p.moved) {
            if (Math.abs(dx) < DRAG_THRESHOLD) return;
            p.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
          }
          const dt = e.timeStamp - p.lastT;
          if (dt > 0) p.v = (e.clientX - p.lastX) / dt;
          p.lastX = e.clientX;
          p.lastT = e.timeStamp;
          // A photo's worth of drag moves one photo, with a little give past the ends.
          const raw = p.from - dx / (side * STACK_GAP * 2.2);
          place(raw < 0 ? raw / 3 : raw > n - 1 ? n - 1 + (raw - n + 1) / 3 : raw);
        }}
        onPointerUp={() => {
          const p = press.current;
          press.current = null;
          wasDrag.current = p?.moved ?? false;
          if (!p?.moved) return;
          setDragging(false);
          // A flick carries on a little in the direction it was going.
          go(posRef.current - clamp(p.v * 4, -3, 3));
        }}
        onPointerCancel={() => {
          if (press.current?.moved) go(posRef.current);
          press.current = null;
          setDragging(false);
        }}
      >
        {area &&
          photos.map((photo, i) => {
            const d = i - pos;
            const isCurrent = i === current;
            const label = `Photo ${i + 1} of ${n}, by ${photo.author}${
              photo.alt ? `: ${photo.alt}` : ""
            }`;
            const src = srcs[i];
            const shown = isReady(i);
            // Fades in from the middle out, the first time; later arrivals at once.
            const fade = {
              animationDelay: allDecoded
                ? `${Math.abs(i - (revealFrom ?? current)) * REVEAL_STAGGER_MS}ms`
                : undefined,
            };
            return (
              <div
                key={photo.id}
                className={`coverflow-card absolute left-1/2 ${
                  dragging ? "" : "coverflow-glide"
                }`}
                style={{
                  top: `${CARD_TOP * 100}%`,
                  width: side,
                  height: side,
                  marginLeft: -side / 2,
                  marginTop: -side / 2,
                  transform: placement(d, side),
                  zIndex: n - Math.round(Math.abs(d) * 2),
                  // Far-off photos fade into the dark.
                  opacity: clamp(1.6 - Math.abs(d) * 0.18, 0, 1),
                }}
              >
                <button
                  type="button"
                  tabIndex={isCurrent ? 0 : -1}
                  aria-label={isCurrent ? `${label}. Set as background` : label}
                  aria-pressed={isCurrent ? selectedId === photo.id : undefined}
                  draggable={false}
                  onClick={(e) => {
                    if (wasDrag.current) {
                      wasDrag.current = false;
                      e.preventDefault();
                      return;
                    }
                    if (isCurrent) toggle(photo);
                    else go(i);
                  }}
                  className={`relative block h-full w-full cursor-pointer overflow-hidden rounded-md shadow-2xl ring-white/80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white ${
                    selectedId === photo.id ? "ring-2" : ""
                  } ${revealed ? "" : "animate-pulse"}`}
                  style={{ backgroundColor: photo.color ?? undefined }}
                >
                  {/* Only put in once decoded (see usePreloadedPhotos), so it paints whole. */}
                  {shown && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      draggable={false}
                      src={src}
                      decoding="async"
                      alt=""
                      className="coverflow-photo h-full w-full object-cover"
                      style={fade}
                    />
                  )}
                  {/* Light catches the photos as they turn away. */}
                  <span
                    className="coverflow-sheen pointer-events-none absolute inset-0"
                    style={{ opacity: Math.min(1, Math.abs(d)) * 0.55 }}
                    aria-hidden
                  />
                </button>
                {/* The reflection on the floor: the photo upside down, fading out. */}
                <div
                  className="coverflow-reflection pointer-events-none absolute inset-x-0 top-full mt-1 overflow-hidden rounded-md"
                  style={{
                    height: side,
                    backgroundColor: photo.color ?? undefined,
                  }}
                  aria-hidden
                >
                  {shown && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      draggable={false}
                      src={src}
                      decoding="async"
                      alt=""
                      className="coverflow-photo h-full w-full -scale-y-100 object-cover"
                      style={fade}
                    />
                  )}
                </div>
              </div>
            );
          })}
      </div>

      {/* The photographer of the photo in the middle, and the place in the flow.
          Wide screens: under the stage. Vertical screens leave room above and
          below the row, so it sits just under the middle photo's reflection
          (where it fades out), never lower than it would otherwise be. */}
      <div
        className="flex items-baseline justify-center gap-3 font-mono text-xs text-white/80 drop-shadow sm:text-sm portrait:absolute portrait:inset-x-0 portrait:z-30"
        style={
          area
            ? {
                top: Math.min(
                  area.height * CARD_TOP + side * (0.5 + REFLECTION_FADE) + 12,
                  area.height,
                ),
              }
            : undefined
        }
      >
        <span className="text-white/60">
          {String(current + 1).padStart(2, "0")}/{String(n).padStart(2, "0")}
        </span>
        <p className="min-w-0 truncate" aria-live="polite">
          <PhotoCredit
            photo={photos[current]}
            linkClassName="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
          />
        </p>
      </div>
    </div>
  );
}
