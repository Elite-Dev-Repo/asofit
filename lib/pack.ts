export type Category = "top"|"dress"|"jacket"|"trousers"|"skirt"|"footwear"|"bag"|"jewellery";
export const REJECTED: Category[] = ["footwear","bag","jewellery"];
export type ItemStatus = "ready"|"rejected"|"queued"|"generating"|"review"|"approved"|"dropped"|"failed";
export interface PackItem {
  id: string; title: string; category: Category; size: string; condition: string;
  price: string; flaw: string; chest: string; length: string; sleeve: string; waist: string;
  original: string; // cleaned data URL
  rawName: string; fixes: string[]; warnings: string[]; rejectReason?: string;
  status: ItemStatus; preview?: string; previewKind?: "demo"|"ai"; regenerations: number;
  idempotencyKey: string; error?: string;
}
export interface Mannequin { kind: "sample"|"own"; name: string; image: string; consentAt?: string; }

const svgUrl = (svg: string) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

export function sampleModel(skin: string, hair: string, width: number, label: string): string {
  const cx = 200, w = width;
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="560" viewBox="0 0 400 560">
  <rect width="400" height="560" fill="#efe9db"/><rect y="470" width="400" height="90" fill="#e2dac6"/>
  <circle cx="${cx}" cy="78" r="34" fill="${skin}"/><path d="M${cx-36} 78a36 36 0 0 1 72 0l0-14a36 30 0 0 0-72 0z" fill="${hair}"/>
  <path d="M${cx-w} 130 Q${cx} 112 ${cx+w} 130 L${cx+w-8} 300 L${cx+26} 300 L${cx+22} 470 L${cx+6} 470 L${cx} 340 L${cx-6} 470 L${cx-22} 470 L${cx-26} 300 L${cx-w+8} 300 Z" fill="#d8d2c2" stroke="#141414" stroke-width="3"/>
  <path d="M${cx-w} 138 L${cx-w-34} 280" stroke="${skin}" stroke-width="20" stroke-linecap="round"/>
  <path d="M${cx+w} 138 L${cx+w+34} 280" stroke="${skin}" stroke-width="20" stroke-linecap="round"/>
  <rect x="88" y="500" width="224" height="36" rx="18" fill="#141414"/>
  <text x="200" y="524" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#f5f3ee">${label}</text></svg>`);
}
export const SAMPLE_MODELS: Mannequin[] = [
  { kind:"sample", name:"Sample model A", image: sampleModel("#8a5a3b","#141414",58,"SAMPLE MODEL") },
  { kind:"sample", name:"Sample model B", image: sampleModel("#5c3a24","#0c0c0c",72,"SAMPLE MODEL") },
  { kind:"sample", name:"Sample model C", image: sampleModel("#c98d64","#2b1c10",48,"SAMPLE MODEL") },
];

function garmentSvg(kind: string, body: string, accent: string, messy: boolean): string {
  const bg = messy
    ? `<rect width="600" height="720" fill="#9a8f7a"/><rect x="0" y="520" width="600" height="200" fill="#6f6350"/><circle cx="90" cy="120" r="70" fill="#7d7260"/><rect x="430" y="60" width="130" height="190" fill="#857a66"/><text x="24" y="690" font-family="sans-serif" font-size="20" fill="#e8e0cc">bedroom floor, bad light</text>`
    : `<rect width="600" height="720" fill="#f3efe4"/>`;
  const shapes: Record<string,string> = {
    jacket: `<path d="M210 190 L300 150 L390 190 L450 300 L400 330 L400 560 L200 560 L200 330 L150 300 Z" fill="${body}" stroke="#141414" stroke-width="5"/><path d="M300 150 L300 560" stroke="${accent}" stroke-width="10"/><circle cx="300" cy="300" r="9" fill="${accent}"/><circle cx="300" cy="400" r="9" fill="${accent}"/>`,
    dress: `<path d="M250 150 L350 150 L335 300 L430 570 L170 570 L265 300 Z" fill="${body}" stroke="#141414" stroke-width="5"/><path d="M180 500 Q300 450 420 500" stroke="${accent}" stroke-width="14" fill="none"/><circle cx="300" cy="230" r="16" fill="${accent}"/>`,
    shirt: `<path d="M220 180 L300 150 L380 180 L470 280 L400 320 L400 540 L200 540 L200 320 L130 280 Z" fill="${body}" stroke="#141414" stroke-width="5"/><path d="M200 300 L400 300 M200 390 L400 390" stroke="${accent}" stroke-width="16"/>`,
  };
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="720" viewBox="0 0 600 720">${bg}
  <path d="M300 60 L300 120 M210 190 L300 120 L390 190" stroke="#3a3a3a" stroke-width="7" fill="none"/>${shapes[kind]}</svg>`);
}
export interface SampleItem { title:string; category:Category; size:string; condition:string; price:string; flaw:string; chest:string; length:string; sleeve:string; waist:string; image:string; }
export const SAMPLE_ITEMS: SampleItem[] = [
  { title:"Vintage denim jacket", category:"jacket", size:"M", condition:"Good, light fade", price:"₦18,000", flaw:"Small fade on left cuff", chest:"42", length:"26", sleeve:"24", waist:"", image: garmentSvg("jacket","#33506e","#d9a441",true) },
  { title:"Ankara flare dress", category:"dress", size:"UK 12", condition:"Like new", price:"₦15,500", flaw:"No flaws seen", chest:"38", length:"44", sleeve:"", waist:"32", image: garmentSvg("dress","#b8432f","#f2c14e",true) },
  { title:"Striped thrift shirt", category:"top", size:"L", condition:"Good", price:"₦6,500", flaw:"One button replaced", chest:"44", length:"29", sleeve:"25", waist:"", image: garmentSvg("shirt","#e8e2d2","#3f6b4f",true) },
];

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
const blobToDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(b); });

export interface Preflight { dataUrl: string; fixes: string[]; warnings: string[]; width: number; height: number; }
export async function preflight(file: File | Blob, name = "photo"): Promise<Preflight> {
  const fixes: string[] = [], warnings: string[] = [];
  if (!file.type.startsWith("image/")) throw new Error(`${name}: not an image. Reshoot the garment and upload that photo.`);
  const url = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try { img = await loadImage(url); } catch { throw new Error(`${name}: image could not be read. Reshoot it in good light.`); }
  finally { /* revoke after draw below via timeout */ setTimeout(() => URL.revokeObjectURL(url), 4000); }
  const { naturalWidth: w0, naturalHeight: h0 } = img;
  if (Math.min(w0, h0) < 400) throw new Error(`${name}: photo is too small (${w0}×${h0}). Move closer so the garment fills the frame.`);
  if (Math.min(w0, h0) < 800) warnings.push("Low resolution: result may look soft. Move closer next time.");
  const ratio = w0 / h0;
  if (ratio > 1.6) warnings.push("Very wide shot: garment may be small in frame. Crop tighter for a better preview.");
  if (ratio < 0.45) warnings.push("Very tall shot: check the whole garment is in frame.");
  const scale = Math.min(1, 1600 / Math.max(w0, h0));
  const w = Math.round(w0 * scale), h = Math.round(h0 * scale);
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f5f3ee"; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h); // canvas decode applies EXIF orientation in modern browsers
  // brightness sample
  try {
    const d = ctx.getImageData(0, 0, Math.min(w, 200), Math.min(h, 200)).data;
    let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 40) { sum += (d[i] + d[i+1] + d[i+2]) / 3; n++; }
    const avg = sum / Math.max(1, n);
    if (avg < 70) warnings.push("Photo looks dark. Colour is judged from your original photo, so reshoot in daylight if you can.");
    if (avg > 235) warnings.push("Photo looks washed out. Check the garment colour still reads true.");
  } catch { /* sampling is best-effort */ }
  if (scale < 1) fixes.push(`Resized ${w0}×${h0} to ${w}×${h}`);
  if (file.type !== "image/jpeg") fixes.push("Converted to JPEG");
  let quality = 0.88;
  let blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
  while (blob && blob.size > 3.8 * 1024 * 1024 && quality > 0.4) {
    quality -= 0.12;
    blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
  }
  if (!blob) throw new Error(`${name}: could not process this image.`);
  if (file.size > 4 * 1024 * 1024) fixes.push(`Compressed ${(file.size/1048576).toFixed(1)} MB to ${(blob.size/1048576).toFixed(1)} MB (under the 4 MB limit)`);
  return { dataUrl: await blobToDataUrl(blob), fixes, warnings, width: w, height: h };
}

export async function demoPreview(item: PackItem, mannequin: Mannequin): Promise<string> {
  // Honest demo composite: cleaned garment on a studio card beside the mannequin.
  // Never presented as an AI try-on.
  const W = 900, H = 1125;
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#efe9db"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#e2dac6"; ctx.fillRect(0, H - 180, W, 180);
  const [g, m] = await Promise.all([loadImage(item.original), loadImage(mannequin.image)]);
  // mannequin right, garment left-centre, both large
  const mh = 860, mw = mh * (m.naturalWidth / m.naturalHeight);
  ctx.globalAlpha = 0.92; ctx.drawImage(m, W - mw - 30, 90, mw, mh); ctx.globalAlpha = 1;
  const gw = 470, gh = gw * (g.naturalHeight / g.naturalWidth);
  const gy = Math.max(70, (H - gh) / 2 - 40);
  ctx.save();
  ctx.shadowColor = "rgba(20,20,20,.25)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 14;
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(46, gy - 14, gw + 28, Math.min(gh, 900) + 28, 28); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.roundRect(60, gy, gw, Math.min(gh, 900), 20); ctx.clip();
  ctx.drawImage(g, 60, gy, gw, gh); ctx.restore();
  // label bar
  ctx.fillStyle = "#141414"; ctx.beginPath(); ctx.roundRect(40, H - 118, W - 80, 76, 38); ctx.fill();
  ctx.fillStyle = "#b8ff5e"; ctx.font = "700 30px sans-serif"; ctx.textAlign = "center";
  ctx.fillText("DEMO PREVIEW — not an AI try-on", W / 2, H - 70);
  return canvas.toDataURL("image/jpeg", 0.9);
}

export function captionFor(item: PackItem, shopName: string): string {
  const meas = [
    item.chest && `Chest ${item.chest}"`, item.length && `Length ${item.length}"`,
    item.sleeve && `Sleeve ${item.sleeve}"`, item.waist && `Waist ${item.waist}"`,
  ].filter(Boolean).join(" · ");
  const kind = item.preview && item.previewKind === "ai"
    ? "Styled preview on our store model (AI-generated). Real item photos are in this post, judge colour and condition from those."
    : "Real item photos in this post. Judge colour and condition from those, measurements below.";
  return [
    `${item.title || "Thrift find"} — one only, no restock.`,
    item.size && `Size: ${item.size}`,
    meas && `Measurements: ${meas}`,
    item.condition && `Condition: ${item.condition}`,
    item.flaw && `Flaw note: ${item.flaw}`,
    item.price && `Price: ${item.price}`,
    kind,
    shopName ? `DM ${shopName} to claim. First payment takes it.` : "DM to claim. First payment takes it.",
    "#thrift #okrika #thriftfinds #thriftng",
  ].filter(Boolean).join("\n");
}

export async function exportSized(src: string, w: number, h: number, label?: string): Promise<string> {
  const img = await loadImage(src);
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f5f3ee"; ctx.fillRect(0, 0, w, h);
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale, dh = img.naturalHeight * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  if (label) {
    ctx.fillStyle = "rgba(20,20,20,.88)"; ctx.beginPath(); ctx.roundRect(28, h - 92, w - 56, 62, 31); ctx.fill();
    ctx.fillStyle = "#f5f3ee"; ctx.font = "600 27px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(label, w / 2, h - 52);
  }
  return canvas.toDataURL("image/jpeg", 0.9);
}

export function measurementsCard(item: PackItem): string {
  const rows = [
    ["Size on label", item.size], ["Chest", item.chest && `${item.chest}" / ${Math.round(+item.chest * 2.54)} cm`],
    ["Length", item.length && `${item.length}" / ${Math.round(+item.length * 2.54)} cm`],
    ["Sleeve", item.sleeve && `${item.sleeve}" / ${Math.round(+item.sleeve * 2.54)} cm`],
    ["Waist", item.waist && `${item.waist}" / ${Math.round(+item.waist * 2.54)} cm`],
    ["Condition", item.condition], ["Flaw note", item.flaw],
  ].filter((r) => r[1]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1125" viewBox="0 0 900 1125">
  <rect width="900" height="1125" fill="#f5f3ee"/><rect x="48" y="48" width="804" height="1029" rx="36" fill="#ffffff" stroke="#e7e2d6"/>
  <text x="96" y="150" font-family="sans-serif" font-size="30" letter-spacing="6" fill="#8a8578">MEASUREMENTS</text>
  <text x="96" y="225" font-family="sans-serif" font-size="54" fill="#141414">${(item.title || "Thrift find").replace(/[<>&]/g, "")}</text>
  ${rows.map((r, i) => `<text x="96" y="${330 + i * 96}" font-family="sans-serif" font-size="28" fill="#8a8578">${r[0].toUpperCase()}</text><text x="96" y="${372 + i * 96}" font-family="sans-serif" font-size="38" fill="#141414">${String(r[1]).replace(/[<>&]/g, "")}</text>`).join("")}
  <rect x="96" y="980" width="708" height="8" fill="#b8ff5e"/>
  <text x="96" y="1035" font-family="sans-serif" font-size="27" fill="#6b675e">One only. Check measurements before you claim.</text></svg>`;
  return svgUrl(svg);
}

export function download(dataUrl: string, filename: string) {
  const a = document.createElement("a"); a.href = dataUrl; a.download = filename; a.click();
}
export const uid = () => Math.random().toString(36).slice(2, 10);
