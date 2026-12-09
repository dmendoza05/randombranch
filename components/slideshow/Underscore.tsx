"use client";

import { createContext, useContext, useEffect, useState } from "react";

// The underscore in the "randombranch" wordmark (drawn by DistantBeacon) sits at one
// of WORD.length + 1 positions. Each position has a name, which the rest of the app
// can check with useUnderscore() to react to it.

export const WORD = "randombranch";

/**
 * One value per underscore position, in order: index 0 = "_randombranch",
 * index 1 = "r_andombranch", ... index 12 = "randombranch_". Named after the
 * position's palette in components/beacon/palette.ts. Keep exactly WORD.length + 1 entries.
 */
export const UNDERSCORE_POSITIONS = [
  "dusk",
  "ocean",
  "forest",
  "ember",
  "aurora",
  "candy",
  "citrus",
  "grape",
  "rose-gold",
  "electric",
  "sunset-sea",
  "berry-mint",
  "steel",
] as const;

export type UnderscorePosition = (typeof UNDERSCORE_POSITIONS)[number];

if (UNDERSCORE_POSITIONS.length !== WORD.length + 1) {
  throw new Error(
    "UNDERSCORE_POSITIONS needs one entry per underscore position",
  );
}

/** The wordmark with the underscore at `index`. */
export const underscoreText = (index: number) =>
  `${WORD.slice(0, index)}_${WORD.slice(index)}`;

type UnderscoreState = {
  /** 0..WORD.length, or null until the browser has picked one. */
  index: number | null;
  /** The position's value, e.g. "ocean", or null until picked. */
  position: UnderscorePosition | null;
  setIndex: (index: number) => void;
};

const UnderscoreContext = createContext<UnderscoreState>({
  index: null,
  position: null,
  setIndex: () => {},
});

/** The current underscore position, e.g. `useUnderscore().position === "ocean"`. */
export const useUnderscore = () => useContext(UnderscoreContext);

/**
 * Holds the underscore position for the page. It starts at a random position,
 * picked once in the browser after hydration (so server and client HTML agree),
 * and DistantBeacon moves it as the pointer hovers the letters.
 */
export function UnderscoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [index, setIndex] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- random pick must wait for the browser
    setIndex(Math.floor(Math.random() * UNDERSCORE_POSITIONS.length));
  }, []);

  return (
    <UnderscoreContext
      value={{
        index,
        position: index === null ? null : UNDERSCORE_POSITIONS[index],
        setIndex,
      }}
    >
      {children}
    </UnderscoreContext>
  );
}
