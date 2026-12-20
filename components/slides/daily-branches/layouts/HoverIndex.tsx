"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyPhoto } from "../photos";
import { PhotoCredit } from "../Credit";
import { clamp, useSize } from "../util";
import { usePhotoBackdrop } from "../backdrop";
import { usePreloadedPhotos } from "../preload";
import "./HoverIndex.css";

/** The preview card's shape (width / height). */
const CARD_ASPECT = 4 / 5;
/** Share of the way to its target the card moves each 60fps frame. */
const FOLLOW = 0.16;
/** Most the card tilts (degrees) when the pointer moves fast across. */
const MAX_TILT = 10;

/**
 * Layout 10: an index. The day's photos as a typographic list, one row each
 * (number, photographer, what's in it), in the style of portfolio sites'
 * project lists. Hovering a row brings its photo up in a card that trails the
 * pointer and tilts with its speed; moving between rows rolls the card's photos
 * up or down to the new one. Clicking a row fills the page's background with
 * its photo (again to clear it).
 *
 * Without hover (touch) the first tap on a row shows its photo, pinned at the
 * row's right, and a second tap picks it. Keyboard focus shows it there too.
 */
export default function HoverIndex({ photos }: { photos: DailyPhoto[] }) {
  const n = photos.length;
  const [areaRef, area] = useSize<HTMLDivElement>();
  const cardRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const { selectedId, toggle } = usePhotoBackdrop();
  /** The row showing its photo, or null. */
  const [active, setActive] = useState<number | null>(null);
  /** The last row shown, so the card keeps its photo while it closes. */
  const [shown, setShown] = useState(0);
  const [visible, setVisible] = useState(false);
  /** The kind of the last press, to tell a tap from a click. */
  const pressType = useRef("mouse");

  /** The card: where it's drawn and heading, and whether it follows the pointer. */
  const card = useRef({
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    tilt: 0,
    follow: true,
    placed: false,
  });

  const cardW = area
    ? clamp(Math.min(area.width * 0.26, area.height * 0.62 * CARD_ASPECT), 120, 340)
    : 0;
  const cardH = cardW / CARD_ASPECT;
  const rowH = area ? area.height / n : 0;
  const titleSize = clamp(rowH * 0.5, 14, 52);

  const { srcs, revealed, isReady } = usePreloadedPhotos(photos, cardW);

  const show = (i: number | null) => {
    setActive(i);
    if (i !== null) setShown(i);
  };

  /** Pins the card at the right of row i (touch and keyboard). */
  const anchorTo = (i: number) => {
    const row = rowRefs.current[i];
    const areaEl = areaRef.current;
    if (!row || !areaEl || !area) return;
    const a = areaEl.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    const c = card.current;
    c.follow = false;
    c.tx = area.width - cardW / 2 - 8;
    c.ty = clamp(r.top - a.top + r.height / 2, cardH / 2, area.height - cardH / 2);
    if (!c.placed) {
      c.x = c.tx;
      c.y = c.ty;
      c.placed = true;
    }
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

  // The card's frame loop: ease towards the target, tilting with the speed.
  useEffect(() => {
    if (!visible || !cardW) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      const frames60 = Math.min(50, now - (last ?? now)) / (1000 / 60);
      last = now;
      const c = card.current;
      const k = still ? 1 : 1 - (1 - FOLLOW) ** frames60;
      const dx = (c.tx - c.x) * k;
      c.x += dx;
      c.y += (c.ty - c.y) * k;
      const tiltTo = still ? 0 : clamp(dx * 0.6, -MAX_TILT, MAX_TILT);
      c.tilt += (tiltTo - c.tilt) * (1 - 0.8 ** frames60);
      if (cardRef.current)
        cardRef.current.style.transform = `translate3d(${c.x - cardW / 2}px, ${
          c.y - cardH / 2
        }px, 0) rotate(${c.tilt}deg)`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, cardW, cardH]);

  const current = photos[active ?? shown];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      <div
        ref={areaRef}
        className="relative min-h-0 flex-1"
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse" || !areaRef.current) return;
          const a = areaRef.current.getBoundingClientRect();
          const c = card.current;
          c.tx = e.clientX - a.left;
          c.ty = e.clientY - a.top;
          // Opening, or leaving a pinned card: start at the pointer.
          if (!c.follow || !c.placed || active === null) {
            c.x = c.tx;
            c.y = c.ty;
            c.follow = true;
            c.placed = true;
          }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") show(null);
        }}
      >
        <ol className="pointer-events-auto flex h-full flex-col" aria-label="Today's photos">
          {photos.map((photo, i) => {
            const isActive = active === i;
            const picked = selectedId === photo.id;
            return (
              <li
                key={photo.id}
                className="index-row min-h-0 flex-1 border-b border-white/15 first:border-t"
                style={{ animationDelay: `${i * 45}ms` }}
              >
                <button
                  ref={(el) => {
                    rowRefs.current[i] = el;
                  }}
                  type="button"
                  aria-pressed={picked}
                  aria-label={`Photo ${i + 1} of ${n}, by ${photo.author}${
                    photo.alt ? `: ${photo.alt}` : ""
                  }. Set as background`}
                  onPointerDown={(e) => {
                    pressType.current = e.pointerType;
                  }}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") show(i);
                  }}
                  onFocus={(e) => {
                    // Keyboard focus only (a click focuses too): pin the photo here.
                    if (!e.currentTarget.matches(":focus-visible")) return;
                    anchorTo(i);
                    show(i);
                  }}
                  onBlur={() => {
                    if (!card.current.follow) show(null);
                  }}
                  onClick={(e) => {
                    // Touch: the first tap shows the photo, the next picks it.
                    // (detail 0: a click from the keyboard.)
                    if (e.detail !== 0 && pressType.current !== "mouse" && active !== i) {
                      anchorTo(i);
                      show(i);
                      return;
                    }
                    toggle(photo);
                  }}
                  className={`group flex h-full w-full cursor-pointer items-center gap-4 text-left text-white transition-opacity duration-300 focus-visible:outline-none sm:gap-6 ${
                    active !== null && !isActive ? "opacity-35" : "opacity-100"
                  }`}
                >
                  <span className="w-[3ch] shrink-0 font-mono text-xs text-white/55 tabular-nums sm:text-sm">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span
                    className={`index-title min-w-0 flex-1 truncate font-medium tracking-tight underline-offset-4 group-focus-visible:underline ${
                      isActive ? "translate-x-3" : ""
                    } ${picked ? "italic" : ""}`}
                    style={{ fontSize: titleSize, lineHeight: 1.05 }}
                  >
                    {photo.author}
                  </span>
                  <span className="hidden max-w-[38%] min-w-0 truncate text-sm text-white/60 first-letter:uppercase md:block">
                    {photo.alt ?? ""}
                  </span>
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/50"
                    style={{
                      backgroundColor: picked ? "#fff" : (photo.color ?? "transparent"),
                    }}
                    aria-hidden
                  />
                </button>
              </li>
            );
          })}
        </ol>

        {/* The preview card. Its photos are stacked in a column; the column
            rolls so the one for the row under the pointer shows. */}
        {area && (
          <div
            ref={cardRef}
            className="pointer-events-none absolute top-0 left-0 z-20 will-change-transform"
            style={{ width: cardW, height: cardH }}
            aria-hidden
          >
            <div
              className={`index-card h-full w-full overflow-hidden rounded-md shadow-2xl ${
                active !== null ? "index-card-open" : ""
              } ${revealed ? "" : "animate-pulse"}`}
              style={{ backgroundColor: current.color ?? "#222" }}
            >
              <div
                className="index-strip"
                style={{ transform: `translateY(${-shown * cardH}px)` }}
              >
                {photos.map((photo, i) => (
                  <div
                    key={photo.id}
                    className="relative overflow-hidden"
                    style={{ height: cardH, backgroundColor: photo.color ?? undefined }}
                  >
                    {isReady(i) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        draggable={false}
                        src={srcs[i]}
                        decoding="async"
                        alt=""
                        className={`index-photo h-full w-full object-cover ${
                          i === shown ? "index-photo-on" : ""
                        }`}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* The row showing (or the last shown): the photographer's credit, linked. */}
      <p
        className="truncate font-mono text-xs text-white/80 drop-shadow sm:text-sm"
        aria-live="polite"
      >
        <span className="text-white/55">{`${String((active ?? shown) + 1).padStart(2, "0")} `}</span>
        <PhotoCredit
          photo={current}
          linkClassName="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
        />
        <span className="text-white/50 [@media(hover:none)]:hidden">
          {" · hover a name, click to set the background"}
        </span>
        <span className="text-white/50 [@media(hover:hover)]:hidden">
          {" · tap a name, tap again to set the background"}
        </span>
      </p>
    </div>
  );
}
