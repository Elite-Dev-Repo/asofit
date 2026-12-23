// Same-origin proxy for the MediaPipe segmentation runtime + model, so
// the browser never depends on a third-party CDN being reachable.
// Allowlist only: pinned @mediapipe/tasks-vision wasm files and the
// selfie_segmenter model. Long cache: these assets are immutable.
const WASM_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
const ALLOWED = new Set([
  "vision_wasm_internal.js",
  "vision_wasm_internal.wasm",
  "vision_wasm_module_internal.js",
  "vision_wasm_module_internal.wasm",
  "vision_wasm_nosimd_internal.js",
  "vision_wasm_nosimd_internal.wasm",
]);

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const joined = path.join("/");
  let upstream: string;
  if (joined === "selfie_segmenter.tflite") upstream = MODEL_URL;
  else if (joined.startsWith("wasm/") && ALLOWED.has(joined.slice(5))) upstream = `${WASM_BASE}/${joined.slice(5)}`;
  else return new Response("not found", { status: 404 });
  const res = await fetch(upstream);
  if (!res.ok || !res.body) return new Response("upstream error", { status: 502 });
  const type = joined.endsWith(".wasm")
    ? "application/wasm"
    : joined.endsWith(".js")
      ? "text/javascript"
      : "application/octet-stream";
  return new Response(res.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
