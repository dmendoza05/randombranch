import DistantBeaconClient from "@/components/DistantBeaconClient";
import Slideshow from "@/components/Slideshow";

export default function Home() {
  return (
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

      {/* Slide 2: placeholder */}
      <div className="flex h-full w-full items-center justify-center">
        <p className="text-3xl font-semibold tracking-tight text-white drop-shadow">
          this is slide #2
        </p>
      </div>
    </Slideshow>
  );
}
