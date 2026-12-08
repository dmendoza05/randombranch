"use client";

import { createContext, useContext, useState } from "react";

// A photo that fills the page's background, drawn by the background layer
// (DistantBeacon) between the shader and the wordmark, so the wordmark stays on
// top. A slide sets it with useBackdrop (e.g. DailyBranches' bubbles layout).

export type BackdropPhoto = {
  id: string;
  src: string;
  srcSet: string;
  /** Shown while the photo loads. */
  color: string | null;
};

type BackdropState = {
  photo: BackdropPhoto | null;
  setPhoto: (photo: BackdropPhoto | null) => void;
};

const BackdropContext = createContext<BackdropState>({
  photo: null,
  setPhoto: () => {},
});

export const useBackdrop = () => useContext(BackdropContext);

export function BackdropProvider({ children }: { children: React.ReactNode }) {
  const [photo, setPhoto] = useState<BackdropPhoto | null>(null);
  return (
    <BackdropContext value={{ photo, setPhoto }}>{children}</BackdropContext>
  );
}

/**
 * The backdrop photo, filling its positioned parent. Photos shown so far stay
 * mounted, so switching cross-fades and each loads once. `visible` false fades
 * it out (e.g. on slides that don't use it).
 */
export function BackdropImages({ visible }: { visible: boolean }) {
  const { photo } = useBackdrop();
  const activeId = visible ? photo?.id : undefined;
  const [shown, setShown] = useState<BackdropPhoto[]>([]);
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(() => new Set());
  if (photo && !shown.some((p) => p.id === photo.id))
    setShown([...shown, photo]);

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {shown.map((p) => {
        const active = p.id === activeId;
        return (
          // Its colour fades in first; the photo fades in over it once loaded,
          // easing out of a slight zoom.
          <div
            key={p.id}
            className={`absolute inset-0 overflow-hidden transition-opacity duration-1000 ease-out motion-reduce:transition-none ${
              active ? "opacity-100" : "opacity-0"
            }`}
            style={p.color ? { backgroundColor: p.color } : undefined}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              draggable={false}
              src={p.src}
              srcSet={p.srcSet}
              sizes="100vw"
              alt=""
              onLoad={() => setLoaded((l) => new Set(l).add(p.id))}
              className={`h-full w-full object-cover transition-[opacity,scale] duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                loaded.has(p.id) ? "opacity-100" : "opacity-0"
              } ${active ? "scale-100" : "scale-105"}`}
            />
          </div>
        );
      })}
      {/* Keeps white text readable over any photo. */}
      <div
        className={`absolute inset-0 bg-linear-to-b from-black/45 via-transparent to-black/55 transition-opacity duration-1000 ease-out ${
          activeId ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}
