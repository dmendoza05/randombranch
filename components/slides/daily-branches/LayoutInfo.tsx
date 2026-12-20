"use client";

import { useEffect, useId, useRef, useState } from "react";
import "./LayoutInfo.css";

/**
 * What each layout does, and where it comes from: shown when the layout's name
 * in the slide's header is hovered or clicked (LayoutInfo). Every layout needs
 * an entry: DailyBranches takes its list of layouts from here.
 */
export const LAYOUT_INFO = {
  grid: {
    title: "Grid",
    what: "The day's photos in an even grid, five across on wide screens. Click one to fill the page with it.",
    origin:
      "The grid systems of Swiss design, as set out by Josef Müller-Brockmann in Grid Systems in Graphic Design (1981), and the photo grid every gallery app starts from.",
  },
  accordion: {
    title: "Accordion",
    what: "Strips side by side; the one under the pointer opens wide while the rest fold away. Click the open strip to fill the page with it.",
    origin:
      "The accordion, a long-standing interface pattern named after the instrument's folding bellows, in the horizontal \u201cimage accordion\u201d form found on many portfolio and travel sites.",
  },
  masonry: {
    title: "Masonry",
    what: "Columns of photos, each close to its own shape, packed to fill the slide like bricks in a wall.",
    origin:
      "Named after David DeSandro's Masonry JavaScript library (2010), and made famous by Pinterest's feed.",
  },
  conveyor: {
    title: "Conveyor",
    what: "Lanes of photos looping endlessly, each the opposite way to its neighbours. A lane stops while you hover it, so you can pick a photo.",
    origin:
      "The endless marquees and tickers of studio and agency sites, with lanes running against each other like belts in a factory.",
  },
  bubbles: {
    title: "Bubbles",
    what: "A row of round photos. Hover one to preview it across the whole page; click to keep it there.",
    origin:
      "Round thumbnails like the story rings of Instagram, with the full-page preview on hover that fashion and lookbook sites use.",
  },
  polaroids: {
    title: "Polaroids",
    what: "Instant prints scattered on a table. Drag them around, pick one up to see who took it, click again to flip it over.",
    origin:
      "Polaroid instant film, invented by Edwin Land; the white-framed print that develops in your hand came with the SX-70 in 1972.",
  },
  flipbook: {
    title: "Flipbook",
    what: "One frame holding every photo: move across it (or drag) to flip through them, each turning strip by strip.",
    origin:
      "The flip book, or kineograph, patented by John Barnes Linnett in 1868; the strip-by-strip turn borrows from lenticular prints.",
  },
  channel: {
    title: "Channel",
    what: "An old CRT TV where each photo is a channel, with scanlines and static between them. Left alone, it surfs.",
    origin:
      "Channel surfing on a tube television: the scanlines, phosphor glow and static that retro-styled portfolio sites bring back.",
  },
  coverflow: {
    title: "Cover Flow",
    what: "The photos in a row, the middle one facing you and the rest turned away either side, each reflected below. Drag or click to flip through.",
    origin:
      "Cover Flow, conceived by artist Andrew Coulter Enright and first built by Jonathan del Strother; Apple bought it in 2006 and put it in iTunes, the iPod and the Finder.",
  },
  canvas: {
    title: "Infinite canvas",
    what: "A wall of photos that goes on forever in every direction. Drag it and it glides on, leaning with the speed.",
    origin:
      "The infinite canvas of design tools like Figma and Miro, turned into a gallery by agency and portfolio sites featured on Awwwards.",
  },
  index: {
    title: "Index",
    what: "The photos as a list of names. Hover one and its photo appears by the pointer, rolling to the next as you move down.",
    origin:
      "The hover-reveal project index of portfolio and gallery sites on Awwwards, such as Burrow's artist list for Coulisse Gallery: words first, pictures on demand.",
  },
  arc: {
    title: "Arc",
    what: "The photos round the top of a big wheel. Turn it by dragging, and what's in the photo at the top shows above.",
    origin:
      "The wheel carousels of Awwwards portfolios and product showcases; a ring of pictures turning into place, like Kodak's Carousel slide projector (1961).",
  },
  spotlight: {
    title: "Spotlight",
    what: "One photo large, the rest in a row below. Click one and it grows into the large spot while the other shrinks back into the row.",
    origin:
      "Shared-element transitions, brought in by Google's Material Design in 2014 and now on the web through the View Transitions API.",
  },
} as const;

export type Layout = keyof typeof LAYOUT_INFO;

/**
 * The layout's name, which opens a short card about it: what it does and where
 * it comes from. Hovering opens the card while the pointer is over the name or
 * card; clicking keeps it open until clicked again, Escape, or a click elsewhere.
 */
export function LayoutInfo({ layout }: { layout: Layout }) {
  const info = LAYOUT_INFO[layout];
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const open = hovered || pinned;
  const rootRef = useRef<HTMLDivElement>(null);
  const cardId = useId();

  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPinned(false);
    };
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setPinned(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [pinned]);

  return (
    <div
      ref={rootRef}
      className="pointer-events-auto relative shrink-0"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setHovered(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={cardId}
        onClick={() => setPinned((p) => !p)}
        className="flex cursor-help items-center gap-1.5 font-mono drop-shadow text-white/70 underline decoration-white/30 decoration-dotted underline-offset-4 transition-colors hover:text-white focus-visible:text-white focus-visible:outline-none aria-expanded:text-white"
      >
        {layout}
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden>
          <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M8 7.2v3.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="5" r="0.9" fill="currentColor" />
        </svg>
      </button>

      {/* The card: below the name, lined up with its right edge. A small gap
          bridge (pt-2) keeps the hover going from the name onto the card. */}
      <div
        id={cardId}
        role="region"
        aria-label={`About the ${info.title} layout`}
        hidden={!open}
        className="layout-info absolute top-full right-0 z-40 w-[min(20rem,calc(100vw-2rem))] pt-2"
      >
        <div className="rounded-xl bg-black/75 p-4 text-left text-white shadow-2xl ring-1 ring-white/15 backdrop-blur-md">
          <p className="text-base font-medium tracking-tight">{info.title}</p>
          <p className="mt-1.5 text-sm leading-snug text-white/85">{info.what}</p>
          <p className="mt-3 font-mono text-[10px] tracking-wider text-white/50 uppercase">
            Inspired by
          </p>
          <p className="mt-1 text-sm leading-snug text-white/75">{info.origin}</p>
        </div>
      </div>
    </div>
  );
}
