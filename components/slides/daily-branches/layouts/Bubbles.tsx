"use client";

import { useEffect, useState } from "react";
import { type DailyPhoto, sized, WIDTHS, BACKDROP_WIDTHS } from "../photos";
import { UnsplashCredit } from "../Tile";
import { useBackdrop } from "@/components/slideshow/Backdrop";
import "./Bubbles.css";

/** Glassy bubble: a highlight up and to the left, and a bright rim. */
const BUBBLE_SHEEN = [
  "radial-gradient(circle at 32% 26%, rgb(255 255 255 / 0.6), rgb(255 255 255 / 0) 30%)",
  "radial-gradient(circle at 50% 50%, rgb(255 255 255 / 0) 62%, rgb(255 255 255 / 0.28) 100%)",
].join(", ");

/**
 * Layout 4: a row of bubbles (wrapping on narrow screens), each a whole photo
 * squeezed to fit its circle. Hovering or focusing a bubble fills the slide's
 * background with its photo; clicking one keeps it there until it's clicked again.
 * The photo on show carries its credit.
 */
export default function Bubbles({ photos }: { photos: DailyPhoto[] }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const activeId = hovered ?? selected;
  const active = photos.find((p) => p.id === activeId);
  // The photo fills the page's background, drawn behind the wordmark (Backdrop).
  const { setPhoto } = useBackdrop();
  useEffect(() => {
    setPhoto(
      active
        ? {
            id: active.id,
            src: sized(active.url, 1920),
            srcSet: BACKDROP_WIDTHS.map(
              (w) => `${sized(active.url, w)} ${w}w`,
            ).join(", "),
            color: active.color,
          }
        : null,
    );
  }, [active, setPhoto]);
  useEffect(() => () => setPhoto(null), [setPhoto]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ul
        className="flex min-h-0 flex-1 flex-wrap content-end items-center justify-center gap-3 pb-[6dvh] sm:gap-4"
        onPointerLeave={() => setHovered(null)}
      >
        {photos.map((photo, i) => (
          <li
            key={photo.id}
            className="bubble-float"
            style={{ animationDelay: `${-i * 0.7}s` }}
          >
            <button
              type="button"
              aria-pressed={selected === photo.id}
              aria-label={`Photo by ${photo.author}${photo.alt ? `: ${photo.alt}` : ""}`}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") setHovered(photo.id);
              }}
              onFocus={() => setHovered(photo.id)}
              onBlur={() => setHovered(null)}
              onClick={() =>
                setSelected((s) => (s === photo.id ? null : photo.id))
              }
              className={`pointer-events-auto relative block aspect-square w-[16vw] overflow-hidden rounded-full shadow-xl ring-white/50 transition duration-300 ease-out hover:scale-110 focus-visible:scale-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white motion-reduce:transition-none sm:w-[11vw] md:w-[min(6vw,15dvh)] ${
                selected === photo.id ? "scale-110 ring-2" : "ring-1"
              }`}
              style={photo.color ? { backgroundColor: photo.color } : undefined}
            >
              {/* The whole photo, stretched or squeezed to the circle. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                draggable={false}
                src={sized(photo.url, 400)}
                srcSet={WIDTHS.slice(0, 2)
                  .map((w) => `${sized(photo.url, w)} ${w}w`)
                  .join(", ")}
                sizes="(min-width: 768px) 6vw, 16vw"
                alt=""
                className="h-full w-full object-fill"
              />
              <span
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{ backgroundImage: BUBBLE_SHEEN }}
              />
            </button>
          </li>
        ))}
      </ul>

      {/* Required credit for the photo in the background, on the same row as
          the Unsplash credit (this layout draws the footer itself). */}
      <footer className="flex items-baseline justify-between gap-4 text-xs drop-shadow sm:text-sm">
        <p
          className={`min-w-0 truncate font-mono text-white/80 transition-opacity ${
            active ? "opacity-100" : "opacity-0"
          }`}
          aria-live="polite"
        >
          {active ? (
            <>
              <a
                href={active.photoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
              >
                Photo
              </a>{" "}
              by{" "}
              <a
                href={active.authorUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
              >
                {active.author}
              </a>
            </>
          ) : (
            "\u00a0"
          )}
        </p>
        <UnsplashCredit />
      </footer>
    </div>
  );
}
