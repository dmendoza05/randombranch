"use client";

import { useState } from "react";
import { type DailyPhoto, sized, UNSPLASH_URL, WIDTHS } from "./photos";

/** The grid layout's list, also used for the loading placeholders. */
export const GRID =
  "grid min-h-0 flex-1 grid-cols-2 grid-rows-5 gap-2 sm:gap-3 md:grid-cols-5 md:grid-rows-2";

/**
 * When the photographer credit shows: on hover/focus (always on touch screens),
 * always, or never.
 */
type Credit = "hover" | "always" | "never";
const CREDIT_CLASS: Record<Credit, string> = {
  hover:
    "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100",
  always: "opacity-100",
  never: "opacity-0",
};

export function Tile({
  photo,
  sizes,
  credit = "hover",
  onOpen,
}: {
  photo: DailyPhoto;
  /** The img sizes attribute: how wide the tile is drawn. */
  sizes: string;
  credit?: Credit;
  /** Runs before the link opens; call preventDefault to keep it from opening. */
  onOpen?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <figure
      className="group pointer-events-auto relative h-full overflow-hidden rounded-lg bg-white/10 shadow-lg"
      style={photo.color ? { backgroundColor: photo.color } : undefined}
    >
      <a
        href={photo.photoUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onOpen}
        className="block h-full w-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
      >
        {/* Unsplash serves and resizes its own photos (its API terms require
            hotlinking), and a static export has no image optimizer. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          draggable={false}
          src={sized(photo.url, 960)}
          srcSet={WIDTHS.map((w) => `${sized(photo.url, w)} ${w}w`).join(", ")}
          sizes={sizes}
          width={photo.width}
          height={photo.height}
          alt={photo.alt ?? `Photo by ${photo.author}`}
          onLoad={() => setLoaded(true)}
          className={`h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
      </a>
      {/* Required credit, shown as `credit` says. */}
      <figcaption
        className={`pointer-events-none absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black/70 to-transparent px-2.5 pt-6 pb-2 text-xs text-white transition-opacity ${CREDIT_CLASS[credit]}`}
      >
        <a
          href={photo.authorUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="pointer-events-auto font-medium underline-offset-2 hover:underline"
        >
          {photo.author}
        </a>
        <span className="text-white/70"> on </span>
        <a
          href={UNSPLASH_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="pointer-events-auto underline-offset-2 hover:underline"
        >
          Unsplash
        </a>
      </figcaption>
    </figure>
  );
}

export function UnsplashCredit() {
  return (
    <a
      href={UNSPLASH_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="pointer-events-auto shrink-0 font-mono text-white/70 underline-offset-2 hover:text-white hover:underline"
    >
      Photos from Unsplash
    </a>
  );
}
