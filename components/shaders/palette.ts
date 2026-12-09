import { useEffect, useRef, useState } from "react";
import {
  UNDERSCORE_POSITIONS,
  type UnderscorePosition,
  WORD,
} from "@/components/slideshow/Underscore";
import { easeInOutCubic, hexToRgb, type RGB, rgbToHex } from "./math";

// One MeshGradient palette per underscore position, keyed by the position's value
// (UNDERSCORE_POSITIONS in components/slideshow/Underscore, which lists them in order). "dusk" is the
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

/** Indexed by underscore position. */
const PALETTES_RGB = UNDERSCORE_POSITIONS.map((p) => PALETTES[p].map(hexToRgb));

/**
 * The palette for `target`, blended over PALETTE_TRANSITION_MS whenever `target`
 * changes. A change mid-blend starts from the colors currently on screen.
 */
export function usePaletteTransition(target: number) {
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
export function useGridRotation(index: number) {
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
