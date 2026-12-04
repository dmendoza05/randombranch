// Lets the Preloader overlay wait for the background shader. A page that draws the
// shader marks itself with WAITS_FOR_SHADER; the shader calls markShaderReady once
// it has started (or failed, so the page's gradient placeholder shows instead).

/** Attribute on an element whose page should keep the Preloader up for the shader. */
export const WAITS_FOR_SHADER = "data-preload-shader";

let resolveShader: () => void;
const shaderReady = new Promise<void>((resolve) => {
  resolveShader = resolve;
});

export function markShaderReady() {
  resolveShader();
}

/** Resolves once the shader has started, or at once if this page has none. */
export function whenShaderReady(): Promise<void> {
  if (!document.querySelector(`[${WAITS_FOR_SHADER}]`)) return Promise.resolve();
  return shaderReady;
}
