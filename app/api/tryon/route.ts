import { NextRequest, NextResponse } from "next/server";
import { GARMENTS, VIEWS, View } from "@/lib/garments";
export const maxDuration = 300;
export const dynamic = "force-dynamic";
const API = "https://api.clothsyai.fabricvton.com/api/v1";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function uploadImage(key: string, blob: Blob, name: string) {
  const form = new FormData();
  form.append("file", blob, name);
  const up = await fetch(`${API}/images`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
  const body = await up.json().catch(() => ({}));
  if (!up.ok || !body.id) throw new Error(body.error || `Image upload failed (${up.status})`);
  return body.id as string;
}

async function clothsyTryon(key: string, file: File, garmentImageId: string, title: string) {
  const personImageId = await uploadImage(key, file, file.name || "photo.jpg");
  const create = await fetch(`${API}/tryons`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ personImageId, garmentImageId, title, consent: true }),
  });
  const created = await create.json().catch(() => ({}));
  if (!create.ok || !created.id) throw new Error(created.error || `Try-on failed to start (${create.status})`);
  for (let i = 0; i < 40; i++) {
    await sleep(3000);
    const poll = await fetch(`${API}/tryons/${created.id}`, { headers: { Authorization: `Bearer ${key}` } });
    const body = await poll.json().catch(() => ({}));
    if (body.status === "success" && body.resultUrl) return body.resultUrl as string;
    if (body.status === "failed") throw new Error(body.message || body.error || "Try-on failed for this view");
    if (body.resultUrl && !body.status) return body.resultUrl as string;
  }
  throw new Error("Try-on timed out for this view");
}

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  if (form.get("consent") !== "true") return NextResponse.json({ error: "Consent is required: adult, own photo, agree to processing." }, { status: 400 });
  const garment = GARMENTS.find((g) => g.id === form.get("garmentId"));
  if (!garment) return NextResponse.json({ error: "Pick a cloth style first." }, { status: 400 });
  const files: Partial<Record<View, File>> = {};
  for (const v of VIEWS) {
    const f = form.get(v);
    if (f instanceof File && f.size > 0) {
      if (!["image/jpeg", "image/png"].includes(f.type)) return NextResponse.json({ error: `${v} photo must be JPEG or PNG.` }, { status: 400 });
      if (f.size > 4 * 1024 * 1024) return NextResponse.json({ error: `${v} photo is over 4 MB. Resize it and try again.` }, { status: 400 });
      files[v] = f;
    }
  }
  const count = Object.keys(files).length;
  if (!files.front) return NextResponse.json({ error: "Front photo is required." }, { status: 400 });
  if (count < 2) return NextResponse.json({ error: "Add at least 2 photos (front plus one more angle) for a 3D model." }, { status: 400 });

  const key = process.env.CLOTHSY_API_KEY;
  if (!key) {
    // Demo mode: clearly labelled sample dressed views, not the user's try-on.
    await sleep(1200);
    const views: Partial<Record<View, string>> = {};
    for (const v of Object.keys(files) as View[]) views[v] = garment.image;
    return NextResponse.json({ demo: true, views, garment: garment.id, note: "Demo mode: sample views shown. Set CLOTHSY_API_KEY for real try-on." });
  }
  try {
    // Fetch the catalogue garment server-side and upload it once, so Clothsy
    // never has to follow a redirect or reach a non-public URL.
    const gRes = await fetch(garment.image);
    if (!gRes.ok) throw new Error("Garment image could not be loaded.");
    const garmentImageId = await uploadImage(key, await gRes.blob(), "garment.jpg");
    const entries = await Promise.all(
      (Object.entries(files) as [View, File][]).map(async ([view, file]) => [view, await clothsyTryon(key, file, garmentImageId, garment.title)] as const)
    );
    return NextResponse.json({ demo: false, views: Object.fromEntries(entries), garment: garment.id, aiLabel: "Try-on images are AI-generated." });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Try-on failed" }, { status: 502 });
  }
}
