"use client";

import type { ShaderInstance } from "shaders/js";
import { useCallback, useEffect, useRef, useState } from "react";
import { type DailyPhoto, sized } from "../photos";
import { UnsplashCredit } from "../Tile";
import "./Channel.css";

/** Width the TV loads each photo at (the shader samples it; Unsplash resizes it). */
const CHANNEL_PHOTO_WIDTH = 1600;
/** Milliseconds of static between two channels. */
const CHANNEL_BURST_MS = 380;
/** Share of the burst (0–1) at which the picture changes: the static's peak. */
const CHANNEL_BURST_PEAK = 0.3;
/** Milliseconds without a channel change before the TV starts surfing. */
const CHANNEL_IDLE_MS = 8000;
/** Milliseconds per channel once it's surfing. */
const CHANNEL_SURF_MS = 5000;

type ChannelShader = ShaderInstance;

/** A photo at the size the TV loads it. */
const channelUrl = (p: DailyPhoto) => sized(p.url, CHANNEL_PHOTO_WIDTH);

/**
 * The TV's layer tree for createShader: the photo, then effects that each apply
 * to everything before them (VHS tape noise and Glitch, at rest until a channel
 * change; a slight curve of the glass; the CRT's phosphor, scanlines and vignette).
 */
const channelComposition = (url: string) => ({
  components: [
    {
      type: "ImageTexture",
      id: "photo",
      props: { url, objectFit: "cover" },
    },
    {
      type: "VHS",
      id: "vhs",
      props: { wobble: 0, scanlineNoise: 0.08, smear: 0.15, speed: 1.4 },
    },
    {
      type: "Glitch",
      id: "glitch",
      props: {
        intensity: 0,
        speed: 2.5,
        rgbShift: 8,
        blockDensity: 18,
        colorBarIntensity: 0.25,
        mirrorAmount: 0.2,
        scanlineIntensity: 0.4,
      },
    },
    {
      type: "Bend",
      id: "bend",
      props: { strength: 0.12, falloff: 0.35, edges: "stretch" },
    },
    {
      type: "CRTScreen",
      id: "crt",
      props: {
        pixelSize: 128,
        colorShift: 1.2,
        scanlineIntensity: 0.35,
        scanlineFrequency: 420,
        brightness: 1.15,
        contrast: 1.05,
        vignetteIntensity: 0.7,
        vignetteRadius: 0.55,
      },
    },
  ],
});

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Layout 7: an old CRT TV. Each photo is a channel, drawn through a shader
 * (channelComposition): scanlines, phosphor, a curved screen. Changing channel
 * bursts into tape static and glitch, and the new picture settles in. The TV
 * powers on when the slide first shows. An on-screen display names the channel
 * and the photographer, then fades like a channel banner (pointing at the
 * screen brings it back). Change channel with the buttons, ←/→, or 1–9 and 0;
 * left alone, the TV surfs on its own. Clicking the screen opens a menu: next
 * channel, previous channel, or the photo on Unsplash.
 * Without WebGPU the photo shows plainly under CSS scanlines.
 */
export default function Channel({ photos }: { photos: DailyPhoto[] }) {
  const n = photos.length;
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [channel, setChannel] = useState(0);
  const [shader, setShader] = useState<ChannelShader | null>(null);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);
  /** Set the first time the slide shows; the TV powers on then. */
  const [powered, setPowered] = useState(false);
  /** When the reader last changed channel, to start surfing after a while. */
  const lastTouch = useRef(0);
  const burstFrame = useRef(0);
  /** The channel a change in progress is heading to, so presses add up. */
  const heading = useRef<number | null>(null);
  const photo = photos[channel];
  const screenRef = useRef<HTMLDivElement>(null);
  const screenButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  /**
   * The channel menu, if open: where it opens (px in the screen), and whether
   * it opens to the left of and above that point, away from the near edges.
   */
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    flipX: boolean;
    flipY: boolean;
  } | null>(null);

  // Only take keys, surf and power on while the slide is on screen. (The
  // shader pauses itself off screen.)
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.isIntersecting);
        if (entry.isIntersecting) setPowered(true);
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Mount the shader once, on the first channel.
  const firstUrl = useRef(channelUrl(photos[0]));
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    let cancelled = false;
    let created: ChannelShader | null = null;
    // Loaded here rather than imported, to keep the library out of the page's
    // first load (like the background shader).
    import("shaders/js")
      .then(({ createShader }) =>
        createShader(el, channelComposition(firstUrl.current), {
          onError: () => setFailed(true),
        }),
      )
      .then((s) => {
        if (cancelled) return s.destroy();
        created = s;
        // Let the first frames paint before the plain photo underneath goes.
        requestAnimationFrame(() => requestAnimationFrame(() => setShader(s)));
      })
      .catch(() => setFailed(true)); // no WebGPU: the plain photo stays
    return () => {
      cancelled = true;
      cancelAnimationFrame(burstFrame.current);
      created?.destroy();
    };
  }, []);

  // The shader shows the channel on screen.
  useEffect(() => {
    shader?.update("photo", { url: channelUrl(photo) });
  }, [shader, photo]);

  // Load every channel up front, so changing is instant.
  useEffect(() => {
    for (const p of photos) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = channelUrl(p);
    }
  }, [photos]);

  /**
   * Changes to channel `to`: a burst of static, the picture changing at its
   * peak. Without the shader, or with reduced motion, it just changes.
   */
  const tune = useCallback(
    (to: number) => {
      to = ((to % n) + n) % n;
      heading.current = to;
      cancelAnimationFrame(burstFrame.current);
      if (!shader || prefersReducedMotion()) {
        heading.current = null;
        setChannel(to);
        return;
      }
      let start: number | null = null;
      let changed = false;
      const tick = (now: number) => {
        start ??= now;
        const p = Math.min(1, (now - start) / CHANNEL_BURST_MS);
        // Up fast to the peak, then a slower fade back to a clean picture.
        const s =
          p < CHANNEL_BURST_PEAK
            ? p / CHANNEL_BURST_PEAK
            : (1 - (p - CHANNEL_BURST_PEAK) / (1 - CHANNEL_BURST_PEAK)) ** 2;
        shader.update("glitch", { intensity: 0.95 * s });
        shader.update("vhs", { wobble: 4 * s, scanlineNoise: 0.08 + 0.9 * s });
        if (!changed && p >= CHANNEL_BURST_PEAK) {
          changed = true;
          heading.current = null;
          setChannel(to);
        }
        if (p < 1) burstFrame.current = requestAnimationFrame(tick);
      };
      burstFrame.current = requestAnimationFrame(tick);
    },
    [n, shader],
  );

  /** A channel change by the reader: holds off surfing for a while. */
  const press = useCallback(
    (to: (from: number) => number) => {
      lastTouch.current = performance.now();
      tune(to(heading.current ?? channel));
    },
    [tune, channel],
  );

  // ←/→ step; 1–9 and 0 (for 10) jump straight to a channel.
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element).closest?.("input, textarea")) return;
      if (e.key === "ArrowRight") press((c) => c + 1);
      else if (e.key === "ArrowLeft") press((c) => c - 1);
      else if (/^[0-9]$/.test(e.key)) {
        const to = e.key === "0" ? 9 : Number(e.key) - 1;
        if (to < n) press(() => to);
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, press, n]);

  // Left alone, the TV surfs: a new channel every so often.
  useEffect(() => {
    if (!visible || menu || prefersReducedMotion()) return;
    const timer = setInterval(() => {
      if (performance.now() - lastTouch.current < CHANNEL_IDLE_MS) return;
      if (heading.current === null) tune(channel + 1);
    }, CHANNEL_SURF_MS);
    return () => clearInterval(timer);
  }, [visible, menu, tune, channel]);

  /** Opens the menu at the pointer, or in the middle of the screen. */
  const openMenu = (at: { clientX: number; clientY: number } | null) => {
    const rect = screenRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = at ? at.clientX - rect.left : rect.width / 2;
    const y = at ? at.clientY - rect.top : rect.height / 2;
    setMenu({
      x,
      y,
      flipX: x > rect.width * 0.6,
      flipY: y > rect.height * 0.6,
    });
  };

  /** Closes the menu, handing focus back to the screen if asked. */
  const closeMenu = (refocus: boolean) => {
    setMenu(null);
    if (refocus) screenButtonRef.current?.focus({ preventScroll: true });
  };

  // Focus the first item when the menu opens; close it on a press elsewhere.
  useEffect(() => {
    if (!menu) return;
    menuRef.current
      ?.querySelector<HTMLElement>("[role=menuitem]")
      ?.focus({ preventScroll: true });
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [menu]);

  /**
   * Keys in the menu: ↑/↓ move between items, Escape closes, Tab leaves. They
   * stop here, so the slideshow and the channel keys don't see them.
   */
  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Tab") return setMenu(null);
    e.stopPropagation();
    const items = [
      ...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]"),
    ];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
    }
  };

  const menuItem =
    "flex items-center gap-2 px-3 py-2 text-left whitespace-nowrap outline-none hover:bg-[#9dffb0] hover:text-black hover:[text-shadow:none] focus-visible:bg-[#9dffb0] focus-visible:text-black focus-visible:[text-shadow:none]";

  const channelButton = (step: -1 | 1) => (
    <button
      type="button"
      aria-label={step < 0 ? "Previous channel" : "Next channel"}
      onClick={() => press((c) => c + step)}
      className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-full bg-black/40 px-3 py-2 font-mono text-xs tracking-widest text-white shadow-lg transition hover:bg-black/60 active:scale-95 sm:text-sm"
    >
      {step < 0 && <span aria-hidden>◀</span>}
      CH
      {step > 0 && <span aria-hidden>▶</span>}
    </button>
  );

  const osd =
    "pointer-events-none absolute font-mono tracking-widest text-[#9dffb0] uppercase [text-shadow:0_0_6px_rgb(120_255_150/0.8),0_0_1px_#000]";

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col gap-2 sm:gap-3">
      <div className="flex min-h-0 flex-1">
        {/* The screen: the shader, the plain photo under it until the shader
            draws (or for good, without WebGPU), the on-screen display, and a
            button over it all that opens the channel menu. */}
        <div
          ref={screenRef}
          className={`crt-screen pointer-events-auto relative min-h-0 flex-1 overflow-hidden rounded-[clamp(1rem,3vmin,2.5rem)] bg-black shadow-[0_20px_60px_rgb(0_0_0/0.6),inset_0_0_0_1px_rgb(255_255_255/0.08)] has-[>button:focus-visible]:outline-2 has-[>button:focus-visible]:outline-offset-4 has-[>button:focus-visible]:outline-white ${
            powered ? "crt-power-on" : "opacity-0"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={channelUrl(photo)}
            alt=""
            draggable={false}
            className={`crt-fallback absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
              shader && !failed ? "opacity-0" : "opacity-100"
            }`}
          />
          {/* Sized inline: without an inline size, createShader fixes the canvas
              at the size it measures on start, and during the power-on (scaled
              to a line) that's next to nothing, leaving the screen black. */}
          <canvas
            ref={canvasRef}
            style={{ width: "100%", height: "100%" }}
            className={`absolute inset-0 block h-full w-full ${failed ? "hidden" : ""}`}
          />
          {/* Without the shader, CSS scanlines stand in for the CRT. */}
          {(failed || !shader) && (
            <span className="crt-scanlines pointer-events-none absolute inset-0" />
          )}

          {/* On-screen display, keyed by the channel so it shows on each
              change, then fades (.osd-fade in Channel.css). */}
          <span
            key={`ch-${channel}`}
            className={`${osd} osd-fade top-[4%] right-[4%] text-[clamp(1rem,4vmin,2.25rem)]`}
            aria-hidden
          >
            CH {String(channel + 1).padStart(2, "0")}
          </span>
          <span
            key={`by-${channel}`}
            className={`${osd} osd-fade right-[4%] bottom-[5%] left-[4%] truncate text-[clamp(0.7rem,2vmin,1rem)]`}
            aria-hidden
          >
            ▸ {photo.author}
            {photo.alt ? ` · ${photo.alt}` : ""}
          </span>
          {/* The white flash of the tube lighting up. */}
          {powered && (
            <span className="crt-flash pointer-events-none absolute inset-0 bg-white" />
          )}

          {/* Clicking (or right-clicking) the screen opens the menu where it
              was clicked; Enter or Space opens it in the middle. */}
          <button
            ref={screenButtonRef}
            type="button"
            aria-haspopup="menu"
            aria-expanded={menu !== null}
            aria-label={`Channel ${channel + 1} of ${n}: photo by ${photo.author}${
              photo.alt ? `, ${photo.alt}` : ""
            }. Opens the channel menu; left and right arrows change channel.`}
            onClick={(e) => openMenu(e.detail === 0 ? null : e)}
            onContextMenu={(e) => {
              e.preventDefault();
              openMenu(e);
            }}
            className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-none"
          />

          {menu && (
            <div
              ref={menuRef}
              role="menu"
              aria-label="Channel menu"
              onKeyDown={onMenuKey}
              className="absolute z-20 flex min-w-[min(16rem,80%)] flex-col border border-[#9dffb0]/50 bg-black/80 p-1 font-mono text-xs tracking-widest text-[#9dffb0] uppercase shadow-[0_0_24px_rgb(120_255_150/0.25)] [text-shadow:0_0_6px_rgb(120_255_150/0.7)] sm:text-sm"
              style={{
                left: menu.x,
                top: menu.y,
                // Opens away from the edges it's near.
                transform: `translate(${menu.flipX ? "-100%" : "0"}, ${
                  menu.flipY ? "-100%" : "0"
                })`,
              }}
            >
              {(
                [
                  ["▶", "Next channel", 1],
                  ["◀", "Previous channel", -1],
                ] as const
              ).map(([icon, label, step]) => (
                <button
                  key={label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    press((c) => c + step);
                    closeMenu(true);
                  }}
                  className={menuItem}
                >
                  <span aria-hidden className="w-4">
                    {icon}
                  </span>
                  {label}
                </button>
              ))}
              <a
                role="menuitem"
                href={photo.photoUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => closeMenu(false)}
                className={menuItem}
              >
                <span aria-hidden className="w-4">
                  ↗
                </span>
                Go to Unsplash
              </a>
              <hr aria-hidden className="my-1 border-[#9dffb0]/30" />
              <button
                type="button"
                role="menuitem"
                onClick={() => closeMenu(true)}
                className={menuItem}
              >
                <span aria-hidden className="w-4">
                  ✕
                </span>
                Close
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Channel buttons, with the photographer's credit between them. */}
      <div className="flex items-center justify-between gap-3">
        {channelButton(-1)}
        <p
          className="min-w-0 truncate text-center font-mono text-xs text-white/80 drop-shadow sm:text-sm"
          aria-live="polite"
        >
          <a
            href={photo.photoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
          >
            Photo
          </a>{" "}
          by{" "}
          <a
            href={photo.authorUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pointer-events-auto underline-offset-2 hover:text-white hover:underline"
          >
            {photo.author}
          </a>
        </p>
        {channelButton(1)}
      </div>

      {/* The channel number and the Unsplash credit. */}
      <footer className="flex items-baseline justify-between gap-4 text-xs drop-shadow sm:text-sm">
        <p className="font-mono text-white/60">
          CH {String(channel + 1).padStart(2, "0")}/{String(n).padStart(2, "0")}
        </p>
        <UnsplashCredit />
      </footer>
    </div>
  );
}
