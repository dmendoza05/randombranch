// Where the wordmark sits: its size and position on the first slide, where it
// settles in the corner on later slides, and a hover box per letter.

import { useEffect, useState } from "react";

export const TEXT = {
  fontFamily: "Koulen",
  fontWeight: 400,
  maxFontSize: 0.2596, // fraction of canvas height; the design's size on wide screens
  lineHeight: 1.2, // Text's default
  centerY: 0.5,
  maxWidth: 0.9, // fraction of canvas width the text may occupy
};

/** Where the text settles on later slides: small, in the top-left corner. */
export const CORNER = {
  fontSize: 0.07, // fraction of canvas height
  maxWidth: 0.6, // fraction of canvas width it may take on narrow screens
  margin: 0.04, // gap to the top and left edges, fraction of canvas height
};

/** One character's hover box. x is a fraction of canvas width, y of canvas height. */
type CharBox = {
  index: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
};

export type Layout = {
  text: string; // the text these measurements are for
  fontSize: number; // fraction of canvas height
  aspect: number; // canvas width / height these measurements are for
  lineWidthPer100: number; // width of the whole text on one line at 100px
  inkLeftPer100: number; // gap before the first glyph's ink (side bearing) at 100px
  hInkRightPer100: number; // right edge of the last "h"'s ink, from the start, at 100px
  top: number; // ink top, canvas-height UV (0 = top)
  bottom: number; // ink bottom, canvas-height UV
  chars: CharBox[];
};

/**
 * The wordmark's width in Koulen at 100px (sum of advances, any underscore
 * position), rounded up a little so the estimate errs on the small side.
 */
const ESTIMATED_WIDTH_PER100 = 620;
// Ink top and bottom around centerY, per unit of font size (from the design).
const INK_ABOVE_CENTER = 0.2704;
const INK_BELOW_CENTER = 0.3263;

/**
 * Used until the font is loaded and measured: the design's layout, shrunk to fit
 * the canvas width the same way computeLayout does, so narrow (portrait) screens
 * don't clip the sides while the font loads.
 */
function estimatedLayout(aspect: number): Layout {
  const fontSize = Math.min(
    TEXT.maxFontSize,
    (TEXT.maxWidth * aspect * 100) / ESTIMATED_WIDTH_PER100,
  );
  return {
    text: "",
    fontSize,
    aspect,
    lineWidthPer100: 0,
    inkLeftPer100: 0,
    hInkRightPer100: 0,
    top: TEXT.centerY - fontSize * INK_ABOVE_CENTER,
    bottom: TEXT.centerY + fontSize * INK_BELOW_CENTER,
    chars: [],
  };
}

const viewportAspect = () => window.innerWidth / window.innerHeight;

/** Same greedy word wrap as the Text layer: breaks only between words. */
function wrapLines(
  text: string,
  maxWidth: number,
  measure: (s: string) => number,
) {
  const out: string[] = [];
  for (const line of text.split(/\r\n|\r|\n/)) {
    let current = "";
    for (const word of line.split(" ")) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && measure(candidate) > maxWidth) {
        out.push(current);
        current = word;
      } else current = candidate;
    }
    out.push(current);
  }
  return out;
}

/**
 * Picks a font size that fits the canvas width, then works out where the glyphs land.
 *
 * Size: as large as the design's size, but small enough that the longest word fits in
 * maxWidth (the Text layer never breaks inside a word). Words then wrap onto more
 * lines at the Text layer's `width`.
 *
 * Position mirrors the Text layer's layout: the block is
 * max(fontSize * lineHeight, ascent + (n - 1) * pitch + descent) tall, centred on
 * center.y, with line i's baseline at blockTop + ascent + i * pitch. Each line is
 * centred horizontally on the canvas (textAlign center, center.x = 0.5).
 */
function computeLayout(text: string, aspect: number): Layout | null {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return null;
  ctx.font = `${TEXT.fontWeight} 100px "${TEXT.fontFamily}", sans-serif`;
  const widthPer100 = (s: string) => ctx.measureText(s).width;

  // Canvas width in canvas-height units is `aspect`.
  // Available width at fontSize = 1, in per-100px units.
  const availPer100 = TEXT.maxWidth * aspect * 100;
  const longestWord = Math.max(
    ...text.split(/\s+/).filter(Boolean).map(widthPer100),
  );
  const fontSize = Math.min(TEXT.maxFontSize, availPer100 / longestWord);

  const lines = wrapLines(text, availPer100 / fontSize, widthPer100);
  const first = ctx.measureText(lines[0]);
  const last = ctx.measureText(lines[lines.length - 1]);
  const ascent = first.fontBoundingBoxAscent ?? first.actualBoundingBoxAscent;
  const descent =
    first.fontBoundingBoxDescent ?? first.actualBoundingBoxDescent;

  const f = fontSize / 100; // per-100px units -> UV
  const pitch = TEXT.lineHeight * 100;
  const n = lines.length;
  const blockH = Math.max(
    fontSize * TEXT.lineHeight,
    (ascent + (n - 1) * pitch + descent) * f,
  );
  const firstBaseline = TEXT.centerY - blockH / 2 + ascent * f;
  const lastBaseline = firstBaseline + (n - 1) * pitch * f;

  // A box per character, split at the advance of each prefix (keeps kerning).
  const chars: CharBox[] = [];
  let cursor = 0; // offset of the current line in `text`
  lines.forEach((line, i) => {
    const start = text.indexOf(line, cursor);
    cursor = start + line.length;
    const baseline = firstBaseline + i * pitch * f;
    const lineLeft = 0.5 - (widthPer100(line) * f) / aspect / 2;
    for (let k = 0; k < line.length; k++) {
      if (line[k] === " ") continue;
      chars.push({
        index: start + k,
        x0: lineLeft + (widthPer100(line.slice(0, k)) * f) / aspect,
        x1: lineLeft + (widthPer100(line.slice(0, k + 1)) * f) / aspect,
        y0: baseline - ascent * f,
        y1: baseline + descent * f,
      });
    }
  });

  return {
    text,
    fontSize,
    aspect,
    lineWidthPer100: widthPer100(text),
    // actualBoundingBoxLeft is how far ink reaches left of the start; negative
    // when the first glyph's ink starts inside its box.
    inkLeftPer100: -ctx.measureText(text).actualBoundingBoxLeft,
    // The text up to its last "h": its ink ends where that letter's ink does,
    // wherever the underscore sits.
    hInkRightPer100: ctx.measureText(text.slice(0, text.lastIndexOf("h") + 1))
      .actualBoundingBoxRight,
    top: Math.max(0, firstBaseline - first.actualBoundingBoxAscent * f),
    bottom: Math.min(1, lastBaseline + last.actualBoundingBoxDescent * f),
    chars,
  };
}

/**
 * True once the wordmark's own font has loaded. document.fonts.load() alone isn't
 * enough: until the Text layer adds Koulen's stylesheet, no face matches, so it
 * resolves at once and the canvas would measure a fallback font instead.
 */
function wordmarkFontLoaded() {
  let loaded = false;
  document.fonts.forEach((face) => {
    if (
      face.family.replace(/["']/g, "") === TEXT.fontFamily &&
      face.status === "loaded"
    ) {
      loaded = true;
    }
  });
  return loaded;
}

export function useTextLayout(text: string): Layout {
  // Client-only (DistantBeaconClient skips SSR), so the viewport is known here.
  // The shader fills the viewport, so the canvas aspect is the viewport's.
  const [layout, setLayout] = useState<Layout>(() =>
    estimatedLayout(viewportAspect()),
  );
  useEffect(() => {
    let cancelled = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      if (cancelled) return;
      // Measuring with a fallback font puts the corner wordmark off its margin,
      // so until Koulen is in, keep the estimate (refitted to the viewport).
      if (!wordmarkFontLoaded()) {
        setLayout((l) => (l.text ? l : estimatedLayout(viewportAspect())));
        return;
      }
      clearInterval(poll);
      const next = computeLayout(text, viewportAspect());
      if (next) setLayout(next);
    };
    // The Text layer loads the Google font itself: measure once it has, which may
    // be after this runs (loadingdone), or already (load()). iOS Safari doesn't
    // reliably fire loadingdone for that load, so also check until it's in.
    document.fonts
      .load(`${TEXT.fontWeight} 100px "${TEXT.fontFamily}"`)
      .catch(() => undefined)
      .then(update);
    document.fonts.ready.then(update);
    if (!wordmarkFontLoaded()) {
      poll = setInterval(update, 250);
      // Gives up after 15s (e.g. offline): the estimate stays.
      setTimeout(() => clearInterval(poll), 15_000);
    }
    document.fonts.addEventListener("loadingdone", update);
    window.addEventListener("resize", update);
    return () => {
      cancelled = true;
      clearInterval(poll);
      document.fonts.removeEventListener("loadingdone", update);
      window.removeEventListener("resize", update);
    };
  }, [text]);
  return layout;
}
