"use client";

import { useCallback, useEffect, useState } from "react";
import { type BackdropPhoto, useBackdrop } from "@/components/slideshow/Backdrop";
import { type DailyPhoto, sized, BACKDROP_WIDTHS } from "./photos";

/** A daily photo as the page's background (Backdrop). */
export function toBackdrop(photo: DailyPhoto): BackdropPhoto {
  return {
    id: photo.id,
    src: sized(photo.url, 1920),
    srcSet: BACKDROP_WIDTHS.map((w) => `${sized(photo.url, w)} ${w}w`).join(
      ", ",
    ),
    color: photo.color,
  };
}

/**
 * A photo picked to fill the page's background. `toggle` picks a photo, or
 * clears it when it's already the one picked; `select` picks it either way.
 * Cleared when the layout unmounts.
 */
export function usePhotoBackdrop() {
  const { setPhoto } = useBackdrop();
  const [selected, setSelected] = useState<DailyPhoto | null>(null);
  useEffect(() => {
    setPhoto(selected ? toBackdrop(selected) : null);
  }, [selected, setPhoto]);
  useEffect(() => () => setPhoto(null), [setPhoto]);
  const toggle = useCallback(
    (photo: DailyPhoto) =>
      setSelected((s) => (s?.id === photo.id ? null : photo)),
    [],
  );
  const select = useCallback((photo: DailyPhoto) => setSelected(photo), []);
  return { selectedId: selected?.id ?? null, toggle, select };
}
