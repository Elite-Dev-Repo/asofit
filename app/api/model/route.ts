import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const API = "https://openapi.tripo3d.ai/v3";
const SAMPLE_GLB = "https://modelviewer.dev/shared-assets/models/RobotExpressive.glb";
const VIEWS = ["front", "left", "back", "right"] as const;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const views = body?.views as Record<string, string> | undefined;
  if (!views?.front) return NextResponse.json({ error: "Front dressed view is required." }, { status: 400 });
  const present = VIEWS.filter((v) => views[v]);
  if (present.length < 2) return NextResponse.json({ error: "At least 2 dressed views are required for 3D." }, { status: 400 });
  const key = process.env.TRIPO_API_KEY;
  if (!key) return NextResponse.json({ demo: true, status: "success", modelUrl: SAMPLE_GLB, note: "Demo mode: sample 3D model. Set TRIPO_API_KEY for a model from your views." });
  // Tripo needs publicly reachable image URLs; demo/sample relative paths cannot be used.
  for (const v of present) {
    if (!/^https:\/\//.test(views[v])) return NextResponse.json({ error: `${v} view is not a public HTTPS image, so 3D cannot start. Run the real try-on first.` }, { status: 400 });
  }
  const inputs = present.map((v) => ({ [v]: views[v] }));
  const res = await fetch(`${API}/generation/multiview-to-model`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ inputs, model: "v3.1-20260211", texture: true, pbr: true, texture_quality: "standard", face_limit: 50000 }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.code !== 0 || !data.data?.task_id)
    return NextResponse.json({ error: data.message || data.error || `3D generation failed to start (${res.status})` }, { status: 502 });
  return NextResponse.json({ demo: false, status: data.data.status || "queued", taskId: data.data.task_id });
}

export async function GET(req: NextRequest) {
  const taskId = req.nextUrl.searchParams.get("taskId");
  const key = process.env.TRIPO_API_KEY;
  if (!taskId) return NextResponse.json({ error: "taskId required" }, { status: 400 });
  if (!key) return NextResponse.json({ demo: true, status: "success", modelUrl: SAMPLE_GLB });
  const res = await fetch(`${API}/tasks/${encodeURIComponent(taskId)}`, { headers: { Authorization: `Bearer ${key}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.code !== 0) return NextResponse.json({ error: data.message || `Task check failed (${res.status})` }, { status: 502 });
  const d = data.data || {};
  const rawUrl = d.output?.model_url as string | undefined;
  // Model URLs expire quickly, so hand the browser a same-origin proxy URL.
  const modelUrl = rawUrl ? `/api/model-file?url=${encodeURIComponent(rawUrl)}` : undefined;
  return NextResponse.json({ demo: false, status: d.status, progress: d.progress ?? null, modelUrl, error: d.error_message || undefined });
}
