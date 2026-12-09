"use client";

import { useEffect, useRef, useState } from "react";
import { BackdropImages, useBackdrop } from "@/components/slideshow/Backdrop";
import {
  SLIDE_TRANSITION_MS,
  useCurrentSlide,
  useSlideNav,
} from "@/components/slideshow/Slideshow";
import {
  underscoreText,
  useUnderscore,
  WORD,
} from "@/components/slideshow/Underscore";
import { SLIDES } from "@/components/slides";
import type { WordmarkCorner } from "@/components/slides/types";
import { CORNER, TEXT, useTextLayout } from "./layout";
import { easeInOutCubic, lerp } from "./math";
import { useGridRotation, usePaletteTransition } from "./palette";
import { useIdlePause, useShader } from "./shader";

// "Distant Beacon" — exported from the Shaders editor (saved shader 4753916).
// Built on the plain JS API (createShader) rather than the React components because
// only the JS API can pause the render loop, which useIdlePause (./shader) relies on.
//
// It draws the "randombranch" wordmark: full size on the first slide, then small in
// the top-left corner. Each slide can add its own decoration on top (Slide.Flair in
// components/slides).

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
  // The slide index, eased between slides: 0 on slide 1, 1 on slide 2, ...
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
  // edges. Moving to the next slide they spread to the viewport's top and bottom edges.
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
  // margin, in line with the slides' content (e.g. DailyBranches' left padding).
  const cornerLeft = CORNER.margin - (layout.inkLeftPer100 * cornerSize) / 100;
  const cornerCenter = {
    x: (cornerLeft + cornerWidth / 2) / layout.aspect,
    y: CORNER.margin + (cornerSize * TEXT.lineHeight) / 2,
  };

  // The corner wordmark, as percentages of the canvas, for the slide's Flair.
  const corner: WordmarkCorner = {
    left: (CORNER.margin / layout.aspect) * 100, // the ink's left edge
    top: CORNER.margin * 100,
    centerY: cornerCenter.y * 100,
    hRight:
      ((cornerLeft + (layout.hInkRightPer100 * cornerSize) / 100) /
        layout.aspect) *
      100,
    fontSize: cornerSize * 100,
  };
  const slide = SLIDES[currentSlide];
  const Flair = slide?.Flair;
  const showBackdrop = slide?.backdrop ?? false;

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
      <BackdropImages visible={showBackdrop} />
      {/* On slides with a backdrop it also takes clicks: each moves the underscore one place on. */}
      <div
        className={`absolute whitespace-nowrap text-white drop-shadow-[0_1px_3px_rgb(0_0_0/0.45)] transition-opacity duration-1000 ease-out select-none ${
          backdrop && showBackdrop ? "opacity-100" : "opacity-0"
        } ${showBackdrop ? "cursor-pointer" : "pointer-events-none"}`}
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
      {Flair && (
        <Flair
          key={currentSlide}
          corner={corner}
          palette={stops.map((s) => s.color)}
        />
      )}
    </div>
  );
}
