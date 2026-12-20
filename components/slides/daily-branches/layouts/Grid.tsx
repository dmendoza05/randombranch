"use client";

import { type DailyPhoto } from "../photos";
import { usePhotoBackdrop } from "../backdrop";
import { Tile, GRID } from "../Tile";

/**
 * Layout 0: an even grid, 5×2 on wide screens and 2×5 on narrow ones. Clicking a
 * photo fills the page's background with it (again to clear it).
 */
export default function Grid({ photos }: { photos: DailyPhoto[] }) {
  const { selectedId, toggle } = usePhotoBackdrop();
  return (
    <ul className={GRID}>
      {photos.map((photo) => (
        <li key={photo.id} className="min-h-0">
          <Tile
            photo={photo}
            sizes="(min-width: 768px) 20vw, 50vw"
            selected={selectedId === photo.id}
            onClick={() => toggle(photo)}
          />
        </li>
      ))}
    </ul>
  );
}
