"use client";

import { useEffect, useState } from "react";
import {
  type UnderscorePosition,
  useUnderscore,
} from "@/components/slideshow/Underscore";
import Accordion from "./layouts/Accordion";
import Arc from "./layouts/Arc";
import Canvas from "./layouts/Canvas";
import Bubbles from "./layouts/Bubbles";
import Channel from "./layouts/Channel";
import Conveyor from "./layouts/Conveyor";
import CoverFlow from "./layouts/CoverFlow";
import Flipbook from "./layouts/Flipbook";
import Grid from "./layouts/Grid";
import HoverIndex from "./layouts/HoverIndex";
import Masonry from "./layouts/Masonry";
import Polaroids from "./layouts/Polaroids";
import Spotlight from "./layouts/Spotlight";
import { DAILY_URL, type DailyPhotos, PLACEHOLDERS } from "./photos";
import { GRID } from "./Tile";
import { type Layout, LayoutInfo } from "./LayoutInfo";

/**
 * How the slide lays out the photos, chosen by the wordmark's underscore position
 * (see components/slideshow/Underscore). Positions not listed use "grid" until they get their own.
 */
const LAYOUTS: Partial<Record<UnderscorePosition, Layout>> = {
  dusk: "grid", // 0: _randombranch
  ocean: "accordion", // 1: r_andombranch
  forest: "masonry", // 2: ra_ndombranch
  ember: "conveyor", // 3: ran_dombranch
  aurora: "bubbles", // 4: rand_ombranch
  candy: "polaroids", // 5: rando_mbranch
  citrus: "flipbook", // 6: random_branch
  grape: "channel", // 7: randomb_ranch
  "rose-gold": "coverflow", // 8: randombr_anch
  electric: "canvas", // 9: randombra_nch
  "sunset-sea": "index", // 10: randombran_ch
  "berry-mint": "arc", // 11: randombranc_h
  steel: "spotlight", // 12: randombranch_
};

/**
 * Today's branch photos from Unsplash, filling the slide. The layout follows the
 * wordmark's underscore position (LAYOUTS); orientation varies, so tiles crop to
 * cover where the layout doesn't follow each photo's shape.
 */
export default function DailyBranches() {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "ready"; daily: DailyPhotos }
    | { status: "error" }
  >({ status: "loading" });
  const { position } = useUnderscore();
  const layout: Layout = (position && LAYOUTS[position]) ?? "grid";

  useEffect(() => {
    const controller = new AbortController();
    fetch(DAILY_URL, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`${res.status}`);
        return res.json() as Promise<DailyPhotos>;
      })
      .then((daily) =>
        setState(
          daily.photos?.length
            ? { status: "ready", daily }
            : { status: "error" },
        ),
      )
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, []);

  return (
    // The shader's wordmark sits in the top-left on this slide (CORNER in
    // components/beacon/layout.ts: 4% margin + 7% type, of the viewport height), so the
    // gallery starts below it and shares its left margin.
    <div className="flex h-full w-full flex-col gap-2 pt-[13dvh] pr-16 pb-[4dvh] pl-[4dvh] text-white sm:gap-3 sm:pr-24">
      {/* Above the gallery, so the layout's card (LayoutInfo) opens over it.
          The shadow is on the text, not the header: a filter here would stop
          the card's backdrop blur from reaching the photos behind. */}
      <header className="relative z-30 flex items-baseline justify-between gap-4 text-xs sm:text-sm">
        <h2 className="sr-only">Today&apos;s branches</h2>
        <p className="truncate font-mono text-white/80 drop-shadow">
          {state.status === "ready" && state.daily.query
            ? `> ${state.daily.query}`
            : "\u00a0"}
        </p>
        {/* The layout picked by the underscore position (LAYOUTS); hover or
            click it for what it is and where it comes from. */}
        {state.status === "ready" ? (
          <LayoutInfo layout={layout} />
        ) : (
          <p className="shrink-0 font-mono">{"\u00a0"}</p>
        )}
      </header>

      {state.status === "error" ? (
        <div className="flex flex-1 items-center justify-center">
          <p className="text-white/80 drop-shadow">
            Today&apos;s photos aren&apos;t in yet.
          </p>
        </div>
      ) : state.status === "loading" ? (
        <ul className={GRID} aria-busy>
          {Array.from({ length: PLACEHOLDERS }, (_, i) => (
            <li key={i} className="animate-pulse rounded-lg bg-white/10" />
          ))}
        </ul>
      ) : layout === "accordion" ? (
        <Accordion photos={state.daily.photos} />
      ) : layout === "bubbles" ? (
        <Bubbles photos={state.daily.photos} />
      ) : layout === "conveyor" ? (
        <Conveyor photos={state.daily.photos} />
      ) : layout === "spotlight" ? (
        <Spotlight photos={state.daily.photos} />
      ) : layout === "arc" ? (
        <Arc photos={state.daily.photos} />
      ) : layout === "index" ? (
        <HoverIndex photos={state.daily.photos} />
      ) : layout === "canvas" ? (
        <Canvas photos={state.daily.photos} />
      ) : layout === "coverflow" ? (
        <CoverFlow photos={state.daily.photos} />
      ) : layout === "channel" ? (
        <Channel photos={state.daily.photos} />
      ) : layout === "flipbook" ? (
        <Flipbook photos={state.daily.photos} />
      ) : layout === "polaroids" ? (
        <Polaroids photos={state.daily.photos} date={state.daily.date} />
      ) : layout === "masonry" ? (
        <Masonry photos={state.daily.photos} />
      ) : (
        <Grid photos={state.daily.photos} />
      )}
    </div>
  );
}
