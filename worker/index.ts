// Worker entry: serves /images/* from the R2 bucket bound as IMAGES and
// passes every other request to the static Next.js export (ASSETS).
// Only /images/* reaches this code first (see run_worker_first in wrangler.jsonc).
// The daily cron trigger refreshes the Unsplash picks (see ./unsplash.ts).

import { isPrivateKey, refreshDailyPhotos, TRACK_PREFIX, trackDownload } from "./unsplash";

const PREFIX = "/images/";

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    if (!url.pathname.startsWith(PREFIX)) {
      return env.ASSETS.fetch(request);
    }

    const path = url.pathname.slice(PREFIX.length);
    if (path.startsWith(TRACK_PREFIX)) {
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
      }
      return trackDownload(env, decodeURIComponent(path.slice(TRACK_PREFIX.length)));
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }

    const key = decodeURIComponent(path);
    if (!key || isPrivateKey(key)) return new Response("Not Found", { status: 404 });

    const object = await env.IMAGES.get(key, {
      onlyIf: request.headers,
      range: request.headers,
    });
    if (object === null) return new Response("Not Found", { status: 404 });

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("accept-ranges", "bytes");
    if (!headers.has("cache-control")) {
      headers.set("cache-control", "public, max-age=31536000, immutable");
    }

    // Conditional request matched (e.g. If-None-Match): no body returned.
    if (!("body" in object)) {
      return new Response(null, { status: 304, headers });
    }

    const range = object.range as { offset?: number; length?: number } | undefined;
    if (range && request.headers.has("range")) {
      const offset = range.offset ?? 0;
      const length = range.length ?? object.size - offset;
      headers.set(
        "content-range",
        `bytes ${offset}-${offset + length - 1}/${object.size}`,
      );
      return new Response(request.method === "HEAD" ? null : object.body, {
        status: 206,
        headers,
      });
    }

    return new Response(request.method === "HEAD" ? null : object.body, {
      headers,
    });
  },

  async scheduled(_controller, env): Promise<void> {
    await refreshDailyPhotos(env);
  },
} satisfies ExportedHandler<Env>;
