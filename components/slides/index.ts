import dailyBranches from "./daily-branches";
import intro from "./intro";
import type { Slide } from "./types";

/**
 * The slides, in order. To add one, make a folder here with an index.ts exporting
 * its Slide, and list it below.
 */
export const SLIDES: Slide[] = [intro, dailyBranches];
