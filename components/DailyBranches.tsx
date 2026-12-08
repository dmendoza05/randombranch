"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ShaderInstance } from "shaders/js";
import { useBackdrop } from "./Backdrop";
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
type Layout =
  | "grid"
  | "accordion"
  | "masonry"
  | "conveyor"
  | "bubbles"
  | "polaroids"
  | "flipbook"
  | "channel";
const LAYOUTS: Partial<Record<UnderscorePosition, Layout>> = {
  dusk: "grid", // 0: _randombranch
  ocean: "accordion", // 1: r_andombranch
  forest: "masonry", // 2: ra_ndombranch
  ember: "conveyor", // 3: ran_dombranch
  aurora: "bubbles", // 4: rand_ombranch
  candy: "polaroids", // 5: rando_mbranch
  citrus: "flipbook", // 6: random_branch
  grape: "channel", // 7: randomb_ranch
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

/** Conveyor lanes: columns on wide screens, rows on tall ones. */
const CONVEYOR_LANES = 3;
/** Seconds for one loop of a conveyor lane. */
const CONVEYOR_SECONDS = 70;

/**
 * Layout 3: CONVEYOR_LANES conveyor belts looping, each the opposite way to its
 * neighbours: columns moving up and down when the screen is wider than tall, rows
 * moving sideways when it's taller. Each photo keeps its own shape. A lane stops while a photo in it is
 * hovered or focused, so it can be clicked. The animation lives in globals.css
 * (.conveyor).
 */
function Conveyor({ photos }: { photos: DailyPhoto[] }) {
  const lanes = Array.from({ length: CONVEYOR_LANES }, (_, l) =>
    photos.filter((_, i) => i % CONVEYOR_LANES === l),
  );
  return (
    <div className="flex min-h-0 flex-1 gap-2 portrait:flex-col sm:gap-3">
      {lanes.map((lane, l) => (
        <div
          key={l}
          className="conveyor-lane min-h-0 min-w-0 flex-1 overflow-hidden motion-reduce:overflow-auto"
        >
          <ul
            className={`conveyor flex landscape:w-full landscape:flex-col portrait:h-full portrait:w-max ${
              l % 2 === 1 ? "conveyor-reverse" : ""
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
                    sizes="(orientation: landscape) 34vw, 60vw"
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

/** Widths offered for a photo that fills the slide. */
const BACKDROP_WIDTHS = [960, 1280, 1920, 2560];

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
function Bubbles({ photos }: { photos: DailyPhoto[] }) {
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
/** Movement (px) before a press on a print counts as a drag, not a click. */
const DRAG_THRESHOLD = 5;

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

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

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
 * again. Escape or a click elsewhere puts it down. "Shuffle" throws them again.
 * The scatter is seeded by the day, so everyone sees the same table.
 */
function Polaroids({ photos, date }: { photos: DailyPhoto[]; date: string }) {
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
                        <a
                          href={photo.authorUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          draggable={false}
                          onClick={(e) => e.stopPropagation()}
                          className="underline-offset-2 hover:underline"
                        >
                          More by {photo.author}
                        </a>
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

/** Strips the frame is cut into while one photo turns into the next. */
const FLIP_STRIPS = 12;
/**
 * The point (0–1) between two photos at which each strip turns: the even strips
 * sweep across first, then the odd ones, like a lenticular print.
 */
const STRIP_TURN = Array.from(
  { length: FLIP_STRIPS },
  (_, k) =>
    ((k % 2) * (FLIP_STRIPS / 2) + Math.floor(k / 2) + 0.5) / FLIP_STRIPS,
);
/** Milliseconds for the flip through every photo and back, when the slide shows. */
const FLIP_INTRO_MS = 6000;
/** Milliseconds for one page turn from the buttons or arrow keys. */
const FLIP_TURN_MS = 450;

/**
 * The angle of the strips for each turn of the page, in CSS gradient degrees
 * (90 = vertical strips sweeping left to right), taken in turn so neighbouring
 * pages turn differently: vertical, diagonal, horizontal, the other diagonal.
 */
const STRIP_ANGLES = [90, 135, 180, 45, 110, 160];

/**
 * A CSS mask that shows only the strips that have turned at point t (0–1), for
 * the turn from photo `page` to the next.
 */
function stripMask(t: number, page: number) {
  const stops = STRIP_TURN.map((turn, k) => {
    const color = t >= turn ? "#000" : "transparent";
    return `${color} ${(k / FLIP_STRIPS) * 100}% ${((k + 1) / FLIP_STRIPS) * 100}%`;
  });
  const angle = STRIP_ANGLES[page % STRIP_ANGLES.length];
  return `linear-gradient(${angle}deg, ${stops.join(", ")})`;
}

/**
 * Layout 6: a flipbook. One frame holds every photo; moving the pointer across the
 * slide flips through them (each tenth of the width is a photo), dragging does on
 * touch screens, and ←/→ (or the prev/next buttons on small and touch screens)
 * turn a page at a time. Between two photos the
 * frame turns strip by strip (STRIP_TURN). A bar of the photos' colours tracks the
 * place, and clicking the frame opens the photo on show. When the slide first
 * shows, the book flips through once on its own.
 */
function Flipbook({ photos }: { photos: DailyPhoto[] }) {
  const n = photos.length;
  const rootRef = useRef<HTMLDivElement>(null);
  const [areaRef, area] = useSize<HTMLDivElement>();
  /** The place in the book: 2.5 is halfway from the third photo to the fourth. */
  const [pos, setPos] = useState(0);
  /** pos as last set, for the page-turn animation to start from. */
  const posRef = useRef(0);
  const place = useCallback((p: number) => {
    posRef.current = p;
    setPos(p);
  }, []);
  /** The page-turn animation running (see turn), and the page it's heading to. */
  const turning = useRef<{ frame: number; to: number } | null>(null);
  const stopTurn = () => {
    if (turning.current) cancelAnimationFrame(turning.current.frame);
    turning.current = null;
  };
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const [visible, setVisible] = useState(false);
  /** Set once the reader has flipped by hand (or the intro has run): no intro. */
  const handled = useRef(false);
  /** A touch drag in progress, and whether it moved enough not to be a click. */
  const press = useRef<{ x: number; moved: boolean } | null>(null);
  const wasDrag = useRef(false);

  // Only follow the pointer, and play the intro, while the slide is on screen.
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

  /** Flips to the photo under clientX, across the whole layout. */
  const scrubTo = useCallback(
    (clientX: number) => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect?.width) return;
      handled.current = true;
      if (turning.current) cancelAnimationFrame(turning.current.frame);
      turning.current = null;
      const f = clamp((clientX - rect.left) / rect.width, 0, 1);
      place(clamp(f * n - 0.5, 0, n - 1));
    },
    [n, place],
  );

  /**
   * Turns `step` pages (±1) from where the book is, or from where a turn in
   * progress is heading, animating through the strips so the turn shows.
   */
  const turn = (step: number) => {
    handled.current = true;
    const from = posRef.current;
    const to = clamp(
      (turning.current?.to ?? Math.round(from)) + step,
      0,
      n - 1,
    );
    stopTurn();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      place(to);
      return;
    }
    // Timed from the first frame (its timestamp), not from now.
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const p = Math.min(1, (now - start) / FLIP_TURN_MS);
      const eased = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      place(from + (to - from) * eased);
      if (p < 1 && turning.current)
        turning.current.frame = requestAnimationFrame(tick);
      else turning.current = null;
    };
    turning.current = { frame: requestAnimationFrame(tick), to };
  };

  // Stop a page turn if the layout goes away mid-turn.
  useEffect(
    () => () => {
      if (turning.current) cancelAnimationFrame(turning.current.frame);
    },
    [],
  );

  useEffect(() => {
    if (!visible) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") scrubTo(e.clientX);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [visible, scrubTo]);

  // The intro: through every photo and back, eased, until the reader takes over.
  useEffect(() => {
    if (
      !visible ||
      handled.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (handled.current) return;
      const p = Math.min(1, (now - start) / FLIP_INTRO_MS);
      place(((1 - Math.cos(p * 2 * Math.PI)) / 2) * (n - 1));
      if (p < 1) frame = requestAnimationFrame(tick);
      else handled.current = true;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [visible, n, place]);

  const base = Math.floor(pos);
  const next = Math.min(base + 1, n - 1);
  const t = pos - base;
  const currentIndex = Math.round(pos);
  const current = photos[currentIndex];

  /** "Photo by <photographer>", linked: the required credit for the photo on show. */
  const photoCredit = (
    <>
      <a
        href={current.photoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
      >
        Photo
      </a>{" "}
      by{" "}
      <a
        href={current.authorUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
      >
        {current.author}
      </a>
    </>
  );

  /** A previous (-1) or next (1) button; `className` places and shows it. */
  const flipButton = (step: -1 | 1, className: string) => (
    <button
      type="button"
      aria-label={step < 0 ? "Previous photo" : "Next photo"}
      disabled={step < 0 ? currentIndex === 0 : currentIndex === n - 1}
      onClick={() => turn(step)}
      className={`pointer-events-auto items-center justify-center rounded-full bg-black/35 p-2.5 text-white shadow-lg backdrop-blur-sm transition active:scale-90 disabled:pointer-events-none disabled:opacity-0 ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={step < 0 ? "M15 18l-6-6 6-6" : "M9 6l6 6-6 6"} />
      </svg>
    </button>
  );

  // The frame fills all the space the layout has; photos crop to cover it.
  const frameW = area?.width ?? 0;
  const frameH = area?.height ?? 0;

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      <div
        ref={areaRef}
        className="flex min-h-0 flex-1 items-center justify-center"
      >
        {area && (
          <div className="relative">
            <a
              href={current.photoUrl}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              aria-label={`Photo ${Math.round(pos) + 1} of ${n}, by ${current.author}${
                current.alt ? `: ${current.alt}` : ""
              }. Left and right arrows flip.`}
              className="pointer-events-auto relative block touch-pan-y overflow-hidden rounded-lg shadow-2xl select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              style={{
                width: frameW,
                height: frameH,
                backgroundColor: photos[base].color ?? undefined,
              }}
              onKeyDown={(e) => {
                const step =
                  e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                turn(step);
              }}
              onPointerDown={(e) => {
                if (e.pointerType === "mouse") return;
                e.currentTarget.setPointerCapture(e.pointerId);
                press.current = { x: e.clientX, moved: false };
              }}
              onPointerMove={(e) => {
                const p = press.current;
                if (!p) return;
                if (Math.abs(e.clientX - p.x) > DRAG_THRESHOLD) p.moved = true;
                if (p.moved) scrubTo(e.clientX);
              }}
              onPointerUp={() => {
                wasDrag.current = press.current?.moved ?? false;
                press.current = null;
              }}
              onPointerCancel={() => {
                press.current = null;
              }}
              onClick={(e) => {
                // A drag isn't a click.
                if (wasDrag.current) {
                  wasDrag.current = false;
                  e.preventDefault();
                }
              }}
            >
              {/* Every photo is in the frame, so all of them load up front; only
                the one on show, and the next one turning in, are visible. */}
              {photos.map((photo, i) => {
                const turning = i === next && next !== base && t > 0;
                const mask = turning ? stripMask(t, base) : undefined;
                return (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={photo.id}
                    draggable={false}
                    src={sized(photo.url, 1280)}
                    // The frame can be screen-sized: offer the larger widths.
                    srcSet={BACKDROP_WIDTHS.map(
                      (w) => `${sized(photo.url, w)} ${w}w`,
                    ).join(", ")}
                    sizes={`${Math.ceil(frameW)}px`}
                    alt=""
                    onLoad={() =>
                      setLoaded((l) =>
                        l[photo.id] ? l : { ...l, [photo.id]: true },
                      )
                    }
                    className="absolute inset-0 h-full w-full object-cover"
                    style={{
                      visibility: i === base || turning ? "visible" : "hidden",
                      zIndex: turning ? 2 : 1,
                      maskImage: mask,
                      WebkitMaskImage: mask,
                    }}
                  />
                );
              })}
            </a>

            {/* Previous / next over the frame, on wide touch screens only;
                small and portrait screens get them in a row below. */}
            {flipButton(
              -1,
              "absolute top-1/2 left-2 z-10 hidden -translate-y-1/2 [@media(hover:none)_and_(min-width:768px)_and_(orientation:landscape)]:flex",
            )}
            {flipButton(
              1,
              "absolute top-1/2 right-2 z-10 hidden -translate-y-1/2 [@media(hover:none)_and_(min-width:768px)_and_(orientation:landscape)]:flex",
            )}
          </div>
        )}
      </div>

      {/* Small and portrait screens: previous / next under the frame, with the
          photographer between them. */}
      <div className="hidden items-center justify-between gap-3 max-md:flex portrait:flex">
        {flipButton(-1, "flex shrink-0")}
        <p
          className="min-w-0 truncate text-center font-mono text-xs text-white/80 drop-shadow sm:text-sm"
          aria-live="polite"
        >
          {photoCredit}
        </p>
        {flipButton(1, "flex shrink-0")}
      </div>

      {/* The day's colours, one segment per photo, each filling in as its photo
          loads; the marker shows the place in the book. */}
      <div className="relative" aria-hidden>
        <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full sm:h-2">
          {photos.map((photo) => (
            <span
              key={photo.id}
              className={`flex-1 origin-left bg-white/40 transition-transform duration-500 ease-out motion-reduce:transition-none ${
                loaded[photo.id] ? "scale-x-100" : "scale-x-0"
              }`}
              style={photo.color ? { backgroundColor: photo.color } : undefined}
            />
          ))}
        </div>
        <span
          className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-white shadow"
          style={{ left: `${((pos + 0.5) / n) * 100}%` }}
        />
      </div>

      {/* The place in the book and the Unsplash credit; on wide screens the
          photographer's credit too (small screens show it above the bar). */}
      <footer className="flex items-baseline justify-between gap-4 text-xs drop-shadow sm:text-sm">
        <p className="min-w-0 truncate font-mono text-white/80">
          <span className="text-white/60">
            {String(currentIndex + 1).padStart(2, "0")}/
            {String(n).padStart(2, "0")}
          </span>
          <span className="max-md:hidden portrait:hidden" aria-live="polite">
            {" "}
            {photoCredit}
          </span>
        </p>
        <UnsplashCredit />
      </footer>
    </div>
  );
}

/** Width the TV loads each photo at (the shader samples it; Unsplash resizes it). */
const CHANNEL_PHOTO_WIDTH = 1600;
/** Milliseconds of static between two channels. */
const CHANNEL_BURST_MS = 380;
/** Share of the burst (0–1) at which the picture changes: the static's peak. */
const CHANNEL_BURST_PEAK = 0.3;
/** Milliseconds without a channel change before the TV starts surfing. */
const CHANNEL_IDLE_MS = 8000;
/** Milliseconds per channel once it's surfing. */
const CHANNEL_SURF_MS = 5000;

type ChannelShader = ShaderInstance;

/** A photo at the size the TV loads it. */
const channelUrl = (p: DailyPhoto) => sized(p.url, CHANNEL_PHOTO_WIDTH);

/**
 * The TV's layer tree for createShader: the photo, then effects that each apply
 * to everything before them (VHS tape noise and Glitch, at rest until a channel
 * change; a slight curve of the glass; the CRT's phosphor, scanlines and vignette).
 */
const channelComposition = (url: string) => ({
  components: [
    {
      type: "ImageTexture",
      id: "photo",
      props: { url, objectFit: "cover" },
    },
    {
      type: "VHS",
      id: "vhs",
      props: { wobble: 0, scanlineNoise: 0.08, smear: 0.15, speed: 1.4 },
    },
    {
      type: "Glitch",
      id: "glitch",
      props: {
        intensity: 0,
        speed: 2.5,
        rgbShift: 8,
        blockDensity: 18,
        colorBarIntensity: 0.25,
        mirrorAmount: 0.2,
        scanlineIntensity: 0.4,
      },
    },
    {
      type: "Bend",
      id: "bend",
      props: { strength: 0.12, falloff: 0.35, edges: "stretch" },
    },
    {
      type: "CRTScreen",
      id: "crt",
      props: {
        pixelSize: 128,
        colorShift: 1.2,
        scanlineIntensity: 0.35,
        scanlineFrequency: 420,
        brightness: 1.15,
        contrast: 1.05,
        vignetteIntensity: 0.7,
        vignetteRadius: 0.55,
      },
    },
  ],
});

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Layout 7: an old CRT TV. Each photo is a channel, drawn through a shader
 * (channelComposition): scanlines, phosphor, a curved screen. Changing channel
 * bursts into tape static and glitch, and the new picture settles in. The TV
 * powers on when the slide first shows. An on-screen display names the channel
 * and the photographer, then fades like a channel banner (pointing at the
 * screen brings it back). Change channel with the buttons, ←/→, or 1–9 and 0;
 * left alone, the TV surfs on its own. Clicking the screen opens a menu: next
 * channel, previous channel, or the photo on Unsplash.
 * Without WebGPU the photo shows plainly under CSS scanlines.
 */
function Channel({ photos }: { photos: DailyPhoto[] }) {
  const n = photos.length;
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [channel, setChannel] = useState(0);
  const [shader, setShader] = useState<ChannelShader | null>(null);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);
  /** Set the first time the slide shows; the TV powers on then. */
  const [powered, setPowered] = useState(false);
  /** When the reader last changed channel, to start surfing after a while. */
  const lastTouch = useRef(0);
  const burstFrame = useRef(0);
  /** The channel a change in progress is heading to, so presses add up. */
  const heading = useRef<number | null>(null);
  const photo = photos[channel];
  const screenRef = useRef<HTMLDivElement>(null);
  const screenButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  /**
   * The channel menu, if open: where it opens (px in the screen), and whether
   * it opens to the left of and above that point, away from the near edges.
   */
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    flipX: boolean;
    flipY: boolean;
  } | null>(null);

  // Only take keys, surf and power on while the slide is on screen. (The
  // shader pauses itself off screen.)
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting);
        if (entry.isIntersecting) setPowered(true);
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Mount the shader once, on the first channel.
  const firstUrl = useRef(channelUrl(photos[0]));
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    let cancelled = false;
    let created: ChannelShader | null = null;
    // Loaded here rather than imported, to keep the library out of the page's
    // first load (like the background shader).
    import("shaders/js")
      .then(({ createShader }) =>
        createShader(el, channelComposition(firstUrl.current), {
          onError: () => setFailed(true),
        }),
      )
      .then((s) => {
        if (cancelled) return s.destroy();
        created = s;
        // Let the first frames paint before the plain photo underneath goes.
        requestAnimationFrame(() => requestAnimationFrame(() => setShader(s)));
      })
      .catch(() => setFailed(true)); // no WebGPU: the plain photo stays
    return () => {
      cancelled = true;
      cancelAnimationFrame(burstFrame.current);
      created?.destroy();
    };
  }, []);

  // The shader shows the channel on screen.
  useEffect(() => {
    shader?.update("photo", { url: channelUrl(photo) });
  }, [shader, photo]);

  // Load every channel up front, so changing is instant.
  useEffect(() => {
    for (const p of photos) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = channelUrl(p);
    }
  }, [photos]);

  /**
   * Changes to channel `to`: a burst of static, the picture changing at its
   * peak. Without the shader, or with reduced motion, it just changes.
   */
  const tune = useCallback(
    (to: number) => {
      to = ((to % n) + n) % n;
      heading.current = to;
      cancelAnimationFrame(burstFrame.current);
      if (!shader || prefersReducedMotion()) {
        heading.current = null;
        setChannel(to);
        return;
      }
      let start: number | null = null;
      let changed = false;
      const tick = (now: number) => {
        start ??= now;
        const p = Math.min(1, (now - start) / CHANNEL_BURST_MS);
        // Up fast to the peak, then a slower fade back to a clean picture.
        const s =
          p < CHANNEL_BURST_PEAK
            ? p / CHANNEL_BURST_PEAK
            : (1 - (p - CHANNEL_BURST_PEAK) / (1 - CHANNEL_BURST_PEAK)) ** 2;
        shader.update("glitch", { intensity: 0.95 * s });
        shader.update("vhs", { wobble: 4 * s, scanlineNoise: 0.08 + 0.9 * s });
        if (!changed && p >= CHANNEL_BURST_PEAK) {
          changed = true;
          heading.current = null;
          setChannel(to);
        }
        if (p < 1) burstFrame.current = requestAnimationFrame(tick);
      };
      burstFrame.current = requestAnimationFrame(tick);
    },
    [n, shader],
  );

  /** A channel change by the reader: holds off surfing for a while. */
  const press = useCallback(
    (to: (from: number) => number) => {
      lastTouch.current = performance.now();
      tune(to(heading.current ?? channel));
    },
    [tune, channel],
  );

  // ←/→ step; 1–9 and 0 (for 10) jump straight to a channel.
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element).closest?.("input, textarea")) return;
      if (e.key === "ArrowRight") press((c) => c + 1);
      else if (e.key === "ArrowLeft") press((c) => c - 1);
      else if (/^[0-9]$/.test(e.key)) {
        const to = e.key === "0" ? 9 : Number(e.key) - 1;
        if (to < n) press(() => to);
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, press, n]);

  // Left alone, the TV surfs: a new channel every so often.
  useEffect(() => {
    if (!visible || menu || prefersReducedMotion()) return;
    const timer = setInterval(() => {
      if (performance.now() - lastTouch.current < CHANNEL_IDLE_MS) return;
      if (heading.current === null) tune(channel + 1);
    }, CHANNEL_SURF_MS);
    return () => clearInterval(timer);
  }, [visible, menu, tune, channel]);

  /** Opens the menu at the pointer, or in the middle of the screen. */
  const openMenu = (at: { clientX: number; clientY: number } | null) => {
    const rect = screenRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = at ? at.clientX - rect.left : rect.width / 2;
    const y = at ? at.clientY - rect.top : rect.height / 2;
    setMenu({
      x,
      y,
      flipX: x > rect.width * 0.6,
      flipY: y > rect.height * 0.6,
    });
  };

  /** Closes the menu, handing focus back to the screen if asked. */
  const closeMenu = (refocus: boolean) => {
    setMenu(null);
    if (refocus) screenButtonRef.current?.focus({ preventScroll: true });
  };

  // Focus the first item when the menu opens; close it on a press elsewhere.
  useEffect(() => {
    if (!menu) return;
    menuRef.current
      ?.querySelector<HTMLElement>("[role=menuitem]")
      ?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [menu]);

  /**
   * Keys in the menu: ↑/↓ move between items, Escape closes, Tab leaves. They
   * stop here, so the slideshow and the channel keys don't see them.
   */
  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Tab") return setMenu(null);
    e.stopPropagation();
    const items = [
      ...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]"),
    ];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
    }
  };

  const menuItem =
    "flex items-center gap-2 px-3 py-2 text-left whitespace-nowrap outline-none hover:bg-[#9dffb0] hover:text-black hover:[text-shadow:none] focus-visible:bg-[#9dffb0] focus-visible:text-black focus-visible:[text-shadow:none]";

  const channelButton = (step: -1 | 1) => (
    <button
      type="button"
      aria-label={step < 0 ? "Previous channel" : "Next channel"}
      onClick={() => press((c) => c + step)}
      className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-full bg-black/40 px-3 py-2 font-mono text-xs tracking-widest text-white shadow-lg transition hover:bg-black/60 active:scale-95 sm:text-sm"
    >
      {step < 0 && <span aria-hidden>◀</span>}
      CH
      {step > 0 && <span aria-hidden>▶</span>}
    </button>
  );

  const osd =
    "pointer-events-none absolute font-mono tracking-widest text-[#9dffb0] uppercase [text-shadow:0_0_6px_rgb(120_255_150/0.8),0_0_1px_#000]";

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      <div className="flex min-h-0 flex-1">
        {/* The screen: the shader, the plain photo under it until the shader
            draws (or for good, without WebGPU), the on-screen display, and a
            button over it all that opens the channel menu. */}
        <div
          ref={screenRef}
          className={`crt-screen pointer-events-auto relative min-h-0 flex-1 overflow-hidden rounded-[clamp(1rem,3vmin,2.5rem)] bg-black shadow-[0_20px_60px_rgb(0_0_0/0.6),inset_0_0_0_1px_rgb(255_255_255/0.08)] has-[>button:focus-visible]:outline-2 has-[>button:focus-visible]:outline-offset-4 has-[>button:focus-visible]:outline-white ${
            powered ? "crt-power-on" : "opacity-0"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={channelUrl(photo)}
            alt=""
            draggable={false}
            className={`crt-fallback absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
              shader && !failed ? "opacity-0" : "opacity-100"
            }`}
          />
          {/* Sized inline: without an inline size, createShader fixes the canvas
              at the size it measures on start, and during the power-on (scaled
              to a line) that's next to nothing, leaving the screen black. */}
          <canvas
            ref={canvasRef}
            style={{ width: "100%", height: "100%" }}
            className={`absolute inset-0 block h-full w-full ${failed ? "hidden" : ""}`}
          />
          {/* Without the shader, CSS scanlines stand in for the CRT. */}
          {(failed || !shader) && (
            <span className="crt-scanlines pointer-events-none absolute inset-0" />
          )}

          {/* On-screen display, keyed by the channel so it shows on each
              change, then fades (.osd-fade in globals.css). */}
          <span
            key={`ch-${channel}`}
            className={`${osd} osd-fade top-[4%] right-[4%] text-[clamp(1rem,4vmin,2.25rem)]`}
            aria-hidden
          >
            CH {String(channel + 1).padStart(2, "0")}
          </span>
          <span
            key={`by-${channel}`}
            className={`${osd} osd-fade right-[4%] bottom-[5%] left-[4%] truncate text-[clamp(0.7rem,2vmin,1rem)]`}
            aria-hidden
          >
            ▸ {photo.author}
            {photo.alt ? ` · ${photo.alt}` : ""}
          </span>
          {/* The white flash of the tube lighting up. */}
          {powered && (
            <span className="crt-flash pointer-events-none absolute inset-0 bg-white" />
          )}

          {/* Clicking (or right-clicking) the screen opens the menu where it
              was clicked; Enter or Space opens it in the middle. */}
          <button
            ref={screenButtonRef}
            type="button"
            aria-haspopup="menu"
            aria-expanded={menu !== null}
            aria-label={`Channel ${channel + 1} of ${n}: photo by ${photo.author}${
              photo.alt ? `, ${photo.alt}` : ""
            }. Opens the channel menu; left and right arrows change channel.`}
            onClick={(e) => openMenu(e.detail === 0 ? null : e)}
            onContextMenu={(e) => {
              e.preventDefault();
              openMenu(e);
            }}
            className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-none"
          />

          {menu && (
            <div
              ref={menuRef}
              role="menu"
              aria-label="Channel menu"
              onKeyDown={onMenuKey}
              className="absolute z-20 flex min-w-[min(16rem,80%)] flex-col border border-[#9dffb0]/50 bg-black/80 p-1 font-mono text-xs tracking-widest text-[#9dffb0] uppercase shadow-[0_0_24px_rgb(120_255_150/0.25)] [text-shadow:0_0_6px_rgb(120_255_150/0.7)] sm:text-sm"
              style={{
                left: menu.x,
                top: menu.y,
                // Opens away from the edges it's near.
                transform: `translate(${menu.flipX ? "-100%" : "0"}, ${
                  menu.flipY ? "-100%" : "0"
                })`,
              }}
            >
              {(
                [
                  ["▶", "Next channel", 1],
                  ["◀", "Previous channel", -1],
                ] as const
              ).map(([icon, label, step]) => (
                <button
                  key={label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    press((c) => c + step);
                    closeMenu(true);
                  }}
                  className={menuItem}
                >
                  <span aria-hidden className="w-4">
                    {icon}
                  </span>
                  {label}
                </button>
              ))}
              <a
                role="menuitem"
                href={photo.photoUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => closeMenu(false)}
                className={menuItem}
              >
                <span aria-hidden className="w-4">
                  ↗
                </span>
                Go to Unsplash
              </a>
              <hr aria-hidden className="my-1 border-[#9dffb0]/30" />
              <button
                type="button"
                role="menuitem"
                onClick={() => closeMenu(true)}
                className={menuItem}
              >
                <span aria-hidden className="w-4">
                  ✕
                </span>
                Close
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Channel buttons, with the photographer's credit between them. */}
      <div className="flex items-center justify-between gap-3">
        {channelButton(-1)}
        <p
          className="min-w-0 truncate text-center font-mono text-xs text-white/80 drop-shadow sm:text-sm"
          aria-live="polite"
        >
          <a
            href={photo.photoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
          >
            Photo
          </a>{" "}
          by{" "}
          <a
            href={photo.authorUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
          >
            {photo.author}
          </a>
        </p>
        {channelButton(1)}
      </div>

      {/* The channel number and the Unsplash credit. */}
      <footer className="flex items-baseline justify-between gap-4 text-xs drop-shadow sm:text-sm">
        <p className="font-mono text-white/60">
          CH {String(channel + 1).padStart(2, "0")}/{String(n).padStart(2, "0")}
        </p>
        <UnsplashCredit />
      </footer>
    </div>
  );
}

function UnsplashCredit() {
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
      ) : layout === "bubbles" ? (
        <Bubbles photos={state.daily.photos} />
      ) : layout === "conveyor" ? (
        <Conveyor photos={state.daily.photos} />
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

      {/* Bubbles, the flipbook and the TV draw the footer themselves. */}
      {(layout === "bubbles" ||
        layout === "flipbook" ||
        layout === "channel") &&
      state.status === "ready" ? null : (
        <footer className="flex justify-end text-xs drop-shadow sm:text-sm">
          <UnsplashCredit />
        </footer>
      )}
    </div>
  );
}
