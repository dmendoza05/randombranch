import { BackdropProvider } from "@/components/Backdrop";
import DailyBranches from "@/components/DailyBranches";
import DistantBeaconClient from "@/components/DistantBeaconClient";
import Slideshow from "@/components/Slideshow";
import { UnderscoreProvider } from "@/components/Underscore";

export default function Home() {
  return (
    // Shares the wordmark's underscore position with every slide (useUnderscore).
    <UnderscoreProvider>
      {/* Lets a slide fill the background with a photo (useBackdrop). */}
      <BackdropProvider>
        <Slideshow
          background={
            // Shared by every slide. The gradient shows until the shader starts.
            <div className="h-full w-full bg-linear-to-r from-orange-400 via-fuchsia-600 to-indigo-700">
              <DistantBeaconClient className="h-full w-full" />
            </div>
          }
        >
          {/* Slide 1: randombranch (drawn by the background shader) */}
          <h1 className="sr-only">Daniel Mendoza</h1>

          {/* Slide 2: today's branch photos from Unsplash (worker/unsplash.ts) */}
          <DailyBranches />
        </Slideshow>
      </BackdropProvider>
    </UnderscoreProvider>
  );
}
