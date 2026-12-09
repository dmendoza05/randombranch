import type { ComponentType } from "react";

/**
 * Where the wordmark sits once it settles in the top-left corner (every slide after
 * the first), for a slide's Flair to place itself against. All values are percent
 * of the canvas: x values of its width, y values and sizes of its height.
 */
export type WordmarkCorner = {
  /** Left edge of the first letter's ink. */
  left: number;
  /** Top of the text line. */
  top: number;
  /** Vertical centre of the text line. */
  centerY: number;
  /** Right edge of the last "h"'s ink. */
  hRight: number;
  /** Font size. */
  fontSize: number;
};

export type FlairProps = {
  corner: WordmarkCorner;
  /** The background's palette as it is on screen, dark to light (hex). */
  palette: string[];
};

export type Slide = {
  /** Stable key; also how the slide is referred to in code and comments. */
  id: string;
  /** The slide's content. Slides are transparent to the pointer: give anything
      clickable `pointer-events-auto`. */
  Content: ComponentType;
  /**
   * Decoration drawn over the background shader (components/beacon) while this
   * slide is on screen. Mounted each time the slide comes up, so entrance
   * animations replay.
   */
  Flair?: ComponentType<FlairProps>;
  /** Shows the backdrop photo (useBackdrop) on this slide. */
  backdrop?: boolean;
};
