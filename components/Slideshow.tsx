"use client";

import {
  Children,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/** Duration of the slide transition; the background shader animates in step. */
export const SLIDE_TRANSITION_MS = 700;

const CurrentSlideContext = createContext(0);

/** Index of the slide on screen, for content (like the background) that reacts to it. */
export const useCurrentSlide = () => useContext(CurrentSlideContext);

const SlideNavContext = createContext<{ next: () => void }>({
  next: () => {},
});

/** Slide navigation, for content (like the background's wordmark) that moves slides. */
export const useSlideNav = () => useContext(SlideNavContext);

/** Minimum time between wheel-driven slide changes, so one flick moves one slide. */
const WHEEL_COOLDOWN_MS = 800;
/** Vertical swipe distance (px) that counts as a slide change on touch screens. */
const SWIPE_THRESHOLD = 50;

function Chevron({ direction }: { direction: "up" | "down" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={direction === "up" ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
    </svg>
  );
}

/**
 * Full-viewport vertical slideshow. Slides are stacked and moved with a transform,
 * so the page never scrolls and shows no scrollbar. Navigate with the chevrons or
 * dots (center-right), arrow / Page keys, the mouse wheel, or a vertical swipe.
 *
 * Slides are transparent to the pointer so the background stays interactive; give
 * anything clickable inside a slide `pointer-events-auto`.
 */
export default function Slideshow({
  children,
  background,
}: {
  children: React.ReactNode;
  /** Fixed layer behind every slide; it can read the slide with useCurrentSlide(). */
  background?: React.ReactNode;
}) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const [current, setCurrent] = useState(0);

  const goTo = useCallback(
    (i: number) => setCurrent(Math.max(0, Math.min(count - 1, i))),
    [count],
  );
  const next = useCallback(
    () => setCurrent((c) => Math.min(count - 1, c + 1)),
    [count],
  );
  const prev = useCallback(() => setCurrent((c) => Math.max(0, c - 1)), []);
  const nav = useMemo(() => ({ next }), [next]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowDown", "PageDown", " "].includes(e.key)) {
        e.preventDefault();
        next();
      } else if (["ArrowUp", "PageUp"].includes(e.key)) {
        e.preventDefault();
        prev();
      } else if (e.key === "Home") goTo(0);
      else if (e.key === "End") goTo(count - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, goTo, count]);

  const lastWheel = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) < 10) return;
    const now = performance.now();
    if (now - lastWheel.current < WHEEL_COOLDOWN_MS) return;
    lastWheel.current = now;
    if (e.deltaY > 0) next();
    else prev();
  };

  const touchStartY = useRef<number | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const dy = touchStartY.current - e.changedTouches[0].clientY;
    touchStartY.current = null;
    if (dy > SWIPE_THRESHOLD) next();
    else if (dy < -SWIPE_THRESHOLD) prev();
  };

  const buttonClass =
    "rounded-full p-1.5 transition-opacity hover:bg-white/15 disabled:pointer-events-none disabled:opacity-30";

  return (
    <CurrentSlideContext value={current}>
      <SlideNavContext value={nav}>
        <main
          className="relative h-dvh w-full overflow-hidden"
          onWheel={onWheel}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {background && <div className="absolute inset-0">{background}</div>}

          <div
            className="pointer-events-none relative h-full w-full transition-transform ease-[cubic-bezier(0.65,0,0.35,1)] motion-reduce:transition-none"
            style={{
              transform: `translateY(-${current * 100}%)`,
              transitionDuration: `${SLIDE_TRANSITION_MS}ms`,
            }}
          >
            {slides.map((slide, i) => (
              <section
                key={i}
                className="relative h-full w-full overflow-hidden"
                aria-roledescription="slide"
                aria-label={`Slide ${i + 1} of ${count}`}
                aria-hidden={i !== current}
                inert={i !== current}
              >
                {slide}
              </section>
            ))}
          </div>

          {/* Indicator: center-right. Always white; the shadow keeps it visible on light photos.
              On phones and other small or portrait screens, the first slide hides it and
              shows the down arrow below instead. */}
          <nav
            aria-label="Slides"
            className={`absolute right-4 top-1/2 z-10 flex -translate-y-1/2 flex-col items-center gap-3 text-white drop-shadow-[0_1px_2px_rgb(0_0_0/0.6)] sm:right-6 ${
              current === 0 ? "max-md:hidden portrait:hidden" : ""
            }`}
          >
            <button
              type="button"
              onClick={prev}
              disabled={current === 0}
              aria-label="Previous slide"
              className={buttonClass}
            >
              <Chevron direction="up" />
            </button>
            <ol className="flex flex-col items-center gap-2">
              {slides.map((_, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-label={`Go to slide ${i + 1}`}
                    aria-current={i === current ? "true" : undefined}
                    className="flex h-6 w-6 items-center justify-center"
                  >
                    <span
                      className={`block w-1.5 rounded-full bg-current transition-all duration-300 ${
                        i === current
                          ? "h-5 opacity-100"
                          : "h-1.5 opacity-50 hover:opacity-80"
                      }`}
                    />
                  </button>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={next}
              disabled={current === count - 1}
              aria-label="Next slide"
              className={buttonClass}
            >
              <Chevron direction="down" />
            </button>
          </nav>

          {/* Small or portrait screens, first slide: one down arrow, bottom center. */}
          {current === 0 && count > 1 && (
            <button
              type="button"
              onClick={next}
              aria-label="Next slide"
              className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 z-10 hidden -translate-x-1/2 animate-bounce rounded-full bg-black/25 p-3 text-white drop-shadow-[0_1px_2px_rgb(0_0_0/0.6)] backdrop-blur-sm transition-colors hover:bg-black/40 motion-reduce:animate-none max-md:flex portrait:flex"
            >
              <Chevron direction="down" />
            </button>
          )}
        </main>
      </SlideNavContext>
    </CurrentSlideContext>
  );
}
