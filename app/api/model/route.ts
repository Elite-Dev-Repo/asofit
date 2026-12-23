import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Engine order: Hunyuan3D (free, Hugging Face Space) -> Tripo (paid API key)
// -> client turntable fallback.
const HF_SPACE = process.env.HUNYUAN_SPACE_URL || "https://tencent-hunyuan3d-2-1.hf.space";
// fn_index of `generation_all` in the Space config (verified via /config + /info:
// params Image, Front, Back, Left, Right, steps, guidance, seed, octree,
// remove-background, chunks, randomize-seed; returns File, File, html, stats, seed).
const HF_FN_INDEX = 5;
const TRIPO_API = "https://openapi.tripo3d.ai/v3";
const SAMPLE_GLB = "https://modelviewer.dev/shared-assets/models/RobotExpressive.glb";
const VIEWS = ["front", "left", "back", "right"] as const;

function hfHeaders(): Record<string, string> {
  const h: Record<string, string> = {};
  if (process.env.HF_TOKEN) h.Authorization = `Bearer ${process.env.HF_TOKEN}`;
  return h;
}

async function startHunyuan(views: Record<string, string>): Promise<string> {
  const uploaded: Partial<Record<(typeof VIEWS)[number], string>> = {};
  for (const v of VIEWS) {
    if (!views[v]) continue;
    const img = await fetch(views[v], { headers: { "User-Agent": "AsoFit/1.0" } });
    if (!img.ok) throw new Error(`Could not fetch ${v} dressed view (${img.status})`);
    const blob = await img.blob();
    const form = new FormData();
    form.append("files", blob, `${v}.jpg`);
    const up = await fetch(`${HF_SPACE}/upload`, { method: "POST", headers: hfHeaders(), body: form });
    if (!up.ok) throw new Error(`Hunyuan upload failed (${up.status})`);
    const paths = (await up.json().catch(() => [])) as string[];
    if (!paths[0]) throw new Error("Hunyuan upload returned no file path");
    uploaded[v] = paths[0];
  }
  const fd = (p?: string) => (p ? { path: p, meta: { _type: "gradio.FileData" } } : null);
  const session = Math.random().toString(36).slice(2, 13);
  const data = [null, fd(uploaded.front), fd(uploaded.back), fd(uploaded.left), fd(uploaded.right), 30, 5.0, 1234, 256, true, 8000, true];
  const join = await fetch(`${HF_SPACE}/queue/join`, {
    method: "POST",
    headers: { ...hfHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ data, fn_index: HF_FN_INDEX, session_hash: session }),
  });
  const jd = await join.json().catch(() => ({}));
  if (!join.ok || !jd.event_id)
    throw new Error(jd.detail || jd.error || `Hunyuan queue join failed (${join.status}). Free GPU quota may be exhausted; set HF_TOKEN to raise it.`);
  return `hy:${session}:${jd.event_id}`;
}

async function startTripo(views: Record<string, string>, present: readonly string[]): Promise<string> {
  const key = process.env.TRIPO_API_KEY;
  if (!key) throw new Error("TRIPO_API_KEY not set");
  const inputs = present.map((v) => ({ [v]: views[v] }));
  const res = await fetch(`${TRIPO_API}/generation/multiview-to-model`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ inputs, model: "v3.1-20260211", texture: true, pbr: true, texture_quality: "standard", face_limit: 50000 }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.code !== 0 || !data.data?.task_id)
    throw new Error(data.message || data.error || `Tripo failed to start (${res.status})`);
  return `tripo:${data.data.task_id}`;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const views = body?.views as Record<string, string> | undefined;
  if (!views?.front) return NextResponse.json({ error: "Front dressed view is required." }, { status: 400 });
  const present = VIEWS.filter((v) => views[v]);
  if (present.length < 2) return NextResponse.json({ error: "At least 2 dressed views are required for 3D." }, { status: 400 });
  const realViews = present.every((v) => /^https:\/\//.test(views[v]));
  if (!realViews)
    return NextResponse.json({
      demo: true, engine: "demo", status: "success", modelUrl: SAMPLE_GLB,
      note: "Demo mode: sample 3D model, not generated from your photos. Run the real try-on first for a real model.",
    });
  const errors: string[] = [];
  const order = body?.prefer === "tripo" ? ["tripo", "hunyuan"] : ["hunyuan", "tripo"];
  for (const engine of order) {
    try {
      const taskId = engine === "hunyuan" ? await startHunyuan(views) : await startTripo(views, present);
      return NextResponse.json({
        demo: false, engine, status: "queued", taskId,
        note: engine === "hunyuan" ? "Queued on the free Hunyuan3D GPU. Free queue can take a few minutes." : "Queued on Tripo.",
      });
    } catch (e) {
      errors.push(`${engine}: ${e instanceof Error ? e.message : "failed"}`);
    }
  }
  return NextResponse.json({ error: `3D generation could not start (${errors.join("; ")}).` }, { status: 502 });
}

async function pollHunyuan(session: string) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(`${HF_SPACE}/queue/data?session_hash=${encodeURIComponent(session)}`, {
      headers: hfHeaders(), signal: ctrl.signal,
    });
    if (!res.ok || !res.body) return { status: "failed", error: `Hunyuan queue check failed (${res.status})` } as any;
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let queuePos: number | null = null;
    let started = false;
    for (;;) {
      const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        let msg: any;
        try { msg = JSON.parse(line.slice(5).trim()); } catch { continue; }
        if (msg.msg === "estimation") queuePos = msg.rank ?? queuePos;
        if (msg.msg === "process_starts") started = true;
        if (msg.msg === "queue_full") return { status: "failed", error: "Free Hunyuan3D queue is full right now." } as any;
        if (msg.msg === "process_completed") {
          if (!msg.success) return { status: "failed", error: msg.output?.error || "Hunyuan3D generation failed (free GPU quota may be exhausted)." } as any;
          const out = msg.output?.data || [];
          const file = [out[1], out[0]].find((f) => f && (f.url || f.path));
          const raw = file?.url || (file?.path ? `${HF_SPACE}/file=${file.path}` : undefined);
          if (!raw) return { status: "failed", error: "Hunyuan3D finished without a model file." } as any;
          return { status: "success", modelUrl: `/api/model-file?url=${encodeURIComponent(raw)}` } as any;
        }
      }
    }
    return { status: started ? "processing" : "queued", queuePos } as any;
  } catch {
    return { status: "processing", queuePos: null } as any;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const taskId = req.nextUrl.searchParams.get("taskId") || "";
  if (!taskId) return NextResponse.json({ error: "taskId required" }, { status: 400 });
  if (taskId.startsWith("hy:")) {
    const session = taskId.split(":")[1];
    const r: any = await pollHunyuan(session);
    return NextResponse.json({
      demo: false, engine: "hunyuan", status: r.status, modelUrl: r.modelUrl, error: r.error,
      note: r.status === "queued"
        ? `Waiting in the free Hunyuan3D queue${typeof r.queuePos === "number" ? ` (position ${r.queuePos + 1})` : ""}. This can take a few minutes.`
        : r.status === "processing" ? "Hunyuan3D is building your model on the free GPU…" : undefined,
      canFallback: r.status === "failed" && !!process.env.TRIPO_API_KEY,
    });
  }
  const tripoId = taskId.startsWith("tripo:") ? taskId.slice(6) : taskId;
  const key = process.env.TRIPO_API_KEY;
  if (!key) return NextResponse.json({ error: "TRIPO_API_KEY not set" }, { status: 400 });
  const res = await fetch(`${TRIPO_API}/tasks/${encodeURIComponent(tripoId)}`, { headers: { Authorization: `Bearer ${key}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.code !== 0) return NextResponse.json({ error: data.message || `Task check failed (${res.status})` }, { status: 502 });
  const d = data.data || {};
  const rawUrl = d.output?.model_url as string | undefined;
  const modelUrl = rawUrl ? `/api/model-file?url=${encodeURIComponent(rawUrl)}` : undefined;
  return NextResponse.json({
    demo: false, engine: "tripo", status: d.status, progress: d.progress ?? null, modelUrl,
    error: d.error_message || undefined,
  });
}
