"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createShader } from "shaders/js";
import { BackdropImages, useBackdrop } from "./Backdrop";
import { markShaderReady } from "./preload";
import { SLIDE_TRANSITION_MS, useCurrentSlide, useSlideNav } from "./Slideshow";
import {
  UNDERSCORE_POSITIONS,
  type UnderscorePosition,
  underscoreText,
  useUnderscore,
  WORD,
} from "./Underscore";

// "Distant Beacon" — exported from the Shaders editor (saved shader 4753916).
// Built on the plain JS API (createShader) rather than the React components because
// only the JS API can pause the render loop, which useIdlePause below relies on.

/** Pause the shader after this long without user input; any input resumes it. */
const IDLE_PAUSE_MS = 15_000;

// One MeshGradient palette per underscore position, keyed by the position's value
// (UNDERSCORE_POSITIONS in ./Underscore, which lists them in order). "dusk" is the
// original Distant Beacon palette. Hovering a letter moves the underscore in front
// of it, and the palette blends to the new position's.
const STOP_POSITIONS = [0, 0.26, 0.52, 0.76, 1];
const PALETTES: Record<UnderscorePosition, string[]> = {
  dusk: ["#1a0533", "#6d2fd1", "#e04b9e", "#ff8c42", "#ffdf8e"], // 0 (original)
  ocean: ["#031a2e", "#0b4f8a", "#1a9bb5", "#5fd4c4", "#d8fff2"], // 1
  forest: ["#0b1f12", "#1f5c34", "#4f9d4a", "#b5d36b", "#f2f5c8"], // 2
  ember: ["#1f0505", "#7a0f0f", "#d1361f", "#ff8a3d", "#ffe0a3"], // 3
  aurora: ["#050a24", "#1b2f8f", "#2fb6a8", "#8ef08a", "#e8ffd1"], // 4
  candy: ["#2a0a2e", "#a3277a", "#ff5fa2", "#ffb0c8", "#fff0f5"], // 5
  citrus: ["#2b1a00", "#b85c00", "#ffa600", "#ffd84a", "#fffbd1"], // 6
  grape: ["#12001f", "#4b0f8a", "#8a3ff0", "#c79bff", "#f0e6ff"], // 7
  "rose-gold": ["#2a1414", "#8a4a4a", "#d68b7a", "#f2c2a8", "#fff1e8"], // 8
  electric: ["#000814", "#001d3d", "#003566", "#00b4d8", "#ffd60a"], // 9
  "sunset-sea": ["#0d1b2a", "#3a506b", "#e07a5f", "#f2cc8f", "#f4f1de"], // 10
  "berry-mint": ["#1a0a14", "#6a0f49", "#c2185b", "#4dd0a1", "#e0fff4"], // 11
  steel: ["#0a0a0a", "#2e3440", "#5e81ac", "#a3be8c", "#eceff4"], // 12
};

// How long the MeshGradient palette and the TriangularGrid rotation take to change.
const PALETTE_TRANSITION_MS = 700;

type RGB = [number, number, number];

const hexToRgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const rgbToHex = (rgb: RGB) =>
  "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");

/** Indexed by underscore position. */
const PALETTES_RGB = UNDERSCORE_POSITIONS.map((p) => PALETTES[p].map(hexToRgb));

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

/**
 * The palette for `target`, blended over PALETTE_TRANSITION_MS whenever `target`
 * changes. A change mid-blend starts from the colors currently on screen.
 */
function usePaletteTransition(target: number) {
  const [colors, setColors] = useState<RGB[]>(() => PALETTES_RGB[target]);
  const shown = useRef(colors);
  shown.current = colors;

  useEffect(() => {
    const from = shown.current;
    const to = PALETTES_RGB[target];
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = easeInOutCubic(
        Math.min(1, (now - start) / PALETTE_TRANSITION_MS),
      );
      setColors(
        from.map((c, i) => c.map((v, j) => v + (to[i][j] - v) * t) as RGB),
      );
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return colors.map((rgb, i) => ({
    color: rgbToHex(rgb),
    position: STOP_POSITIONS[i],
  }));
}

/** Grid rotation per underscore position: 13 positions spread evenly over 360°. */
const ROTATION_STEP = 360 / (WORD.length + 1);

/**
 * The TriangularGrid rotation for `index`, eased over PALETTE_TRANSITION_MS along
 * the shorter way around the circle. Returned in [0, 360), the prop's range.
 */
function useGridRotation(index: number) {
  const [angle, setAngle] = useState(() => index * ROTATION_STEP);
  const shown = useRef(angle);
  useEffect(() => {
    shown.current = angle;
  });

  useEffect(() => {
    const from = shown.current;
    // Shortest signed difference to the target, in (-180, 180].
    let delta = (index * ROTATION_STEP - from) % 360;
    if (delta > 180) delta -= 360;
    if (delta <= -180) delta += 360;
    if (delta === 0) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = easeInOutCubic(
        Math.min(1, (now - start) / PALETTE_TRANSITION_MS),
      );
      setAngle(from + delta * t);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [index]);

  return ((angle % 360) + 360) % 360;
}

const TEXT = {
  fontFamily: "Koulen",
  fontWeight: 400,
  maxFontSize: 0.2596, // fraction of canvas height; the design's size on wide screens
  lineHeight: 1.2, // Text's default
  centerY: 0.5,
  maxWidth: 0.9, // fraction of canvas width the text may occupy
};

/** Where the text settles on later slides: small, in the top-left corner. */
const CORNER = {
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

type Layout = {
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

function useTextLayout(text: string): Layout {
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

/**
 * Follows `target` with the slideshow's easing and duration, so shader motion stays
 * in step with the slides' CSS transform.
 */
function useSlidePosition(target: number) {
  const [pos, setPos] = useState(target);
  const shown = useRef(pos);
  shown.current = pos;

  useEffect(() => {
    const from = shown.current;
    if (from === target) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPos(target);
      return;
    }
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = easeInOutCubic(
        Math.min(1, (now - start) / SLIDE_TRANSITION_MS),
      );
      setPos(from + (target - from) * t);
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return pos;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type ShaderInstance = Awaited<ReturnType<typeof createShader>>;

/** Props for each layer, keyed by the component id used in the composition. */
type LayerProps = {
  grid: Record<string, unknown>;
  band: Record<string, unknown>;
  text: Record<string, unknown>;
  mesh: Record<string, unknown>;
};

/** Distant Beacon's layer tree for createShader, with the given props. */
const composition = (p: LayerProps) => ({
  components: [
    {
      type: "Group",
      id: "base",
      children: [
        { type: "TriangularGrid", id: "grid", props: p.grid },
        { type: "LinearGradient", id: "band", props: p.band },
      ],
    },
    {
      type: "Group",
      id: "title",
      children: [{ type: "Text", id: "text", props: p.text }],
    },
    { type: "MeshGradient", id: "mesh", props: p.mesh },
  ],
});

/**
 * Mounts the shader on `canvas` once, then pushes each layer's props to it whenever
 * they change (compared by value, so unchanged layers are left alone).
 */
function useShader(
  canvas: React.RefObject<HTMLCanvasElement | null>,
  layers: LayerProps,
) {
  const [instance, setInstance] = useState<ShaderInstance | null>(null);
  const latest = useRef(layers);
  // Runs before the mount effect below, so the shader starts with current props.
  useEffect(() => {
    latest.current = layers;
  });

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let cancelled = false;
    let created: ShaderInstance | null = null;
    createShader(el, composition(latest.current))
      .then((shader) => {
        if (cancelled) shader.destroy();
        else {
          created = shader;
          setInstance(shader);
          // Let the first frames paint before the Preloader fades.
          requestAnimationFrame(() => requestAnimationFrame(markShaderReady));
        }
      })
      .catch(markShaderReady); // no WebGPU: the page's gradient placeholder stays
    return () => {
      cancelled = true;
      created?.destroy();
    };
  }, [canvas]);

  const sent = useRef<Partial<Record<keyof LayerProps, string>>>({});
  useEffect(() => {
    if (!instance) return;
    for (const id of Object.keys(layers) as (keyof LayerProps)[]) {
      const json = JSON.stringify(layers[id]);
      if (sent.current[id] === json) continue;
      sent.current[id] = json;
      instance.update(id, layers[id]);
    }
  });

  return instance;
}

/**
 * Freezes the shader (last frame stays on screen) after IDLE_PAUSE_MS without input,
 * or while the tab is hidden; resumes on the next input.
 */
function useIdlePause(shader: ShaderInstance | null) {
  useEffect(() => {
    if (!shader) return;
    let paused = false;
    let timer: ReturnType<typeof setTimeout>;
    const pause = () => {
      if (paused) return;
      paused = true;
      shader.pause();
    };
    const wake = () => {
      clearTimeout(timer);
      if (document.hidden) return pause();
      if (paused) {
        paused = false;
        shader.resume();
      }
      timer = setTimeout(pause, IDLE_PAUSE_MS);
    };
    const events = [
      "pointermove",
      "pointerdown",
      "keydown",
      "wheel",
      "touchstart",
      "resize",
    ] as const;
    for (const e of events) window.addEventListener(e, wake, { passive: true });
    document.addEventListener("visibilitychange", wake);
    wake();
    return () => {
      clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [shader]);
}

const TODAYS = "today\u2019s";

/**
 * "today's" in cursive, floating off the top-left corner of the wordmark on
 * slide 2. Mounted each time slide 2 comes up, so it writes itself out again: each
 * letter's outline is drawn, one after another, then filled (.script-draw in
 * globals.css). Decorative: slide 2's heading already says "Today's branches".
 */
function Todays({
  left,
  top,
  fontSize,
}: {
  /** Percent of the canvas width. */
  left: number;
  /** Percent of the canvas height. */
  top: number;
  /** Percent of the canvas height. */
  fontSize: number;
}) {
  return (
    <div
      className="script-float pointer-events-none absolute text-white drop-shadow-[0_1px_3px_rgb(0_0_0/0.45)]"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        fontSize: `${fontSize}dvh`,
        // Waits for the slide transition (and the wordmark) to settle.
        ["--script-delay" as string]: `${SLIDE_TRANSITION_MS}ms`,
      }}
    >
      <svg
        viewBox="0 0 330 140"
        width="3.3em"
        height="1.4em"
        overflow="visible"
        className="-translate-x-[12%] -translate-y-[45%] -rotate-[8deg] font-[family-name:var(--font-script)]"
      >
        <text
          x="0"
          y="100"
          fontSize="100"
          fontWeight="600"
          className="script-draw"
        >
          {[...TODAYS].map((ch, i) => (
            <tspan key={i} style={{ ["--i" as string]: i }}>
              {ch}
            </tspan>
          ))}
        </text>
      </svg>
    </div>
  );
}

/**
 * Paint drips under "(es)", in the SVG's units (text at font size 100, baseline
 * y = 100): x, top, width, length, and when each starts to run after the spray.
 */
const DRIPS = [
  { x: 14, y: 96, w: 3, h: 20, delay: 700 },
  { x: 50, y: 93, w: 4, h: 30, delay: 1300 },
  { x: 68, y: 88, w: 5, h: 46, delay: 400 },
  { x: 86, y: 94, w: 3, h: 16, delay: 1700 },
  { x: 110, y: 95, w: 4, h: 36, delay: 900 },
  { x: 124, y: 92, w: 4, h: 22, delay: 1100 },
  { x: 142, y: 96, w: 3, h: 14, delay: 1500 },
  { x: 170, y: 97, w: 3, h: 26, delay: 600 },
];

/**
 * A color opposite the background: the palette's average color with its hue turned
 * half way round, saturated and light.
 */
function contrastColor(colors: string[]) {
  const rgb = colors
    .map(hexToRgb)
    .reduce((a, c) => a.map((v, i) => v + c[i] / colors.length) as RGB, [
      0, 0, 0,
    ] as RGB);
  const [r, g, b] = rgb.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let hue = 0;
  if (max !== min) {
    const d = max - min;
    hue =
      max === r
        ? ((g - b) / d + 6) % 6
        : max === g
          ? (b - r) / d + 2
          : (r - g) / d + 4;
    hue *= 60;
  }
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Always light, so it reads over the corner, a touch paler where the palette
  // itself is light.
  const lightness = luminance < 0.45 ? 72 : 80;
  return `hsl(${Math.round((hue + 180) % 360)} 90% ${lightness}%)`;
}

/**
 * "(es)" spray-painted after the wordmark on slide 2, so it reads
 * "randombranch(es)". A marker font roughened by SVG noise: ragged edges, a soft
 * overspray haze, speckles, and paint drips. Sprays on once "today's" is written
 * (.graffiti in globals.css), in a color opposite the background (contrastColor).
 */
function Graffiti({
  left,
  top,
  fontSize,
  color,
}: {
  /** Percent of the canvas width: the right edge of the wordmark's "h". */
  left: number;
  /** Percent of the canvas height: the wordmark's vertical centre. */
  top: number;
  /** Percent of the canvas height. */
  fontSize: number;
  color: string;
}) {
  const id = useId();
  const filter = `spray-${id.replace(/:/g, "")}`;
  return (
    <div
      className="graffiti pointer-events-none absolute"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        fontSize: `${fontSize}dvh`,
        color,
        ["--graffiti-delay" as string]: `${SLIDE_TRANSITION_MS + 2200}ms`,
      }}
    >
      <svg
        viewBox="0 0 200 160"
        width="2em"
        height="1.6em"
        overflow="visible"
        className="translate-x-[1%] -translate-y-[55%] -rotate-[6deg] font-[family-name:var(--font-graffiti)]"
      >
        <defs>
          <filter id={filter} x="-25%" y="-35%" width="150%" height="190%">
            {/* Ragged edges. */}
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.8"
              numOctaves="2"
              seed="4"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="5"
              result="rough"
            />
            {/* Overspray: a wide haze around the strokes... */}
            <feGaussianBlur in="rough" stdDeviation="5" result="haze" />
            {/* ...and speckles: the haze kept only where fine noise peaks. */}
            <feTurbulence
              type="fractalNoise"
              baseFrequency="1.6"
              numOctaves="1"
              seed="9"
              result="grain"
            />
            <feComponentTransfer in="grain" result="dots">
              <feFuncA type="discrete" tableValues="0 0 0 0 0 0 1 1" />
            </feComponentTransfer>
            <feComposite in="haze" in2="dots" operator="in" result="specks" />
            <feComponentTransfer in="haze" result="glow">
              <feFuncA type="linear" slope="0.35" />
            </feComponentTransfer>
            <feMerge>
              <feMergeNode in="glow" />
              <feMergeNode in="specks" />
              <feMergeNode in="rough" />
            </feMerge>
          </filter>
        </defs>
        <g filter={`url(#${filter})`} fill="currentColor">
          <text x="0" y="100" fontSize="100">
            (es)
          </text>
          {DRIPS.map((d, i) => (
            <rect
              key={i}
              className="graffiti-drip"
              x={d.x}
              y={d.y}
              width={d.w}
              height={d.h}
              rx={d.w / 2}
              style={{
                animationDelay: `calc(var(--graffiti-delay) + ${d.delay}ms)`,
              }}
            />
          ))}
        </g>
      </svg>
    </div>
  );
}

export default function DistantBeacon({ className }: { className?: string }) {
  // The underscore position lives in UnderscoreProvider, so the rest of the app can
  // check it. It is picked at random once the page hydrates; wait for that.
  const { index, setIndex } = useUnderscore();
  if (index === null) return <div className={className} aria-hidden />;
  return <Beacon className={className} index={index} setIndex={setIndex} />;
}

function Beacon({
  className,
  index,
  setIndex,
}: {
  className?: string;
  /** Underscore position, 0..WORD.length. */
  index: number;
  setIndex: (index: number) => void;
}) {
  const text = underscoreText(index);
  const layout = useTextLayout(text);
  const stops = usePaletteTransition(index);
  const gridRotation = useGridRotation(index);
  const [overText, setOverText] = useState(false);
  // 0 on slide 1, 1 on slide 2, eased in between (and beyond, for later slides).
  const currentSlide = useCurrentSlide();
  const backdrop = useBackdrop().photo;
  const slidePos = useSlidePosition(currentSlide);
  const onFirstSlide = slidePos === 0;
  const { next: nextSlide } = useSlideNav();

  /** The letter under the pointer, and whether it is past the last letter. */
  const hitTest = (
    e: React.PointerEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>,
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const chars = layout.chars;
    const hit = chars.find(
      (c) => x >= c.x0 && x < c.x1 && y >= c.y0 && y < c.y1,
    );
    const last = chars[chars.length - 1];
    const pastEnd =
      !hit && last !== undefined && x >= last.x1 && y >= last.y0 && y < last.y1;
    return { hit, pastEnd };
  };

  /**
   * Hovering a letter moves the underscore in front of it; hovering past the last
   * letter moves it to the end. "In front of" keeps the letter under the pointer
   * from shifting, so the underscore settles instead of chasing the pointer.
   */
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onFirstSlide) return; // the text is off-screen
    if (layout.text !== text) return; // boxes are for the previous text
    const { hit, pastEnd } = hitTest(e);
    setOverText(hit !== undefined);

    let next = index;
    if (hit && hit.index !== index) {
      // Letter position in WORD: characters after the underscore are shifted by one.
      next = hit.index < index ? hit.index : hit.index - 1;
    } else if (pastEnd) {
      next = WORD.length;
    }
    if (next !== index) setIndex(next);
  };

  /** Slide 1: clicking the wordmark moves on to the next slide. */
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onFirstSlide || layout.text !== text) return;
    if (hitTest(e).hit) nextSlide();
  };
  // Slide 1: solid stops sit halfway between the text's edges and the viewport's
  // edges. Moving to slide 2 they spread to the viewport's top and bottom edges.
  const spread = Math.min(1, slidePos);
  const solidTop = lerp(layout.top / 2, 0, spread);
  const solidBottom = lerp((layout.bottom + 1) / 2, 1, spread);

  // The text shrinks into the top-left corner as slide 1 leaves, and stays there.
  // It is centre-aligned, so its centre sits half its width in from the margin.
  const cornerSize = layout.lineWidthPer100
    ? Math.min(
        CORNER.fontSize,
        (CORNER.maxWidth * layout.aspect * 100) / layout.lineWidthPer100,
      )
    : CORNER.fontSize;
  const cornerWidth = (layout.lineWidthPer100 * cornerSize) / 100; // height units
  // Where the text box starts, so the first glyph's ink (not its box) sits on the
  // margin, in line with slide 2's content (DailyBranches' left padding).
  const cornerLeft = CORNER.margin - (layout.inkLeftPer100 * cornerSize) / 100;
  const cornerCenter = {
    x: (cornerLeft + cornerWidth / 2) / layout.aspect,
    y: CORNER.margin + (cornerSize * TEXT.lineHeight) / 2,
  };

  // Top-left corner of the wordmark once it sits in the corner, as percentages of
  // the canvas, for the "today's" that floats there on slide 2.
  const cornerTopLeft = {
    left: (CORNER.margin / layout.aspect) * 100, // the ink's left edge
    top: CORNER.margin * 100,
  };

  const canvas = useRef<HTMLCanvasElement>(null);
  const shader = useShader(canvas, {
    grid: {
      cells: 80,
      rotation: gridRotation,
      softness: 0.27,
      speed: -3,
      speedVariance: 0,
      thickness: 0.3,
    },
    // Vertical gradient (top -> bottom), solid between solidTop and solidBottom.
    band: {
      start: { x: 0.5, y: 0 },
      end: { x: 0.5, y: 1 },
      blendMode: "luminosity",
      stops: [
        { color: "#1aff0000", position: 0 },
        { color: "#10bbbc", position: solidTop },
        { color: "#10bbbc", position: solidBottom },
        { color: "#0000ff00", position: 1 },
      ],
    },
    text: {
      blendMode: "overlay",
      center: {
        x: lerp(0.5, cornerCenter.x, spread),
        y: lerp(TEXT.centerY, cornerCenter.y, spread),
      },
      fontFamily: TEXT.fontFamily,
      fontWeight: TEXT.fontWeight,
      fontSize: lerp(layout.fontSize, cornerSize, spread),
      lineHeight: TEXT.lineHeight,
      width: TEXT.maxWidth,
      text,
    },
    mesh: { blendMode: "overlay", speed: 4.9, stops },
  });
  useIdlePause(shader);

  return (
    <div
      className={`relative ${className ?? ""} ${overText && onFirstSlide ? "cursor-pointer" : ""}`}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setOverText(false)}
      onClick={onClick}
      aria-hidden
    >
      {/* Sized inline on purpose: without an inline size, createShader fixes the
          canvas at the pixel size it measures on start, so it never follows the
          window when it's resized. */}
      <canvas
        ref={canvas}
        className="block h-full w-full"
        style={{ width: "100%", height: "100%" }}
      />
      {/* A slide's backdrop photo covers the shader, so the wordmark is drawn
          again on top of it, where the shader draws it. */}
      <BackdropImages visible={currentSlide === 1} />
      {/* On slide 2 it also takes clicks: each moves the underscore one place on. */}
      <div
        className={`absolute whitespace-nowrap text-white drop-shadow-[0_1px_3px_rgb(0_0_0/0.45)] transition-opacity duration-1000 ease-out select-none ${
          backdrop && currentSlide === 1 ? "opacity-100" : "opacity-0"
        } ${currentSlide === 1 ? "cursor-pointer" : "pointer-events-none"}`}
        onClick={() => setIndex((index + 1) % (WORD.length + 1))}
        style={{
          left: `${(cornerLeft / layout.aspect) * 100}%`,
          top: `${(cornerCenter.y - (cornerSize * TEXT.lineHeight) / 2) * 100}%`,
          fontFamily: `"${TEXT.fontFamily}", sans-serif`,
          fontWeight: TEXT.fontWeight,
          fontSize: `${cornerSize * 100}dvh`,
          lineHeight: TEXT.lineHeight,
        }}
      >
        {text}
      </div>
      {currentSlide === 1 && (
        <Todays
          left={cornerTopLeft.left}
          top={cornerTopLeft.top}
          fontSize={cornerSize * 0.65 * 100}
        />
      )}
      {currentSlide === 1 && (
        <Graffiti
          // Hugs the right side of the wordmark's last letter, the "h".
          left={
            ((cornerLeft + (layout.hInkRightPer100 * cornerSize) / 100) /
              layout.aspect) *
            100
          }
          top={cornerCenter.y * 100}
          fontSize={cornerSize * 0.8 * 100}
          color={contrastColor(stops.map((s) => s.color))}
        />
      )}
    </div>
  );
}
