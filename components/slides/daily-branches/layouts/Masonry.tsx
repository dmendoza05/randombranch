"use client";

import type { DailyPhoto } from "../photos";
import { usePhotoBackdrop } from "../backdrop";
import { Tile } from "../Tile";
import { useSize } from "../util";

/** Gap between masonry tiles, px. */
const MASONRY_GAP = 10;
/** Narrowest masonry column worth drawing, px. */
const MIN_COLUMN = 90;

type MasonryPlan = { columns: DailyPhoto[][]; columnWidth: number };

/**
 * Splits photos into columns that fill a width × height box. Each column is the
 * box's height, so its photos are stretched or squeezed to fit, and drawn with
 * object-cover; the plan picks the column count whose worst column needs the
 * least of that, so photos keep close to their own shapes (portrait tall,
 * landscape wide). Photos go tallest first into the shortest column, then each
 * column keeps the list's order.
 */
function planMasonry(
  photos: DailyPhoto[],
  width: number,
  height: number,
): MasonryPlan {
  let best: (MasonryPlan & { misfit: number }) | null = null;
  const order = photos
    .map((photo, i) => ({ photo, i, ratio: photo.height / photo.width }))
    .sort((a, b) => b.ratio - a.ratio);

  for (let count = 1; count <= Math.min(6, photos.length); count++) {
    const columnWidth = (width - MASONRY_GAP * (count - 1)) / count;
    if (count > 1 && columnWidth < MIN_COLUMN) break;

    const cols = Array.from({ length: count }, () => ({
      items: [] as typeof order,
      height: -MASONRY_GAP,
    }));
    for (const item of order) {
      const col = cols.reduce((a, b) => (b.height < a.height ? b : a));
      col.items.push(item);
      col.height += item.ratio * columnWidth + MASONRY_GAP;
    }

    // How far the worst column is scaled to fill the height: 1 = exact fit.
    let misfit = 1;
    for (const col of cols) {
      if (!col.items.length) continue;
      const gaps = MASONRY_GAP * (col.items.length - 1);
      const natural = col.height - gaps;
      const scale = (height - gaps) / natural;
      misfit = Math.max(misfit, scale, 1 / scale);
    }

    if (!best || misfit < best.misfit) {
      best = {
        misfit,
        columnWidth,
        columns: cols
          .filter((c) => c.items.length)
          .map((c) => c.items.sort((a, b) => a.i - b.i).map((it) => it.photo)),
      };
    }
  }
  return best ?? { columns: [photos], columnWidth: width };
}

/**
 * Layout 2: masonry. Columns of photos at close to their own aspect ratios, sized
 * so the whole set fills the slide (see planMasonry). Clicking a photo fills the
 * page's background with it (again to clear it).
 */
export default function Masonry({ photos }: { photos: DailyPhoto[] }) {
  const { selectedId, toggle } = usePhotoBackdrop();
  const [ref, size] = useSize<HTMLDivElement>();
  const plan = size && planMasonry(photos, size.width, size.height);
  return (
    <div ref={ref} className="flex min-h-0 flex-1" style={{ gap: MASONRY_GAP }}>
      {plan?.columns.map((column, c) => (
        <ul
          key={c}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
          style={{ gap: MASONRY_GAP }}
        >
          {column.map((photo) => (
            // Heights share the column in proportion to each photo's own height
            // at the column's width, so each tile keeps close to its photo's shape.
            <li
              key={photo.id}
              className="min-h-0 basis-0"
              style={{ flexGrow: photo.height / photo.width }}
            >
              <Tile
                photo={photo}
                sizes={`${Math.ceil(plan.columnWidth)}px`}
                selected={selectedId === photo.id}
                onClick={() => toggle(photo)}
              />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
