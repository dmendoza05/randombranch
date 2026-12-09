import { useEffect, useRef, useState } from "react";
import { createShader } from "shaders/js";
import { markShaderReady } from "@/components/preload";

/** Pause the shader after this long without user input; any input resumes it. */
const IDLE_PAUSE_MS = 15_000;

type ShaderInstance = Awaited<ReturnType<typeof createShader>>;

/** Props for each layer, keyed by the component id used in the composition. */
type LayerProps = {
  grid: Record<string, unknown>;
  band: Record<string, unknown>;
  text: Record<string, unknown>;
  mesh: Record<string, unknown>;
};

/** Distant Beacon's layer tree for createShader, with the given props. */
const composition = (p: LayerProps) => ({
  components: [
    {
      type: "Group",
      id: "base",
      children: [
        { type: "TriangularGrid", id: "grid", props: p.grid },
        { type: "LinearGradient", id: "band", props: p.band },
      ],
    },
    {
      type: "Group",
      id: "title",
      children: [{ type: "Text", id: "text", props: p.text }],
    },
    { type: "MeshGradient", id: "mesh", props: p.mesh },
  ],
});

/**
 * Mounts the shader on `canvas` once, then pushes each layer's props to it whenever
 * they change (compared by value, so unchanged layers are left alone).
 */
export function useShader(
  canvas: React.RefObject<HTMLCanvasElement | null>,
  layers: LayerProps,
) {
  const [instance, setInstance] = useState<ShaderInstance | null>(null);
  const latest = useRef(layers);
  // Runs before the mount effect below, so the shader starts with current props.
  useEffect(() => {
    latest.current = layers;
  });

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let cancelled = false;
    let created: ShaderInstance | null = null;
    createShader(el, composition(latest.current))
      .then((shader) => {
        if (cancelled) shader.destroy();
        else {
          created = shader;
          setInstance(shader);
          // Let the first frames paint before the Preloader fades.
          requestAnimationFrame(() => requestAnimationFrame(markShaderReady));
        }
      })
      .catch(markShaderReady); // no WebGPU: the page's gradient placeholder stays
    return () => {
      cancelled = true;
      created?.destroy();
    };
  }, [canvas]);

  const sent = useRef<Partial<Record<keyof LayerProps, string>>>({});
  useEffect(() => {
    if (!instance) return;
    for (const id of Object.keys(layers) as (keyof LayerProps)[]) {
      const json = JSON.stringify(layers[id]);
      if (sent.current[id] === json) continue;
      sent.current[id] = json;
      instance.update(id, layers[id]);
    }
  });

  return instance;
}

/**
 * Freezes the shader (last frame stays on screen) after IDLE_PAUSE_MS without input,
 * or while the tab is hidden; resumes on the next input.
 */
export function useIdlePause(shader: ShaderInstance | null) {
  useEffect(() => {
    if (!shader) return;
    let paused = false;
    let timer: ReturnType<typeof setTimeout>;
    const pause = () => {
      if (paused) return;
      paused = true;
      shader.pause();
    };
    const wake = () => {
      clearTimeout(timer);
      if (document.hidden) return pause();
      if (paused) {
        paused = false;
        shader.resume();
      }
      timer = setTimeout(pause, IDLE_PAUSE_MS);
    };
    const events = [
      "pointermove",
      "pointerdown",
      "keydown",
      "wheel",
      "touchstart",
      "resize",
    ] as const;
    for (const e of events) window.addEventListener(e, wake, { passive: true });
    document.addEventListener("visibilitychange", wake);
    wake();
    return () => {
      clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [shader]);
}
