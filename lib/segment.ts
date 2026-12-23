// ML person segmentation in the browser: MediaPipe ImageSegmenter
// (@mediapipe/tasks-vision, Apache-2.0) with the selfie_segmenter model
// (float16, ~244 KB). Runtime + model are served same-origin via
// /api/mp (pinned upstream, immutable cache) so no third-party CDN
// needs to be reachable from the visitor's browser. Chosen over @imgly/background-removal (AGPL, ~40 MB of
// model resources) and MODNet via @huggingface/transformers (6.6 MB
// quantized model + ONNX runtime) for size and licence.
const WASM_CDN = "/api/mp/wasm";
const MODEL_URL = "/api/mp/selfie_segmenter.tflite";

type Segmenter = {
  segment: (img: HTMLImageElement | HTMLCanvasElement) => {
    categoryMask?: { getAsUint8Array: () => Uint8Array; width: number; height: number; close?: () => void };
    close?: () => void;
  };
};
let pending: Promise<Segmenter> | null = null;
let loaded = false;
let announced = false;

export function segmentationReady() { return loaded; }

export function loadSegmenter(onStep?: (s: string) => void): Promise<Segmenter> {
  if (!pending) {
    pending = (async () => {
      if (!announced) { announced = true; onStep?.("Agent: loading segmentation model (first run only, then cached)…"); }
      const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
      const seg = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
        runningMode: "IMAGE",
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      });
      loaded = true;
      onStep?.("Agent: segmentation model ready — cutting you out of the background with ML, not colour guessing.");
      return seg as unknown as Segmenter;
    })();
    pending.catch(() => { pending = null; });
  }
  return pending;
}

// Person mask (1 = person) resampled to w x h, or null on any failure.
export async function mlPersonMask(
  img: HTMLImageElement, w: number, h: number, onStep?: (s: string) => void,
): Promise<Uint8Array | null> {
  try {
    const seg = await loadSegmenter(onStep);
    const result = seg.segment(img);
    const cm = result.categoryMask;
    if (!cm) return null;
    const raw = cm.getAsUint8Array();
    const mw = cm.width, mh = cm.height;
    const mask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const sy = Math.min(mh - 1, Math.floor((y / h) * mh));
      for (let x = 0; x < w; x++) {
        const sx = Math.min(mw - 1, Math.floor((x / w) * mw));
        mask[y * w + x] = raw[sy * mw + sx] === 0 ? 1 : 0; // selfie_segmenter: 0 = person, 255 = background
      }
    }
    cm.close?.(); result.close?.();
    return mask;
  } catch {
    return null;
  }
}
