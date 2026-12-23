// In-browser pixel-analysis agent. No hosted LLM: it reads the actual
// pixels of the cloth photo, the person's photos and the dressed views,
// then hands measurements to the SVG constructor.
export type RGB = [number, number, number];
import { traceView, clothTexture, TracedView } from "./likeness";
export interface Analysis {
  traced: TracedView[];
  clothTexture: string;
  likeness: boolean;
  demo: boolean;
  palette: string[];
  skin: string;
  hair: string;
  shoulder: number; // widths as ratio of body height
  waist: number;
  hip: number;
  hem: "long" | "midi" | "short";
  sleeves: "wide" | "normal" | "none";
  log: string[];
}
const hex = (c: RGB) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

async function pixels(src: string, max = 260) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error("image load")); img.src = src; });
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(2, Math.round(img.naturalWidth * s)), h = Math.max(2, Math.round(img.naturalHeight * s));
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return { data: ctx.getImageData(0, 0, w, h).data, w, h };
}
type Px = Awaited<ReturnType<typeof pixels>>;
const at = (p: Px, x: number, y: number): RGB => { const i = (y * p.w + x) * 4; return [p.data[i], p.data[i + 1], p.data[i + 2]]; };

function background(p: Px): RGB {
  const pts: RGB[] = [];
  for (const [x, y] of [[2, 2], [p.w - 3, 2], [2, p.h - 3], [p.w - 3, p.h - 3], [p.w >> 1, 2]] as const) pts.push(at(p, x, y));
  return [0, 1, 2].map((c) => pts.map((q) => q[c]).sort((a, b) => a - b)[2]) as RGB;
}
function mask(p: Px) {
  const bg = background(p); const m = new Uint8Array(p.w * p.h);
  let minX = p.w, maxX = 0, minY = p.h, maxY = 0;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (dist(at(p, x, y), bg) > 38) { m[y * p.w + x] = 1; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  if (maxX <= minX) { minX = 0; maxX = p.w - 1; minY = 0; maxY = p.h - 1; }
  return { m, minX, maxX, minY, maxY, bg };
}
function palette(p: Px, m: Uint8Array, n = 5): RGB[] {
  const buckets = new Map<string, { c: RGB; n: number }>();
  for (let y = 0; y < p.h; y += 2) for (let x = 0; x < p.w; x += 2) {
    if (!m[y * p.w + x]) continue;
    const c = at(p, x, y);
    const key = c.map((v) => Math.round(v / 36)).join(",");
    const b = buckets.get(key) || { c: [0, 0, 0] as RGB, n: 0 };
    b.c = [b.c[0] + c[0], b.c[1] + c[1], b.c[2] + c[2]]; b.n++; buckets.set(key, b);
  }
  const sorted = [...buckets.values()].sort((a, b) => b.n - a.n)
    .map((b) => b.c.map((v) => v / b.n) as RGB);
  const out: RGB[] = [];
  for (const c of sorted) { if (out.every((o) => dist(o, c) > 55)) out.push(c); if (out.length >= n) break; }
  return out.length ? out : [[180, 60, 40]];
}
function medianColor(list: RGB[], fallback: RGB): RGB {
  if (!list.length) return fallback;
  return [0, 1, 2].map((c) => list.map((q) => q[c]).sort((a, b) => a - b)[list.length >> 1]) as RGB;
}
const isSkin = (c: RGB) => c[0] > 60 && c[0] > c[1] && c[1] >= c[2] - 8 && c[0] - c[2] > 18 && c[0] - c[2] < 130;

export async function analyze(clothSrc: string, previews: Partial<Record<string, string>>, dressed: Record<string, string>, demo: boolean, onStep: (s: string) => void): Promise<Analysis> {
  const personSrc = previews.front!;
  const dressedSrc = dressed.front || clothSrc;
  const log: string[] = [];
  const step = async (s: string) => { log.push(s); onStep(s); await new Promise((r) => setTimeout(r, 260)); };

  await step("Agent: reading your cloth photo…");
  const cloth = await pixels(clothSrc);
  const cm = mask(cloth);
  const pal = palette(cloth, cm.m);
  await step(`Agent: cloth palette locked — ${pal.length} colours sampled from the fabric.`);

  await step("Agent: measuring your proportions from the front photo…");
  const person = await pixels(personSrc);
  const pm = mask(person);
  const bh = Math.max(1, pm.maxY - pm.minY);
  const rowWidth = (frac: number) => {
    const y = Math.min(person.h - 1, Math.round(pm.minY + bh * frac));
    let lo = person.w, hi = -1;
    for (let x = 0; x < person.w; x++) if (pm.m[y * person.w + x]) { if (x < lo) lo = x; hi = x; }
    return hi < 0 ? 0.2 : (hi - lo) / bh;
  };
  const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v || (a + b) / 2));
  const shoulder = clamp(rowWidth(0.24), 0.16, 0.42);
  const waist = clamp(rowWidth(0.46), 0.12, 0.36);
  const hip = clamp(rowWidth(0.58), 0.14, 0.4);
  await step(`Agent: shoulder ${(shoulder * 100).toFixed(0)} · waist ${(waist * 100).toFixed(0)} · hip ${(hip * 100).toFixed(0)} (per 100 of height).`);

  await step("Agent: sampling skin tone and hair…");
  const skins: RGB[] = [], hairs: RGB[] = [];
  const cx = (pm.minX + pm.maxX) / 2, bw = pm.maxX - pm.minX;
  for (let y = pm.minY; y < pm.minY + bh * 0.3; y++) for (let x = Math.round(cx - bw * 0.22); x < cx + bw * 0.22; x++) {
    if (x < 0 || x >= person.w || !pm.m[y * person.w + x]) continue;
    const c = at(person, x, y);
    if (y < pm.minY + bh * 0.1 && c[0] + c[1] + c[2] < 260) hairs.push(c);
    else if (isSkin(c)) skins.push(c);
  }
  const skin = medianColor(skins, [122, 82, 58]);
  const hair = medianColor(hairs, [24, 18, 14]);

  let hem: Analysis["hem"] = "long", sleeves: Analysis["sleeves"] = "normal";
  if (!demo) {
    await step("Agent: reading the dressed view — hem length and sleeves…");
    try {
      const dressed = await pixels(dressedSrc);
      const dm = mask(dressed); const dh = Math.max(1, dm.maxY - dm.minY);
      let lowest = 0;
      for (let y = dm.minY; y <= dm.maxY; y++) {
        let hits = 0, total = 0;
        for (let x = dm.minX; x <= dm.maxX; x += 2) if (dm.m[y * dressed.w + x]) { total++; if (pal.some((c) => dist(at(dressed, x, y), c) < 70)) hits++; }
        if (total > 4 && hits / total > 0.35) lowest = (y - dm.minY) / dh;
      }
      hem = lowest > 0.78 ? "long" : lowest > 0.6 ? "midi" : lowest > 0.35 ? "short" : "long";
      const sy = Math.round(dm.minY + dh * 0.3);
      let lo = dressed.w, hi = -1;
      for (let x = 0; x < dressed.w; x++) if (dm.m[sy * dressed.w + x] && pal.some((c) => dist(at(dressed, x, sy), c) < 70)) { if (x < lo) lo = x; hi = x; }
      const sleeveRatio = hi < 0 ? 0 : (hi - lo) / dh;
      sleeves = sleeveRatio > 0.42 ? "wide" : sleeveRatio > 0.2 ? "normal" : "none";
    } catch { /* keep defaults */ }
  } else {
    await step("Agent: demo mode — using a long drape with normal sleeves.");
  }
  await step(`Agent: garment read — ${hem} hem, ${sleeves} sleeves.`);
  await step("Agent: tracing your silhouette from each photo with ML segmentation…");
  const traced: TracedView[] = [];
  for (const v of ["front", "left", "back", "right"]) {
    const src = demo ? previews[v] : (dressed[v] || previews[v]);
    if (!src) continue;
    try {
      const t = await traceView(v, src, pal, (m) => { log.push(m); onStep(m); });
      traced.push(t);
      await step(`Agent: ${v} view — ${t.method === "ml" ? "ML mask" : "fallback mask"} covers ${(t.coverage * 100).toFixed(0)}% of frame${t.ok ? ", silhouette traced." : ", not clean enough to trace."}`);
    } catch { /* view skipped */ }
  }
  // synthesise missing side/back layers from traced views so rotation is full
  const have = new Set(traced.filter((t) => t.ok).map((t) => t.view));
  const front = traced.find((t) => t.view === "front" && t.ok);
  const back = traced.find((t) => t.view === "back" && t.ok);
  if (front) {
    for (const v of ["left", "right"]) if (!have.has(v)) traced.push({ ...front, view: v });
    if (!have.has("back")) traced.push({ ...front, view: "back", face: undefined });
  } else if (back) {
    for (const v of ["left", "right"]) if (!have.has(v)) traced.push({ ...back, view: v });
  }
  const likeness = traced.some((t) => t.ok);
  await step(likeness
    ? "Agent: silhouette traced, face mapped, real cloth texture sampled. Constructing your model…"
    : "Agent: segmentation could not isolate you in those photos, so no model was constructed — your photo turntable is shown instead. Full-length photos with you fully in frame work best.");
  const texture = await clothTexture(clothSrc).catch(() => "");
  return { palette: pal.map(hex), skin: hex(skin), hair: hex(hair), shoulder, waist, hip, hem, sleeves, log, traced, clothTexture: texture, likeness, demo };
}
