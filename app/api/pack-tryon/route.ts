import { NextRequest, NextResponse } from "next/server";
export const maxDuration = 300;
export const dynamic = "force-dynamic";
const API = "https://api.clothsyai.fabricvton.com/api/v1";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Real Clothsy try-on for one listing-pack item.
// Spends 1 credit per finished try-on, so it only runs when the seller has
// explicitly enabled real generation in the UI (enableReal=true) AND a key
// is configured. Demo mode never reaches this route.
async function uploadImage(key: string, file: File, name: string) {
  const form = new FormData();
  form.append("file", file, name);
  const up = await fetch(`${API}/images`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
  const body = await up.json().catch(() => ({}));
  if (!up.ok || !body.id) throw new Error(body.error || `Image upload failed (${up.status})`);
  return body.id as string;
}

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  if (form.get("enableReal") !== "true")
    return NextResponse.json({ error: "Real generation is not enabled. Demo mode spends no credits." }, { status: 403 });
  if (form.get("consent") !== "true")
    return NextResponse.json({ error: "Consent is required: adult mannequin, own or licensed photo, agree to AI try-on processing." }, { status: 400 });
  const garment = form.get("garment");
  const mannequin = form.get("mannequin");
  const title = String(form.get("title") || "").slice(0, 120);
  const idempotencyKey = String(form.get("idempotencyKey") || "");
  if (!title) return NextResponse.json({ error: "Add a title first. It improves garment placement and protects the credit." }, { status: 400 });
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey))
    return NextResponse.json({ error: "Missing idempotency key." }, { status: 400 });
  for (const [label, f] of [["Garment", garment], ["Mannequin", mannequin]] as const) {
    if (!(f instanceof File) || f.size === 0) return NextResponse.json({ error: `${label} image is missing.` }, { status: 400 });
    if (!["image/jpeg", "image/png"].includes(f.type)) return NextResponse.json({ error: `${label} image must be JPEG or PNG.` }, { status: 400 });
    if (f.size > 4 * 1024 * 1024) return NextResponse.json({ error: `${label} image is over 4 MB.` }, { status: 400 });
  }
  const key = process.env.CLOTHSY_API_KEY;
  if (!key) return NextResponse.json({ error: "Real generation is not configured on this deployment. Demo mode is available." }, { status: 503 });
  try {
    const [personImageId, garmentImageId] = await Promise.all([
      uploadImage(key, mannequin as File, "mannequin.jpg"),
      uploadImage(key, garment as File, "garment.jpg"),
    ]);
    const create = await fetch(`${API}/tryons`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ personImageId, garmentImageId, title, consent: true }),
    });
    const created = await create.json().catch(() => ({}));
    if (!create.ok || !created.id) throw new Error(created.error || `Try-on failed to start (${create.status})`);
    for (let i = 0; i < 40; i++) {
      await sleep(3000);
      const poll = await fetch(`${API}/tryons/${created.id}`, { headers: { Authorization: `Bearer ${key}` } });
      const body = await poll.json().catch(() => ({}));
      if (body.status === "success" && body.resultUrl)
        return NextResponse.json({ demo: false, resultUrl: body.resultUrl, aiLabel: "Styled preview on our store model (AI-generated). Real item photos are in this post." });
      if (body.status === "failed") throw new Error(body.message || body.error || "Try-on failed. The credit is refunded on failure.");
      if (body.resultUrl && !body.status) return NextResponse.json({ demo: false, resultUrl: body.resultUrl });
    }
    throw new Error("Try-on timed out. Check before retrying so you do not spend twice.");
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Try-on failed" }, { status: 502 });
  }
}
