import type { Slide } from "../types";
import DailyBranches from "./DailyBranches";
import Flair from "./Flair";

/** Today's branch photos from Unsplash (worker/unsplash.ts). */
const dailyBranches: Slide = {
  id: "daily-branches",
  Content: DailyBranches,
  Flair,
  backdrop: true, // clicking a photo fills the page with it
};
export default dailyBranches;
