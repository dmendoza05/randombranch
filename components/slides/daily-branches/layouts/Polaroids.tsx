"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { type DailyPhoto, sized, WIDTHS } from "../photos";
import { clamp, DRAG_THRESHOLD, useSize } from "../util";
import { PhotoCredit } from "../Credit";
import { toBackdrop } from "../backdrop";
import { useBackdrop } from "@/components/slideshow/Backdrop";
import "./Polaroids.css";

/** A seeded random number generator (mulberry32), so a scatter can be repeated. */
function seededRandom(seed: string) {
  let a = 1779033703;
  for (let i = 0; i < seed.length; i++) {
    a = Math.imul(a ^ seed.charCodeAt(i), 3432918353);
  }
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where a print lies: its centre as a fraction of the table, and its tilt. */
type Print = { x: number; y: number; tilt: number };

/** A print's height over its width: border, square photo and caption strip. */
const POLAROID_RATIO = 1.2;
/** Largest tilt of a print on the table, in degrees. */
const POLAROID_MAX_TILT = 12;

/** Columns and rows of the loose grid the prints are thrown around. */
function polaroidGrid(count: number, landscape: boolean) {
  const cols = landscape ? Math.ceil(count / 2) : 2;
  return { cols, rows: Math.ceil(count / cols) };
}

/**
 * Throws the prints onto the table: each lands near its own cell of a loose grid
 * (cells shuffled, so the table doesn't read in order), nudged and tilted at random.
 */
function scatter(count: number, seed: string, landscape: boolean): Print[] {
  const rand = seededRandom(seed);
  const { cols, rows } = polaroidGrid(count, landscape);
  const cells = Array.from({ length: count }, (_, i) => i);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return cells.map((cell) => ({
    x: ((cell % cols) + 0.5 + (rand() - 0.5) * 0.6) / cols,
    y: (Math.floor(cell / cols) + 0.5 + (rand() - 0.5) * 0.6) / rows,
    tilt: (rand() * 2 - 1) * POLAROID_MAX_TILT,
  }));
}

/** How much a picked-up print grows. */
const POLAROID_LIFT_SCALE = 1.4;

/** A print's card colour: off-white, tinted with the photo's own colour. */
const polaroidCard = (color: string | null) =>
  `color-mix(in oklab, #fbf9f4 88%, ${color ?? "#fbf9f4"})`;

/**
 * Layout 5: polaroid prints scattered on a table, each tilted at random, its
 * border tinted with the photo's colour. Drag a print to move it; it comes to the
 * top of the pile. Clicking (or Enter) a print picks it up: it straightens, grows
 * and shows the photographer's name on its strip. Clicking again flips it over to
 * the photo's details and a link to its Unsplash page; clicking the back flips it
 * again. Escape or a click elsewhere puts it down. Picking a print up also
 * makes it the page's background. "Shuffle" throws them again.
 * The scatter is seeded by the day, so everyone sees the same table.
 */
export default function Polaroids({ photos, date }: { photos: DailyPhoto[]; date: string }) {
  const [ref, size] = useSize<HTMLUListElement>();
  const landscape = !size || size.width >= size.height;
  const [shuffles, setShuffles] = useState(0);
  const prints = useMemo(
    () => scatter(photos.length, `${date}:${shuffles}`, landscape),
    [photos.length, date, shuffles, landscape],
  );
  /** Prints moved by hand, by photo id; they override the scatter. */
  const [moved, setMoved] = useState<Record<string, { x: number; y: number }>>(
    {},
  );
  /** Photo ids from the bottom of the pile to the top. */
  const [order, setOrder] = useState(() => photos.map((p) => p.id));
  /** The print picked up, and whether it's turned over. */
  const [selected, setSelected] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);

  // The last print picked up fills the page's background (Backdrop), and stays
  // there once it's put down, until another print is picked up.
  const { setPhoto } = useBackdrop();
  useEffect(() => {
    const photo = selected && photos.find((p) => p.id === selected);
    if (photo) setPhoto(toBackdrop(photo));
  }, [selected, photos, setPhoto]);
  useEffect(() => () => setPhoto(null), [setPhoto]);

  const drag = useRef<{
    id: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  /** Whether the press that's ending was a drag, so its click is ignored. */
  const wasDrag = useRef(false);

  const toTop = (id: string) =>
    setOrder((o) => (o.at(-1) === id ? o : [...o.filter((i) => i !== id), id]));

  const putDown = () => {
    setSelected(null);
    setFlipped(false);
  };

  // Put the picked-up print down on Escape or a press anywhere off the prints.
  useEffect(() => {
    if (!selected) return;
    const down = () => {
      setSelected(null);
      setFlipped(false);
    };
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.("[data-polaroid]")) down();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") down();
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [selected]);

  /** A click on a print: picks it up, then turns it over and back. */
  const onPrintClick = (id: string) => {
    // A drag isn't a click.
    if (wasDrag.current) {
      wasDrag.current = false;
      return;
    }
    if (selected !== id) {
      toTop(id);
      setSelected(id);
      setFlipped(false);
    } else {
      setFlipped((f) => !f);
    }
  };

  const shuffle = () => {
    setShuffles((s) => s + 1);
    setMoved({});
    putDown();
  };

  const { cols, rows } = polaroidGrid(photos.length, landscape);
  // Prints a little bigger than their cells, so neighbours overlap like a pile.
  const w = size
    ? Math.min(
        (size.width / cols) * 1.1,
        ((size.height / rows) * 1.1) / POLAROID_RATIO,
      )
    : 0;
  const h = w * POLAROID_RATIO;
  /** Text size on the prints, in step with their width. */
  const fontSize = Math.max(9, w * 0.07);

  return (
    <div className="relative flex min-h-0 flex-1">
      <ul ref={ref} className="relative min-h-0 flex-1">
        {size &&
          photos.map((photo, i) => {
            const print = prints[i];
            const at = moved[photo.id] ?? print;
            const isSelected = selected === photo.id;
            const isFlipped = isSelected && flipped;
            const isDragging = dragging === photo.id;
            const lifted = isSelected || isDragging;
            const scale = isSelected
              ? POLAROID_LIFT_SCALE
              : isDragging
                ? 1.05
                : 1;
            // Keep the whole print on the table, at the size it's drawn.
            const halfW = Math.min((w * scale) / 2, size.width / 2);
            const halfH = Math.min((h * scale) / 2, size.height / 2);
            const x = clamp(at.x * size.width, halfW, size.width - halfW);
            const y = clamp(at.y * size.height, halfH, size.height - halfH);
            const shadow = lifted
              ? "shadow-[0_24px_40px_rgb(0_0_0/0.45)]"
              : "shadow-[0_6px_14px_rgb(0_0_0/0.35)]";
            const face =
              "absolute inset-0 flex flex-col rounded-[2px] transition-shadow duration-300 [backface-visibility:hidden]";
            return (
              <li
                key={photo.id}
                data-polaroid
                className="pointer-events-auto absolute top-0 left-0 touch-none select-none motion-reduce:transition-none"
                style={{
                  width: w,
                  height: h,
                  zIndex: isSelected
                    ? photos.length + 1
                    : order.indexOf(photo.id) + 1,
                  transform: `translate(${x - w / 2}px, ${y - h / 2}px) rotate(${
                    isSelected ? 0 : print.tilt
                  }deg) scale(${scale})`,
                  transition: isDragging
                    ? "none"
                    : "transform 450ms cubic-bezier(0.2, 0.9, 0.3, 1.1)",
                }}
                // Keep the slideshow from reading a drag as a swipe.
                onTouchStart={(e) => e.stopPropagation()}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  toTop(photo.id);
                  drag.current = {
                    id: photo.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    x: x / size.width,
                    y: y / size.height,
                    moved: false,
                  };
                  const onMove = (ev: PointerEvent) => {
                    const d = drag.current;
                    if (!d) return;
                    const dx = ev.clientX - d.startX;
                    const dy = ev.clientY - d.startY;
                    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
                    if (!d.moved) {
                      d.moved = true;
                      setDragging(d.id);
                    }
                    setMoved((m) => ({
                      ...m,
                      [d.id]: {
                        x: d.x + dx / size.width,
                        y: d.y + dy / size.height,
                      },
                    }));
                  };
                  const onUp = () => {
                    wasDrag.current = drag.current?.moved ?? false;
                    drag.current = null;
                    setDragging(null);
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                    window.removeEventListener("pointercancel", onUp);
                  };
                  window.addEventListener("pointermove", onMove);
                  window.addEventListener("pointerup", onUp);
                  window.addEventListener("pointercancel", onUp);
                }}
              >
                {/* Keyed by the shuffle, so every throw drops in again. */}
                <figure
                  key={shuffles}
                  className="polaroid-drop h-full w-full [perspective:1200px]"
                  style={
                    {
                      "--drop-delay": `${200 + i * 90}ms`,
                      "--drop-spin": `${print.tilt * 2}deg`,
                    } as React.CSSProperties
                  }
                >
                  {/* The card, turning over on its vertical axis. */}
                  <div
                    className="relative h-full w-full transition-transform duration-500 ease-out [transform-style:preserve-3d] motion-reduce:transition-none"
                    style={{
                      transform: isFlipped ? "rotateY(180deg)" : undefined,
                    }}
                  >
                    {/* Front: the photo, and the photographer's name once
                        it's picked up. */}
                    <div
                      inert={isFlipped}
                      className={`${face} ${shadow} p-[5%] pb-0`}
                      style={{ backgroundColor: polaroidCard(photo.color) }}
                    >
                      <button
                        type="button"
                        aria-label={
                          isSelected
                            ? `Show details of the photo by ${photo.author}`
                            : `Pick up photo${photo.alt ? `: ${photo.alt}` : ""}`
                        }
                        onClick={() => onPrintClick(photo.id)}
                        className="block aspect-square w-full flex-none cursor-pointer overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        style={
                          photo.color
                            ? { backgroundColor: photo.color }
                            : undefined
                        }
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          draggable={false}
                          src={sized(photo.url, 640)}
                          srcSet={WIDTHS.map(
                            (sw) => `${sized(photo.url, sw)} ${sw}w`,
                          ).join(", ")}
                          sizes={`${Math.ceil(w * POLAROID_LIFT_SCALE)}px`}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </button>
                      <figcaption
                        aria-hidden={!isSelected}
                        className={`flex min-h-0 flex-1 items-center justify-center truncate px-[4%] font-serif text-neutral-700 italic transition-opacity duration-300 ${
                          isSelected ? "opacity-100 delay-200" : "opacity-0"
                        }`}
                        style={{ fontSize }}
                      >
                        <span className="truncate">{photo.author}</span>
                      </figcaption>
                    </div>

                    {/* Back: the photo's details, written on the card. */}
                    <div
                      inert={!isFlipped}
                      onClick={() => onPrintClick(photo.id)}
                      className={`${face} ${shadow} cursor-pointer justify-between gap-[3%] p-[8%] text-left text-neutral-700 [transform:rotateY(180deg)]`}
                      style={{
                        backgroundColor: polaroidCard(photo.color),
                        fontSize: fontSize * 0.8,
                      }}
                    >
                      <div className="min-h-0 space-y-[0.6em] overflow-hidden">
                        <p className="font-serif text-[1.3em] leading-tight text-neutral-800 italic">
                          {photo.author}
                        </p>
                        {photo.alt && (
                          <p className="line-clamp-4 leading-snug first-letter:uppercase">
                            {photo.alt}
                          </p>
                        )}
                        <dl className="grid grid-cols-[auto_1fr] gap-x-[0.8em] gap-y-[0.2em] font-mono text-[0.85em]">
                          <dt className="text-neutral-500">size</dt>
                          <dd>
                            {photo.width} × {photo.height}
                          </dd>
                          <dt className="text-neutral-500">shape</dt>
                          <dd>
                            {photo.width > photo.height
                              ? "landscape"
                              : photo.width < photo.height
                                ? "portrait"
                                : "square"}
                          </dd>
                          {photo.color && (
                            <>
                              <dt className="text-neutral-500">colour</dt>
                              <dd className="flex items-center gap-[0.4em]">
                                <span
                                  className="inline-block h-[0.9em] w-[0.9em] rounded-full ring-1 ring-black/15"
                                  style={{ backgroundColor: photo.color }}
                                />
                                {photo.color}
                              </dd>
                            </>
                          )}
                        </dl>
                      </div>
                      <div className="flex flex-col gap-[0.3em] font-mono text-[0.85em]">
                        <a
                          href={photo.photoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          draggable={false}
                          onClick={(e) => e.stopPropagation()}
                          className="font-medium text-neutral-900 underline underline-offset-2 hover:text-black"
                        >
                          View on Unsplash →
                        </a>
                        <p onClick={(e) => e.stopPropagation()}>
                          <PhotoCredit
                            photo={photo}
                            linkClassName="underline-offset-2 hover:underline"
                          />
                        </p>
                      </div>
                    </div>
                  </div>
                </figure>
              </li>
            );
          })}
      </ul>
      <button
        type="button"
        onClick={shuffle}
        className="pointer-events-auto absolute bottom-0 left-0 z-[100] translate-y-[calc(100%+0.5rem)] font-mono text-xs text-white/70 underline-offset-2 drop-shadow hover:text-white hover:underline sm:text-sm"
      >
        ↻ shuffle
      </button>
    </div>
  );
}
