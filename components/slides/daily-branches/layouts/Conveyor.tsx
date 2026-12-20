"use client";

import { type DailyPhoto } from "../photos";
import { usePhotoBackdrop } from "../backdrop";
import { Tile } from "../Tile";
import "./Conveyor.css";

/** Conveyor lanes: columns on wide screens, rows on tall ones. */
const CONVEYOR_LANES = 3;
/** Seconds for one loop of a conveyor lane. */
const CONVEYOR_SECONDS = 70;

/**
 * Layout 3: CONVEYOR_LANES conveyor belts looping, each the opposite way to its
 * neighbours: columns moving up and down when the screen is wider than tall, rows
 * moving sideways when it's taller. Each photo keeps its own shape. A lane stops while a photo in it is
 * hovered or focused, so it can be clicked to fill the page's background. The animation lives in Conveyor.css
 * (.conveyor).
 */
export default function Conveyor({ photos }: { photos: DailyPhoto[] }) {
  const { selectedId, toggle } = usePhotoBackdrop();
  const lanes = Array.from({ length: CONVEYOR_LANES }, (_, l) =>
    photos.filter((_, i) => i % CONVEYOR_LANES === l),
  );
  return (
    <div className="flex min-h-0 flex-1 gap-2 portrait:flex-col sm:gap-3">
      {lanes.map((lane, l) => (
        <div
          key={l}
          className="conveyor-lane min-h-0 min-w-0 flex-1 overflow-hidden motion-reduce:overflow-auto"
        >
          <ul
            className={`conveyor flex landscape:w-full landscape:flex-col portrait:h-full portrait:w-max ${
              l % 2 === 1 ? "conveyor-reverse" : ""
            }`}
            style={
              {
                "--conveyor-duration": `${CONVEYOR_SECONDS}s`,
              } as React.CSSProperties
            }
          >
            {/* The second copy is for the seamless loop only: hidden from
                assistive tech and the tab order. */}
            {[0, 1].map((copy) =>
              lane.map((photo) => (
                <li
                  key={`${copy}-${photo.id}`}
                  aria-hidden={copy === 1 || undefined}
                  inert={copy === 1}
                  className="shrink-0 landscape:mb-2 landscape:w-full portrait:mr-2 portrait:h-full sm:landscape:mb-3 sm:portrait:mr-3"
                  style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
                >
                  <Tile
                    photo={photo}
                    sizes="(orientation: landscape) 34vw, 60vw"
                    selected={selectedId === photo.id}
                    onClick={() => toggle(photo)}
                  />
                </li>
              )),
            )}
          </ul>
        </div>
      ))}
    </div>
  );
}
