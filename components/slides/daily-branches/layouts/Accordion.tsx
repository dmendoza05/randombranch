"use client";

import { useState } from "react";
import { type DailyPhoto } from "../photos";
import { usePhotoBackdrop } from "../backdrop";
import { Tile } from "../Tile";

/**
 * Layout 1: an accordion of strips, side by side on wide screens and stacked on
 * narrow ones. One strip is open at a time: the one under the mouse or keyboard
 * focus. On touch screens the first tap opens a strip. Clicking the open strip fills the
 * page's background with its photo (again to clear it).
 */
export default function Accordion({ photos }: { photos: DailyPhoto[] }) {
  const [open, setOpen] = useState(0);
  const { selectedId, toggle } = usePhotoBackdrop();
  return (
    <ul className="flex min-h-0 flex-1 flex-col gap-1.5 sm:gap-2 md:flex-row">
      {photos.map((photo, i) => (
        <li
          key={photo.id}
          className={`min-h-0 min-w-0 basis-0 transition-[flex-grow] duration-500 ease-out motion-reduce:transition-none ${
            i === open ? "grow-[8]" : "grow"
          }`}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse") setOpen(i);
          }}
          onFocus={(e) => {
            if (e.target.matches(":focus-visible")) setOpen(i);
          }}
        >
          <Tile
            photo={photo}
            sizes="(min-width: 768px) 60vw, 100vw"
            credit={i === open ? "always" : "never"}
            selected={selectedId === photo.id}
            onClick={() => (i === open ? toggle(photo) : setOpen(i))}
          />
        </li>
      ))}
    </ul>
  );
}
