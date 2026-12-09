import DistantBeaconClient from "@/components/shaders/DistantBeaconClient";
import { BackdropProvider } from "@/components/slideshow/Backdrop";
import Slideshow from "@/components/slideshow/Slideshow";
import { UnderscoreProvider } from "@/components/slideshow/Underscore";
import { SLIDES } from "@/components/slides";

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
          {/* The slides, in order, are listed in components/slides/index.ts. */}
          {SLIDES.map(({ id, Content }) => (
            <Content key={id} />
          ))}
        </Slideshow>
      </BackdropProvider>
    </UnderscoreProvider>
  );
}
