"use client";

import { useEffect, useRef, useState } from "react";
import { createShader } from "shaders/js";
import { markShaderReady } from "./preload";
import { SLIDE_TRANSITION_MS, useCurrentSlide } from "./Slideshow";

// "Distant Beacon" — exported from the Shaders editor (saved shader 4753916).
// Built on the plain JS API (createShader) rather than the React components because
// only the JS API can pause the render loop, which useIdlePause below relies on.

/** Pause the shader after this long without user input; any input resumes it. */
const IDLE_PAUSE_MS = 15_000;

const WORD = "randombranch";

// One MeshGradient palette per underscore position (index 0 = "_randombranch",
// index 1 = "r_andombranch", ... index 12 = "randombranch_"). Index 0 is the
// original Distant Beacon palette. Hovering a letter moves the underscore in front
// of it, and the palette blends to the new position's.
const STOP_POSITIONS = [0, 0.26, 0.52, 0.76, 1];
const PALETTES: string[][] = [
  ["#1a0533", "#6d2fd1", "#e04b9e", "#ff8c42", "#ffdf8e"], // 0 dusk (original)
  ["#031a2e", "#0b4f8a", "#1a9bb5", "#5fd4c4", "#d8fff2"], // 1 ocean
  ["#0b1f12", "#1f5c34", "#4f9d4a", "#b5d36b", "#f2f5c8"], // 2 forest
  ["#1f0505", "#7a0f0f", "#d1361f", "#ff8a3d", "#ffe0a3"], // 3 ember
  ["#050a24", "#1b2f8f", "#2fb6a8", "#8ef08a", "#e8ffd1"], // 4 aurora
  ["#2a0a2e", "#a3277a", "#ff5fa2", "#ffb0c8", "#fff0f5"], // 5 candy
  ["#2b1a00", "#b85c00", "#ffa600", "#ffd84a", "#fffbd1"], // 6 citrus
  ["#12001f", "#4b0f8a", "#8a3ff0", "#c79bff", "#f0e6ff"], // 7 grape
  ["#2a1414", "#8a4a4a", "#d68b7a", "#f2c2a8", "#fff1e8"], // 8 rose gold
  ["#000814", "#001d3d", "#003566", "#00b4d8", "#ffd60a"], // 9 electric
  ["#0d1b2a", "#3a506b", "#e07a5f", "#f2cc8f", "#f4f1de"], // 10 sunset sea
  ["#1a0a14", "#6a0f49", "#c2185b", "#4dd0a1", "#e0fff4"], // 11 berry mint
  ["#0a0a0a", "#2e3440", "#5e81ac", "#a3be8c", "#eceff4"], // 12 steel
];

// How long the MeshGradient palette and the TriangularGrid rotation take to change.
const PALETTE_TRANSITION_MS = 700;

type RGB = [number, number, number];

const hexToRgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const rgbToHex = (rgb: RGB) =>
  "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");

const PALETTES_RGB = PALETTES.map((colors) => colors.map(hexToRgb));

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

/** Picks a random underscore position (0..WORD.length) once per page load. */
function pickIndex() {
  return Math.floor(Math.random() * (WORD.length + 1));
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
  top: number; // ink top, canvas-height UV (0 = top)
  bottom: number; // ink bottom, canvas-height UV
  chars: CharBox[];
};

// The design's layout, used until the font is loaded and measured.
const FALLBACK_LAYOUT: Layout = {
  text: "",
  fontSize: TEXT.maxFontSize,
  aspect: 16 / 9,
  lineWidthPer100: 0,
  top: 0.4298,
  bottom: 0.5847,
  chars: [],
};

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
    top: Math.max(0, firstBaseline - first.actualBoundingBoxAscent * f),
    bottom: Math.min(1, lastBaseline + last.actualBoundingBoxDescent * f),
    chars,
  };
}

function useTextLayout(text: string): Layout {
  const [layout, setLayout] = useState<Layout>(FALLBACK_LAYOUT);
  useEffect(() => {
    let cancelled = false;
    let fontReady = false;
    const update = () => {
      if (cancelled || !fontReady) return;
      // The shader fills the viewport, so the canvas aspect is the viewport's.
      const next = computeLayout(text, window.innerWidth / window.innerHeight);
      if (next) setLayout(next);
    };
    // The Text layer loads the Google font itself; wait for it before measuring.
    document.fonts
      .load(`${TEXT.fontWeight} 100px "${TEXT.fontFamily}"`)
      .catch(() => undefined)
      .then(() => {
        fontReady = true;
        update();
      });
    window.addEventListener("resize", update);
    return () => {
      cancelled = true;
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

export default function DistantBeacon({ className }: { className?: string }) {
  // Underscore position. Starts random (this component only renders in the browser,
  // ssr: false) and then follows the pointer.
  const [index, setIndex] = useState(pickIndex);
  const text = `${WORD.slice(0, index)}_${WORD.slice(index)}`;
  const layout = useTextLayout(text);
  const stops = usePaletteTransition(index);
  const gridRotation = useGridRotation(index);
  const [overText, setOverText] = useState(false);
  // 0 on slide 1, 1 on slide 2, eased in between (and beyond, for later slides).
  const slidePos = useSlidePosition(useCurrentSlide());
  const onFirstSlide = slidePos === 0;

  /**
   * Hovering a letter moves the underscore in front of it; hovering past the last
   * letter moves it to the end. "In front of" keeps the letter under the pointer
   * from shifting, so the underscore settles instead of chasing the pointer.
   */
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onFirstSlide) return; // the text is off-screen
    if (layout.text !== text) return; // boxes are for the previous text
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
  const cornerCenter = {
    x: (CORNER.margin + cornerWidth / 2) / layout.aspect,
    y: CORNER.margin + (cornerSize * TEXT.lineHeight) / 2,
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
      className={`${className ?? ""} ${overText && onFirstSlide ? "cursor-pointer" : ""}`}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setOverText(false)}
      aria-hidden
    >
      <canvas ref={canvas} className="block h-full w-full" />
    </div>
  );
}
