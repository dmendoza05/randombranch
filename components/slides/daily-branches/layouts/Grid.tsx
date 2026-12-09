"use client";

import { type DailyPhoto } from "../photos";
import { Tile, GRID } from "../Tile";

/** Layout 0: an even grid, 5×2 on wide screens and 2×5 on narrow ones. */
export default function Grid({ photos }: { photos: DailyPhoto[] }) {
  return (
    <ul className={GRID}>
      {photos.map((photo) => (
        <li key={photo.id} className="min-h-0">
          <Tile photo={photo} sizes="(min-width: 768px) 20vw, 50vw" />
        </li>
      ))}
    </ul>
  );
}
