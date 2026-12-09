"use client";

import { useId } from "react";
import { hexToRgb, type RGB } from "@/components/shaders/math";
import { SLIDE_TRANSITION_MS } from "@/components/slideshow/Slideshow";
import type { FlairProps } from "../types";
import "./Flair.css";

// Drawn over the background shader while this slide is on screen (Slide.Flair):
// "today's" above the corner wordmark and "(es)" after it, so it reads
// "today's randombranch(es)".

const TODAYS = "today\u2019s";

/**
 * "today's" in cursive, floating off the top-left corner of the wordmark on
 * slide 2. Mounted each time slide 2 comes up, so it writes itself out again: each
 * letter's outline is drawn, one after another, then filled (.script-draw in
 * Flair.css). Decorative: slide 2's heading already says "Today's branches".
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
 * (.graffiti in Flair.css), in a color opposite the background (contrastColor).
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

export default function Flair({ corner, palette }: FlairProps) {
  return (
    <>
      <Todays
        left={corner.left}
        top={corner.top}
        fontSize={corner.fontSize * 0.65}
      />
      <Graffiti
        // Hugs the right side of the wordmark's last letter, the "h".
        left={corner.hRight}
        top={corner.centerY}
        fontSize={corner.fontSize * 0.8}
        color={contrastColor(palette)}
      />
    </>
  );
}
