"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { type UnderscorePosition, useUnderscore } from "./Underscore";

// Mirrors DailyPhotos in worker/unsplash.ts, which the cron job writes once a day.
// (The worker has its own tsconfig, so the type can't be imported from there.)
type DailyPhoto = {
  id: string;
  url: string;
  width: number;
  height: number;
  color: string | null;
  alt: string | null;
  photoUrl: string;
  author: string;
  authorUrl: string;
};
type DailyPhotos = { date: string; query?: string; photos: DailyPhoto[] };

const DAILY_URL = "/images/unsplash/daily.json";
const UNSPLASH_URL =
  "https://unsplash.com/?utm_source=randombranch&utm_medium=referral";
/** Widths offered to the browser; Unsplash's CDN resizes on request. */
const WIDTHS = [400, 640, 960, 1280];
/** Tiles shown while the list loads. */
const PLACEHOLDERS = 10;

/** The same photo at width w. Keeps Unsplash's own params (ixid etc.), as they ask. */
function sized(url: string, w: number) {
  const u = new URL(url);
  u.searchParams.set("w", String(w));
  u.searchParams.set("fm", "auto");
  u.searchParams.set("q", "75");
  return u.toString();
}

/**
 * How the slide lays out the photos, chosen by the wordmark's underscore position
 * (see ./Underscore). Positions not listed use "grid" until they get their own.
 */
type Layout = "grid" | "accordion" | "masonry" | "conveyor";
const LAYOUTS: Partial<Record<UnderscorePosition, Layout>> = {
  dusk: "grid", // 0: _randombranch
  ocean: "accordion", // 1: r_andombranch
  forest: "masonry", // 2: ra_ndombranch
  ember: "conveyor", // 3: ran_dombranch
};

const GRID =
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

function Tile({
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

/** Layout 0: an even grid, 5×2 on wide screens and 2×5 on narrow ones. */
function Grid({ photos }: { photos: DailyPhoto[] }) {
  return (
    <ul className={GRID}>
      {photos.map((photo) => (
        <li key={photo.id} className="min-h-0">
          <Tile photo={photo} sizes="(min-width: 768px) 20vw, 50vw" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Layout 1: an accordion of strips, side by side on wide screens and stacked on
 * narrow ones. One strip is open at a time: the one under the mouse or keyboard
 * focus. On touch screens the first tap opens a strip and the next opens the photo.
 */
function Accordion({ photos }: { photos: DailyPhoto[] }) {
  const [open, setOpen] = useState(0);
  return (
    <ul className="flex min-h-0 flex-1 flex-col gap-1.5 sm:gap-2 md:flex-row">
      {photos.map((photo, i) => (
        <li
          key={photo.id}
          className={`min-h-0 min-w-0 basis-0 transition-[flex-grow] duration-500 ease-out motion-reduce:transition-none ${
            i === open ? "grow-[8]" : "grow"
          }`}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setOpen(i);
          }}
          onFocus={(e) => {
            if (e.target.matches(":focus-visible")) setOpen(i);
          }}
        >
          <Tile
            photo={photo}
            sizes="(min-width: 768px) 60vw, 100vw"
            credit={i === open ? "always" : "never"}
            onOpen={(e) => {
              if (i !== open) {
                e.preventDefault();
                setOpen(i);
              }
            }}
          />
        </li>
      ))}
    </ul>
  );
}

/** Gap between masonry tiles, px. */
const MASONRY_GAP = 10;
/** Narrowest masonry column worth drawing, px. */
const MIN_COLUMN = 90;

type MasonryPlan = { columns: DailyPhoto[][]; columnWidth: number };

/**
 * Splits photos into columns that fill a width × height box. Each column is the
 * box's height, so its photos are stretched or squeezed to fit, and drawn with
 * object-cover; the plan picks the column count whose worst column needs the
 * least of that, so photos keep close to their own shapes (portrait tall,
 * landscape wide). Photos go tallest first into the shortest column, then each
 * column keeps the list's order.
 */
function planMasonry(
  photos: DailyPhoto[],
  width: number,
  height: number,
): MasonryPlan {
  let best: (MasonryPlan & { misfit: number }) | null = null;
  const order = photos
    .map((photo, i) => ({ photo, i, ratio: photo.height / photo.width }))
    .sort((a, b) => b.ratio - a.ratio);

  for (let count = 1; count <= Math.min(6, photos.length); count++) {
    const columnWidth = (width - MASONRY_GAP * (count - 1)) / count;
    if (count > 1 && columnWidth < MIN_COLUMN) break;

    const cols = Array.from({ length: count }, () => ({
      items: [] as typeof order,
      height: -MASONRY_GAP,
    }));
    for (const item of order) {
      const col = cols.reduce((a, b) => (b.height < a.height ? b : a));
      col.items.push(item);
      col.height += item.ratio * columnWidth + MASONRY_GAP;
    }

    // How far the worst column is scaled to fill the height: 1 = exact fit.
    let misfit = 1;
    for (const col of cols) {
      if (!col.items.length) continue;
      const gaps = MASONRY_GAP * (col.items.length - 1);
      const natural = col.height - gaps;
      const scale = (height - gaps) / natural;
      misfit = Math.max(misfit, scale, 1 / scale);
    }

    if (!best || misfit < best.misfit) {
      best = {
        misfit,
        columnWidth,
        columns: cols
          .filter((c) => c.items.length)
          .map((c) => c.items.sort((a, b) => a.i - b.i).map((it) => it.photo)),
      };
    }
  }
  return best ?? { columns: [photos], columnWidth: width };
}

/** The element's content size, kept up to date; null until measured. */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((s) =>
        s?.width === width && s.height === height ? s : { width, height },
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/**
 * Layout 2: masonry. Columns of photos at close to their own aspect ratios, sized
 * so the whole set fills the slide (see planMasonry).
 */
function Masonry({ photos }: { photos: DailyPhoto[] }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const plan = size && planMasonry(photos, size.width, size.height);
  return (
    <div ref={ref} className="flex min-h-0 flex-1" style={{ gap: MASONRY_GAP }}>
      {plan?.columns.map((column, c) => (
        <ul
          key={c}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          style={{ gap: MASONRY_GAP }}
        >
          {column.map((photo) => (
            // Heights share the column in proportion to each photo's own height
            // at the column's width, so each tile keeps close to its photo's shape.
            <li
              key={photo.id}
              className="min-h-0 basis-0"
              style={{ flexGrow: photo.height / photo.width }}
            >
              <Tile photo={photo} sizes={`${Math.ceil(plan.columnWidth)}px`} />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

/** Seconds for one loop of a conveyor lane. */
const CONVEYOR_SECONDS = 70;

/**
 * Layout 3: two conveyor belts looping in opposite directions: columns moving up
 * and down when the screen is wider than tall, rows moving sideways when it's
 * taller. Each photo keeps its own shape. A lane stops while a photo in it is
 * hovered or focused, so it can be clicked. The animation lives in globals.css
 * (.conveyor).
 */
function Conveyor({ photos }: { photos: DailyPhoto[] }) {
  const lanes = [
    photos.filter((_, i) => i % 2 === 0),
    photos.filter((_, i) => i % 2 === 1),
  ];
  return (
    <div className="flex min-h-0 flex-1 gap-2 portrait:flex-col sm:gap-3">
      {lanes.map((lane, l) => (
        <div
          key={l}
          className="conveyor-lane min-h-0 min-w-0 flex-1 overflow-hidden motion-reduce:overflow-auto"
        >
          <ul
            className={`conveyor flex landscape:w-full landscape:flex-col portrait:h-full portrait:w-max ${
              l === 1 ? "conveyor-reverse" : ""
            }`}
            style={
              {
                "--conveyor-duration": `${CONVEYOR_SECONDS}s`,
              } as React.CSSProperties
            }
          >
            {/* The second copy is for the seamless loop only: hidden from
                assistive tech and the tab order. */}
            {[0, 1].map((copy) =>
              lane.map((photo) => (
                <li
                  key={`${copy}-${photo.id}`}
                  aria-hidden={copy === 1 || undefined}
                  inert={copy === 1}
                  className="shrink-0 landscape:mb-2 landscape:w-full portrait:mr-2 portrait:h-full sm:landscape:mb-3 sm:portrait:mr-3"
                  style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
                >
                  <Tile
                    photo={photo}
                    sizes="(orientation: landscape) 50vw, 60vw"
                  />
                </li>
              )),
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}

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
    // DistantBeacon.tsx: 4% margin + 7% type, of the viewport height), so the
    // gallery starts below it and shares its left margin.
    <div className="flex h-full w-full flex-col gap-2 pt-[13dvh] pr-16 pb-[4dvh] pl-[4dvh] text-white sm:gap-3 sm:pr-24">
      <header className="flex items-baseline justify-between gap-4 text-xs drop-shadow sm:text-sm">
        <h2 className="sr-only">Today&apos;s branches</h2>
        <p className="truncate font-mono text-white/80">
          {state.status === "ready" && state.daily.query
            ? `> ${state.daily.query}`
            : "\u00a0"}
        </p>
        {/* The layout picked by the underscore position (LAYOUTS). */}
        <p className="shrink-0 font-mono text-white/70">
          {state.status === "ready" ? layout : "\u00a0"}
        </p>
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
      ) : layout === "conveyor" ? (
        <Conveyor photos={state.daily.photos} />
      ) : layout === "masonry" ? (
        <Masonry photos={state.daily.photos} />
      ) : (
        <Grid photos={state.daily.photos} />
      )}

      <footer className="flex justify-end text-xs drop-shadow sm:text-sm">
        <a
          href={UNSPLASH_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="pointer-events-auto font-mono text-white/70 underline-offset-2 hover:text-white hover:underline"
        >
          Photos from Unsplash
        </a>
      </footer>
    </div>
  );
}
