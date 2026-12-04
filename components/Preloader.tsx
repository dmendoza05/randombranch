"use client";

import { useEffect, useState } from "react";
import { whenShaderReady } from "./preload";

const TEXT = "_hello_world";
/** Delay before the first keystroke, and between keystrokes. */
const START_DELAY_MS = 250;
const KEYSTROKE_MS = 85;
/** Pause on the finished text before the overlay may leave. */
const HOLD_MS = 450;
/** Never keep the page covered longer than this, whatever is still loading. */
const MAX_WAIT_MS = 6000;
const FADE_MS = 500;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const pageLoaded = () =>
  document.readyState === "complete"
    ? Promise.resolve()
    : new Promise<void>((r) => window.addEventListener("load", () => r(), { once: true }));

/**
 * Full-screen gray overlay shown on the first page load: types TEXT like a terminal,
 * then fades out once the page, its fonts and its shader are ready. It is rendered
 * by the root layout, so client-side navigation never shows it again.
 */
export default function Preloader() {
  const [typed, setTyped] = useState(0);
  const [phase, setPhase] = useState<"typing" | "leaving" | "gone">("typing");

  useEffect(() => {
    let cancelled = false;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const typing = (async () => {
      if (reduceMotion) {
        setTyped(TEXT.length);
        return;
      }
      await sleep(START_DELAY_MS);
      for (let i = 1; i <= TEXT.length && !cancelled; i++) {
        setTyped(i);
        await sleep(KEYSTROKE_MS);
      }
      await sleep(HOLD_MS);
    })();

    const ready = Promise.all([pageLoaded(), document.fonts.ready, whenShaderReady()]);

    Promise.all([typing, Promise.race([ready, sleep(MAX_WAIT_MS)])]).then(async () => {
      if (cancelled) return;
      setPhase("leaving");
      await sleep(FADE_MS);
      if (!cancelled) setPhase("gone");
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      role="status"
      aria-label="Loading"
      className={`preloader fixed inset-0 z-50 flex items-center justify-center bg-zinc-800 font-mono text-zinc-100 transition-opacity ease-out ${
        phase === "leaving" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      <p className="text-2xl tracking-tight sm:text-4xl" aria-hidden>
        <span className="text-zinc-500">&gt; </span>
        {TEXT.slice(0, typed)}
        <span className="preloader-caret ml-0.5 inline-block h-[1em] w-[0.55em] translate-y-[0.15em] bg-zinc-100" />
      </p>
      {/* Without JavaScript nothing would ever dismiss the overlay. */}
      <noscript>
        <style>{".preloader{display:none!important}"}</style>
      </noscript>
    </div>
  );
}
