"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyPhoto } from "../photos";
import { PhotoCredit } from "../Credit";
import { clamp, DRAG_THRESHOLD, useSize } from "../util";
import { usePhotoBackdrop } from "../backdrop";
import { usePreloadedPhotos } from "../preload";
import "./Canvas.css";

/**
 * One block of the wall: five columns of two photos each, the heights of each
 * pair (in units of a column's width) adding up to the same total, so blocks
 * stack without gaps. Photo i of the block is column ⌊i/2⌋, top or bottom.
 */
const PAIRS = [
  [1.0, 1.6],
  [1.45, 1.15],
  [1.2, 1.4],
  [1.6, 1.0],
  [1.1, 1.5],
] as const;
const COLS = PAIRS.length;
const COLUMN_UNITS = 2.6;
/** How far each column starts down its block, in units: the brick-like stagger. */
const COLUMN_DROP = [0, 0.55, 0.2, 0.8, 0.35];
/** Gap between photos, as a share of a column's width. */
const GAP = 0.08;
/** How much the photos inside the frames scale up, for room to drift (parallax). */
const PHOTO_ZOOM = 1.2;

/** Share of velocity kept per 60fps frame once let go: the glide's friction. */
const FRICTION = 0.94;
/** Velocity (px/ms) the wall drifts at when left alone. */
const DRIFT = { x: -0.018, y: -0.01 };
/** Ms without input before the wall starts drifting on its own again. */
const IDLE_MS = 2500;
/** Push (px/ms) an arrow key gives the wall. */
const KEY_PUSH = 1.1;
/** Speed (px/ms) at which the shrink and lean are at their most. */
const FULL_SPEED = 3;
/** Most the wall shrinks, and leans (degrees), at full speed. */
const MAX_SHRINK = 0.07;
const MAX_LEAN = 7;

type Tile = {
  key: string;
  photo: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

/**
 * The tiles to draw: enough whole blocks to cover the stage plus one block
 * either way (so the wall's edges stay covered when it shrinks and leans at
 * speed), in the wall's own coordinates. The wall then only ever moves by
 * less than a block (the offset wraps), so this set never changes while panning.
 */
function layoutTiles(n: number, stageW: number, stageH: number, unit: number) {
  const gap = unit * GAP;
  const pitch = unit + gap;
  const blockW = COLS * pitch;
  const blockH = COLUMN_UNITS * unit + 2 * gap;
  const tiles: Tile[] = [];
  const lastX = Math.floor((stageW + blockW) / blockW);
  const lastY = Math.floor((stageH + blockH) / blockH);
  for (let by = -1; by <= lastY; by++)
    for (let bx = -1; bx <= lastX; bx++)
      PAIRS.forEach(([top, bottom], col) => {
        const x = bx * blockW + col * pitch;
        const y = by * blockH + COLUMN_DROP[col] * unit;
        tiles.push(
          {
            key: `${bx},${by},${col},0`,
            photo: (col * 2) % n,
            x,
            y,
            w: unit,
            h: top * unit,
          },
          {
            key: `${bx},${by},${col},1`,
            photo: (col * 2 + 1) % n,
            x,
            y: y + top * unit + gap,
            w: unit,
            h: bottom * unit,
          },
        );
      });
  return { tiles, blockW, blockH };
}

/** Wraps v into [-size, 0). */
const wrap = (v: number, size: number) => (((v % size) + size) % size) - size;

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Layout 9: an infinite canvas. The photos make a staggered wall that repeats
 * every way, so it never runs out. Drag it (or the horizontal wheel, or the
 * arrow keys) and it glides on, slowing with friction; going fast, it shrinks
 * a little and leans the way it's going. Each photo drifts inside its frame as
 * it passes (parallax). Left alone, the wall drifts slowly by itself. Clicking a
 * photo fills the page's background with it (again to clear it).
 */
export default function Canvas({ photos }: { photos: DailyPhoto[] }) {
  const n = photos.length;
  const [stageRef, stage] = useSize<HTMLDivElement>();
  const wallRef = useRef<HTMLDivElement>(null);
  const leanRef = useRef<HTMLDivElement>(null);
  const { selectedId, toggle } = usePhotoBackdrop();
  const [visible, setVisible] = useState(false);

  /** Column width: about four columns across on wide screens, two and a bit on phones. */
  const unit = stage
    ? Math.max(
        100,
        Math.min(
          stage.width / (stage.width < 640 ? 2.3 : 4.2),
          stage.height / 1.9,
        ),
      )
    : 0;
  const { srcs, revealed, isReady } = usePreloadedPhotos(
    photos,
    // The tallest frame, zoomed for the parallax: the most a photo is drawn at.
    unit * Math.max(...PAIRS.flat()) * PHOTO_ZOOM,
  );
  const { tiles, blockW, blockH } = stage
    ? layoutTiles(n, stage.width, stage.height, unit)
    : { tiles: [], blockW: 0, blockH: 0 };

  /** The motion, all in refs: it changes every frame, outside React. */
  const motion = useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    /** The shrink and lean as drawn, easing towards what the speed calls for. */
    scale: 1,
    leanX: 0,
    leanY: 0,
    lastInput: -Infinity,
  });
  /** A drag in progress. */
  const press = useRef<{
    id: number;
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    lastT: number;
    moved: boolean;
  } | null>(null);
  const wasDrag = useRef(false);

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

  // The frame loop: glide, drift, ease the lean, and move the wall. Runs only
  // while the slide is on screen.
  useEffect(() => {
    if (!visible || !blockW || !stage) return;
    const m = motion.current;
    const still = reducedMotion();
    let frame = 0;
    // Timed from the first frame's timestamp.
    let last: number | null = null;
    const tick = (now: number) => {
      const dt = Math.min(50, now - (last ?? now));
      last = now;
      const frames = dt / (1000 / 60);
      const p = press.current;
      if (p) {
        // Held still mid-drag: the speed (and the lean) settle.
        if (now - p.lastT > 40) {
          const keep = 0.8 ** frames;
          m.vx *= keep;
          m.vy *= keep;
        }
      } else {
        if (!still && now - m.lastInput > IDLE_MS) {
          // Ease into the slow drift.
          const k = 1 - 0.97 ** frames;
          m.vx += (DRIFT.x - m.vx) * k;
          m.vy += (DRIFT.y - m.vy) * k;
        } else {
          const keep = FRICTION ** frames;
          m.vx *= keep;
          m.vy *= keep;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
      }

      const speed = Math.hypot(m.vx, m.vy);
      const amount = still ? 0 : clamp(speed / FULL_SPEED, 0, 1);
      const ease = 1 - 0.85 ** frames;
      m.scale += (1 - amount * MAX_SHRINK - m.scale) * ease;
      m.leanX +=
        ((still ? 0 : clamp((-m.vy / FULL_SPEED) * MAX_LEAN, -MAX_LEAN, MAX_LEAN)) -
          m.leanX) *
        ease;
      m.leanY +=
        ((still ? 0 : clamp((m.vx / FULL_SPEED) * MAX_LEAN, -MAX_LEAN, MAX_LEAN)) -
          m.leanY) *
        ease;

      const wall = wallRef.current;
      const lean = leanRef.current;
      if (wall) {
        const ox = wrap(m.x, blockW);
        const oy = wrap(m.y, blockH);
        wall.style.transform = `translate3d(${ox}px, ${oy}px, 0)`;
        // For the parallax: each photo reads where it is on the stage.
        wall.style.setProperty("--ox", `${ox}px`);
        wall.style.setProperty("--oy", `${oy}px`);
      }
      if (lean)
        lean.style.transform = `perspective(${stage.width * 1.5}px) rotateX(${m.leanX}deg) rotateY(${m.leanY}deg) scale(${m.scale})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, blockW, blockH, stage]);

  // Arrow keys push the wall.
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element).closest?.("input, textarea")) return;
      const push = { ArrowLeft: [1, 0], ArrowRight: [-1, 0] }[e.key];
      if (!push) return;
      e.preventDefault();
      const m = motion.current;
      m.vx += push[0] * KEY_PUSH;
      m.vy += push[1] * KEY_PUSH;
      m.lastInput = performance.now();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible]);

  const touched = () => {
    motion.current.lastInput = performance.now();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={stageRef}
        className="canvas-stage pointer-events-auto relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden rounded-lg select-none active:cursor-grabbing"
        style={
          stage
            ? ({
                "--cx": `${stage.width / 2}px`,
                "--cy": `${stage.height / 2}px`,
              } as React.CSSProperties)
            : undefined
        }
        onWheel={(e) => {
          // Vertical wheel is left to the slideshow; sideways pans the wall.
          if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
          e.stopPropagation();
          const m = motion.current;
          m.x -= e.deltaX;
          m.vx = 0;
          m.vy = 0;
          touched();
        }}
        // The wall pans every way, so a swipe here isn't the slideshow's.
        onTouchStart={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
        onPointerDown={(e) => {
          if (e.button !== 0 || press.current) return;
          wasDrag.current = false;
          press.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            lastX: e.clientX,
            lastY: e.clientY,
            lastT: e.timeStamp,
            moved: false,
          };
          // Catch the wall mid-glide.
          motion.current.vx = 0;
          motion.current.vy = 0;
          touched();
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p || p.id !== e.pointerId) return;
          if (!p.moved) {
            if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_THRESHOLD)
              return;
            p.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          const m = motion.current;
          const dx = e.clientX - p.lastX;
          const dy = e.clientY - p.lastY;
          const dt = Math.max(1, e.timeStamp - p.lastT);
          m.x += dx;
          m.y += dy;
          // Smoothed, so one jittery move doesn't decide the throw.
          m.vx = m.vx * 0.6 + (dx / dt) * 0.4;
          m.vy = m.vy * 0.6 + (dy / dt) * 0.4;
          p.lastX = e.clientX;
          p.lastY = e.clientY;
          p.lastT = e.timeStamp;
          touched();
        }}
        onPointerUp={(e) => {
          const p = press.current;
          if (!p || p.id !== e.pointerId) return;
          press.current = null;
          wasDrag.current = p.moved;
          const m = motion.current;
          // Held still before letting go: no throw. Reduced motion: no glide.
          if (e.timeStamp - p.lastT > 80 || reducedMotion()) {
            m.vx = 0;
            m.vy = 0;
          }
          touched();
        }}
        onPointerCancel={() => {
          press.current = null;
        }}
      >
        <div ref={leanRef} className="absolute inset-0 will-change-transform">
          <div
            ref={wallRef}
            className="absolute top-0 left-0 will-change-transform"
            style={{ "--ox": "0px", "--oy": "0px" } as React.CSSProperties}
          >
            {tiles.map((tile) => {
              const photo = photos[tile.photo];
              const ready = isReady(tile.photo);
              return (
                <figure
                  key={tile.key}
                  className={`group absolute overflow-hidden rounded-md shadow-lg ring-white/80 ${
                    selectedId === photo.id ? "ring-2" : ""
                  } ${revealed ? "" : "animate-pulse"}`}
                  style={
                    {
                      left: tile.x,
                      top: tile.y,
                      width: tile.w,
                      height: tile.h,
                      backgroundColor: photo.color ?? undefined,
                      "--tx": `${tile.x + tile.w / 2}px`,
                      "--ty": `${tile.y + tile.h / 2}px`,
                    } as React.CSSProperties
                  }
                >
                  {/* The same photo shows in many tiles: the list below is
                      what assistive tech and the keyboard use instead. */}
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-hidden
                    draggable={false}
                    onClick={(e) => {
                      if (wasDrag.current) {
                        wasDrag.current = false;
                        e.preventDefault();
                        return;
                      }
                      toggle(photo);
                    }}
                    className="block h-full w-full cursor-[inherit]"
                  >
                    {/* Only put in once decoded (see usePreloadedPhotos). */}
                    {ready && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        draggable={false}
                        src={srcs[tile.photo]}
                        decoding="async"
                        alt=""
                        className="canvas-photo"
                      />
                    )}
                  </button>
                  <figcaption
                    className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black/70 to-transparent px-2.5 pt-6 pb-2 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                    aria-hidden
                  >
                    <PhotoCredit photo={photo} />
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      </div>

      {/* For the keyboard and screen readers: each photo once. */}
      <ul className="sr-only">
        {photos.map((photo, i) => (
          <li key={photo.id}>
            <button
              type="button"
              aria-pressed={selectedId === photo.id}
              onClick={() => toggle(photo)}
            >
              {`Photo ${i + 1} of ${n}, by ${photo.author}${
                photo.alt ? `: ${photo.alt}` : ""
              }. Set as background`}
            </button>{" "}
            <PhotoCredit photo={photo} />
          </li>
        ))}
      </ul>
    </div>
  );
}
