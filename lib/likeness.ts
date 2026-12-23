// Likeness construction: trace the person's actual silhouette from each
// photo, map their real face/hair, and fill the garment region with real
// cloth texture. Segmentation is ML (MediaPipe selfie segmenter, see
// lib/segment.ts); colour flood-fill remains only as a last fallback.
import { mlPersonMask } from "./segment";
export interface TracedView {
  view: string;
  ok: boolean;
  path: string;          // traced silhouette, SVG coords (400x560 stage)
  garmentPath: string;   // garment region of the silhouette
  img: string;           // cropped photo (data URL) mapped into imgBox
  imgBox: { x: number; y: number; w: number; h: number };
  face?: { src: string; x: number; y: number; w: number; h: number };
  coverage: number;      // mask share of frame, for fallback decisions
  method?: string;       // "ml" | "flood" segmentation used
}
type RGB = [number, number, number];
const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const isSkin = (c: RGB) => c[0] > 45 && c[0] >= c[1] && c[1] >= c[2] - 14 && c[0] - c[2] > 14 && c[0] - c[2] < 150;

async function loadImg(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error("load")); img.src = src; });
  return img;
}
function raster(img: HTMLImageElement, max: number) {
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(2, Math.round(img.naturalWidth * s)), h = Math.max(2, Math.round(img.naturalHeight * s));
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return { cv, ctx, data: ctx.getImageData(0, 0, w, h).data, w, h };
}
type Raster = ReturnType<typeof raster>;
const px = (r: Raster, x: number, y: number): RGB => { const i = (y * r.w + x) * 4; return [r.data[i], r.data[i + 1], r.data[i + 2]]; };

// Segment person: flood-fill background from the borders (colour distance
// to the local border colour, with gradient tolerance), person = the rest.
// Then keep the largest component, fill holes, close small gaps.
function segment(r: Raster): { mask: Uint8Array; coverage: number } {
  const { w, h } = r;
  // border colour model: background colours sampled around the frame
  const borderCols: RGB[] = [];
  for (let x = 0; x < w; x += 6) { borderCols.push(px(r, x, 0)); borderCols.push(px(r, x, h - 1)); }
  for (let y = 0; y < h; y += 6) { borderCols.push(px(r, 0, y)); borderCols.push(px(r, w - 1, y)); }
  const bgDist = (c: RGB) => Math.min(...borderCols.map((b) => dist(c, b)));
  const bg = new Uint8Array(w * h);
  const queue: number[] = [];
  const seed = (x: number, y: number) => { const i = y * w + x; if (!bg[i]) { bg[i] = 1; queue.push(i); } };
  for (let x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1); }
  for (let y = 0; y < h; y++) { seed(0, y); seed(w - 1, y); }
  while (queue.length) {
    const i = queue.pop()!, x = i % w, y = (i / w) | 0, c = px(r, x, y);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (bg[j]) continue;
      const nc = px(r, nx, ny);
      // background: close to a border colour, or a gentle gradient step
      // that stays within background colour range (vignettes/shadows).
      // Tight local step stops the flood chaining across the person.
      if (bgDist(nc) < 46 || (dist(nc, c) < 13 && bgDist(nc) < 85)) { bg[j] = 1; queue.push(j); }
    }
  }
  const raw = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) raw[i] = bg[i] ? 0 : 1;
  return cleanup(raw, w, h);
}

// Largest connected component + hole fill, shared by ML and flood masks.
function cleanup(input: Uint8Array, w: number, h: number): { mask: Uint8Array; coverage: number } {
  let mask = input;
  // largest connected component
  const seen = new Uint8Array(w * h); let best: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || seen[s]) continue;
    const comp: number[] = [], q = [s]; seen[s] = 1;
    while (q.length) { const i = q.pop()!; comp.push(i); const x = i % w, y = (i / w) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx; if (mask[j] && !seen[j]) { seen[j] = 1; q.push(j); } } }
    if (comp.length > best.length) best = comp;
  }
  mask = new Uint8Array(w * h);
  for (const i of best) mask[i] = 1;
  // fill holes: flood outside again on mask, holes are unreached zeros
  const out = new Uint8Array(w * h); const q2: number[] = [];
  const seed2 = (x: number, y: number) => { const i = y * w + x; if (!mask[i] && !out[i]) { out[i] = 1; q2.push(i); } };
  for (let x = 0; x < w; x++) { seed2(x, 0); seed2(x, h - 1); }
  for (let y = 0; y < h; y++) { seed2(0, y); seed2(w - 1, y); }
  while (q2.length) { const i = q2.pop()!, x = i % w, y = (i / w) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx; if (!mask[j] && !out[j]) { out[j] = 1; q2.push(j); } } }
  let count = 0;
  for (let i = 0; i < w * h; i++) { if (!out[i]) mask[i] = 1; if (mask[i]) count++; }
  return { mask, coverage: count / (w * h) };
}

function bbox(mask: Uint8Array, w: number, h: number) {
  let minX = w, maxX = 0, minY = h, maxY = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) {
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  return { minX, maxX, minY, maxY };
}

// Moore boundary tracing -> polygon, Douglas-Peucker simplify, Chaikin smooth.
function contourPath(mask: Uint8Array, w: number, h: number, map: (x: number, y: number) => [number, number]): string {
  let start = -1;
  for (let i = 0; i < w * h; i++) if (mask[i]) { start = i; break; }
  if (start < 0) return "";
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
  const pts: [number, number][] = [];
  let cx = start % w, cy = (start / w) | 0, back = 6; // came from west... start scanning
  for (let guard = 0; guard < w * h * 4; guard++) {
    pts.push([cx, cy]);
    let moved = false;
    for (let k = 1; k <= 8; k++) {
      const d = (back + k) % 8, nx = cx + dirs[d][0], ny = cy + dirs[d][1];
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx]) {
        back = (d + 4) % 8; cx = nx; cy = ny; moved = true; break;
      }
    }
    if (!moved || (cx === start % w && cy === ((start / w) | 0) && pts.length > 8)) break;
  }
  if (pts.length < 12) return "";
  // simplify
  const eps = Math.max(w, h) * 0.006;
  const keep = new Uint8Array(pts.length).fill(1);
  const dp = (a: number, b: number) => {
    if (b - a < 2) return;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let far = -1, farD = eps;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
      if (d > farD) { farD = d; far = i; }
    }
    if (far < 0) { for (let i = a + 1; i < b; i++) keep[i] = 0; return; }
    dp(a, far); dp(far, b);
  };
  dp(0, pts.length - 1);
  let poly = pts.filter((_, i) => keep[i]);
  if (poly.length > 220) poly = poly.filter((_, i) => i % Math.ceil(poly.length / 220) === 0);
  // Chaikin x2 for smooth silhouette
  for (let pass = 0; pass < 2; pass++) {
    const next: [number, number][] = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    poly = next;
  }
  return poly.map(([x, y], i) => { const [mx, my] = map(x, y); return `${i ? "L" : "M"}${mx.toFixed(1)} ${my.toFixed(1)}`; }).join(" ") + " Z";
}

// Feathered ellipse crop (face / hair) as data URL.
function featherCrop(img: HTMLImageElement, sx: number, sy: number, sw: number, sh: number,
  mask?: Uint8Array, mw = 0, mh = 0, k = 1): string {
  const cv = document.createElement("canvas"); cv.width = 220; cv.height = Math.max(2, Math.round(220 * sh / sw));
  const ctx = cv.getContext("2d")!;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
  ctx.globalCompositeOperation = "destination-in";
  const g = ctx.createRadialGradient(cv.width / 2, cv.height / 2, Math.min(cv.width, cv.height) * 0.28,
    cv.width / 2, cv.height / 2, Math.max(cv.width, cv.height) * 0.52);
  g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.62, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height);
  if (mask) { // cut background pixels using the traced silhouette mask
    const id = ctx.getImageData(0, 0, cv.width, cv.height);
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const mx = Math.round((sx + (x / cv.width) * sw) / k), my = Math.round((sy + (y / cv.height) * sh) / k);
      if (mx < 0 || my < 0 || mx >= mw || my >= mh || !mask[my * mw + mx]) id.data[(y * cv.width + x) * 4 + 3] = 0;
    }
    ctx.putImageData(id, 0, 0);
  }
  return cv.toDataURL("image/png");
}

export async function traceView(view: string, src: string, palette: RGB[],
  onStep?: (s: string) => void): Promise<TracedView> {
  const img = await loadImg(src);
  const r = raster(img, 340);
  const ml = await mlPersonMask(img, r.w, r.h, onStep);
  let { mask, coverage } = ml ? cleanup(ml, r.w, r.h) : segment(r);
  let method = ml ? "ml" : "flood";
  if (ml && (coverage < 0.03 || coverage > 0.95)) { // ML mask implausible: last-resort flood
    const f = segment(r);
    if (f.coverage >= 0.03 && f.coverage <= 0.95) { mask = f.mask; coverage = f.coverage; method = "flood"; }
  }
  const bb = bbox(mask, r.w, r.h);
  const bw = Math.max(1, bb.maxX - bb.minX), bh = Math.max(1, bb.maxY - bb.minY);
  const ok = coverage > 0.04 && coverage < 0.92 && bh > r.h * 0.35;
  // map photo coords -> stage 400x560, body height 470, top y=42, centred
  const scale = 470 / bh;
  const ox = 200 - ((bb.minX + bb.maxX) / 2) * scale, oy = 42 - bb.minY * scale;
  const map = (x: number, y: number): [number, number] => [x * scale + ox, y * scale + oy];
  const path = contourPath(mask, r.w, r.h, map);

  // garment region: mask pixels that are cloth-coloured or in torso/leg band,
  // excluding skin and the head zone
  const gm = new Uint8Array(r.w * r.h);
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const i = y * r.w + x; if (!mask[i]) continue;
    const fy = (y - bb.minY) / bh;
    if (fy < 0.16) continue; // head/neck
    const c = px(r, x, y);
    const clothLike = palette.some((p) => dist(c, p) < 85);
    if (clothLike || (fy > 0.2 && !isSkin(c))) gm[i] = 1;
  }
  const garmentPath = contourPath(gm, r.w, r.h, map);

  // cropped photo for the silhouette fill
  const cropCv = document.createElement("canvas");
  const cs = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
  cropCv.width = Math.round(img.naturalWidth * cs); cropCv.height = Math.round(img.naturalHeight * cs);
  cropCv.getContext("2d")!.drawImage(img, 0, 0, cropCv.width, cropCv.height);
  const [ix, iy] = map(0, 0);
  const imgBox = { x: ix, y: iy, w: r.w * scale, h: r.h * scale };

  // face: skin cluster in top 26% of silhouette
  let face: TracedView["face"];
  if (view !== "back") {
    let fx0 = r.w, fx1 = 0, fy0 = r.h, fy1 = 0, n = 0;
    for (let y = bb.minY; y < bb.minY + bh * 0.26; y++) for (let x = bb.minX; x <= bb.maxX; x++) {
      if (mask[y * r.w + x] && isSkin(px(r, x, y))) { n++; if (x < fx0) fx0 = x; if (x > fx1) fx1 = x; if (y < fy0) fy0 = y; if (y > fy1) fy1 = y; }
    }
    if (n > 40 && fx1 > fx0 && fy1 > fy0) {
      const padX = (fx1 - fx0) * 0.30, padTop = (fy1 - fy0) * 0.62, padBot = (fy1 - fy0) * 0.22;
      const sx = Math.max(0, fx0 - padX), sy = Math.max(0, fy0 - padTop);
      const sw = Math.min(r.w, fx1 + padX) - sx, sh = Math.min(r.h, fy1 + padBot) - sy;
      const k = img.naturalWidth / r.w;
      const [mx, my] = map(sx, sy);
      face = { src: featherCrop(img, sx * k, sy * k, sw * k, sh * k, mask, r.w, r.h, k), x: mx, y: my, w: sw * scale, h: sh * scale };
    }
  }
  return { view, ok: ok && !!path, path, garmentPath, img: cropCv.toDataURL("image/jpeg", 0.86), imgBox, face, coverage, method };
}

// Real cloth texture tile from the uploaded cloth photo.
export async function clothTexture(src: string): Promise<string> {
  const img = await loadImg(src);
  const cv = document.createElement("canvas"); cv.width = 300; cv.height = 300;
  const ctx = cv.getContext("2d")!;
  const cw = img.naturalWidth * 0.42, ch = img.naturalHeight * 0.42;
  ctx.drawImage(img, (img.naturalWidth - cw) / 2, img.naturalHeight * 0.34, cw, ch, 0, 0, 300, 300);
  return cv.toDataURL("image/jpeg", 0.88);
}
export type { RGB };
