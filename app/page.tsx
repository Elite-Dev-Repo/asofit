"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { VIEWS, View } from "@/lib/views";
import { ModelViewer, Turntable } from "@/components/Viewer";
import { SvgModel } from "@/components/SvgModel";
import { LikenessModel } from "@/components/LikenessModel";
import { analyze, Analysis } from "@/lib/analyze";

type Phase = "idle" | "tryon" | "dressed" | "agent" | "done";
const HINTS: Record<View, string> = {
  front: "Required. Full length, facing camera, plain background.",
  left: "Turn your left side to camera.",
  back: "Back to camera, full length.",
  right: "Turn your right side to camera.",
};

async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.88));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

export default function Page() {
  const [cloth, setCloth] = useState<File | null>(null);
  const [clothPreview, setClothPreview] = useState("");
  const [photos, setPhotos] = useState<Partial<Record<View, File>>>({});
  const [previews, setPreviews] = useState<Partial<Record<View, string>>>({});
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [views, setViews] = useState<Record<string, string>>({});
  const [demo, setDemo] = useState<boolean | null>(null);
  const [tryonDemo, setTryonDemo] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [agentLog, setAgentLog] = useState<string[]>([]);
  const [tab, setTab] = useState<"svg" | "turn">("svg");
  const [glbUrl, setGlbUrl] = useState("");
  const [glbNote, setGlbNote] = useState("");
  const [measure, setMeasure] = useState({ height: "", chest: "", waist: "" });
  const [copied, setCopied] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const photoCount = Object.keys(photos).length;

  useEffect(() => { fetch("/api/status").then((r) => r.json()).then((d) => setDemo(d.demo)).catch(() => setDemo(true)); }, []);
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const size = useMemo(() => {
    const chest = parseFloat(measure.chest);
    if (!chest) return "";
    if (chest < 90) return "S"; if (chest < 100) return "M"; if (chest < 110) return "L"; if (chest < 122) return "XL"; return "XXL";
  }, [measure.chest]);

  const sheet = [
    `AsoFit tailor sheet`,
    `Cloth: your uploaded style image`,
    analysis && `Cloth palette: ${analysis.palette.join(" ")}`,
    analysis && `Garment read: ${analysis.hem} hem, ${analysis.sleeves} sleeves`,
    measure.height && `Height: ${measure.height} cm`,
    measure.chest && `Chest: ${measure.chest} cm`,
    measure.waist && `Waist: ${measure.waist} cm`,
    size && `Suggested size: ${size}`,
    `Views fitted: ${Object.keys(views).join(", ") || "pending"}`,
  ].filter(Boolean).join("\n");

  async function onCloth(file?: File) {
    if (!file) return;
    const small = await shrink(file);
    setCloth(small); setClothPreview(URL.createObjectURL(small));
  }
  async function onPhoto(view: View, file?: File) {
    if (!file) return;
    const small = await shrink(file);
    setPhotos((p) => ({ ...p, [view]: small }));
    setPreviews((p) => ({ ...p, [view]: URL.createObjectURL(small) }));
  }

  async function runAll() {
    setError(""); setAnalysis(null); setAgentLog([]); setGlbUrl(""); setGlbNote("");
    if (!cloth) return setError("Upload your cloth style image first (Step 01).");
    if (!photos.front) return setError("Add your front photo first.");
    if (photoCount < 2) return setError("Add at least 2 photos — front plus left, back or right.");
    if (!consent) return setError("Tick the consent box first: adult, your own photos, agree to processing.");
    setPhase("tryon");
    const form = new FormData();
    form.set("cloth", cloth); form.set("consent", "true");
    for (const v of VIEWS) if (photos[v]) form.set(v, photos[v]!);
    const res = await fetch("/api/tryon", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setPhase("idle"); return setError(data.error || "Try-on failed. Try again."); }
    setViews(data.views); setTryonDemo(!!data.demo); setPhase("agent");
    document.getElementById("result")?.scrollIntoView({ behavior: "smooth" });
    try {
      const a = await analyze(clothPreview, previews, data.views, !!data.demo,
        (s) => setAgentLog((l) => [...l, s]));
      setAnalysis(a); setPhase("done"); setTab("svg");
      setTimeout(() => document.getElementById("model")?.scrollIntoView({ behavior: "smooth" }), 150);
    } catch {
      setPhase("dressed");
      setError("The agent could not read those images in this browser. Your dressed views are below — try clearer photos on a plain background.");
    }
  }

  async function runGlb() {
    setGlbNote("Optional photoreal GLB: starting free Hunyuan3D attempt…");
    const res = await fetch("/api/model", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ views }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return setGlbNote(data.error || "GLB attempt failed. Your SVG model above is unaffected.");
    if (data.status === "success" && data.modelUrl) { setGlbUrl(data.modelUrl); setGlbNote(data.demo ? "Sample GLB (demo)." : "GLB ready."); return; }
    let tries = 0;
    pollRef.current = setInterval(async () => {
      tries++;
      const r = await fetch(`/api/model?taskId=${encodeURIComponent(data.taskId)}`);
      const d = await r.json().catch(() => ({}));
      if (d.note) setGlbNote(d.note);
      if (d.status === "success" && d.modelUrl) { if (pollRef.current) clearInterval(pollRef.current); setGlbUrl(d.modelUrl); setGlbNote("GLB ready."); }
      else if (d.status === "failed" || tries > 90) { if (pollRef.current) clearInterval(pollRef.current); setGlbNote(d.error || "GLB attempt did not finish. Your SVG model above is unaffected."); }
    }, 5000);
  }

  const busy = phase === "tryon" || phase === "agent";
  return (
    <main className="wrap">
      <div className="top">
        <div className="logo">AsoFit</div>
        {demo !== null && <span className={`badge ${demo ? "demo" : ""}`}>{demo ? "Demo mode — sample try-on" : "Live pipeline"}</span>}
      </div>

      <h1>Your cloth. Your body. <em>Turn around</em> in 3D.</h1>
      <p className="lede">Upload the cloth style you want, plus 2–4 photos of yourself — front, left, back, right. AsoFit dresses every angle in your cloth, then an agent analyzes the images and constructs a 3D SVG model of you wearing it, right in your browser.</p>
      {demo && <p className="note">Demo mode: the try-on key is not set, so dressed views are labelled samples. The agent analysis and SVG construction still run for real on your uploads.</p>}

      <section className="step">
        <div className="label">Step 01 — Upload your cloth style</div>
        <label className={`slot clothslot ${clothPreview ? "filled" : ""}`}>
          {clothPreview ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={clothPreview} alt="Your cloth style" /> : <span style={{ fontSize: 28 }}>＋</span>}
          <b>{clothPreview ? "Your cloth — tap to replace" : "Add cloth image"}</b>
          <span>One garment or fabric photo. Plain background works best. No catalogue, no presets — your cloth only.</span>
          <input type="file" accept="image/jpeg,image/png" hidden onChange={(e) => onCloth(e.target.files?.[0])} />
        </label>
      </section>

      <section className="step">
        <div className="label">Step 02 — Your photos, 2 to 4 angles</div>
        <div className="uploads">
          {VIEWS.map((v) => (
            <label key={v} className={`slot ${previews[v] ? "filled" : ""}`}>
              {previews[v] ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={previews[v]} alt={`${v} preview`} /> : <span style={{ fontSize: 28 }}>＋</span>}
              <b>{v}{v === "front" ? " *" : ""}</b>
              <span>{previews[v] ? "Tap to replace" : HINTS[v]}</span>
              <input type="file" accept="image/jpeg,image/png" hidden onChange={(e) => onPhoto(v, e.target.files?.[0])} />
            </label>
          ))}
        </div>
        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>I am an adult, these are my own photos, and I agree to them being processed for virtual try-on. Try-on images are AI-generated. The SVG model is constructed in my browser from image analysis.</span>
        </label>
        {error && <div className="err">{error}</div>}
        <div className="row">
          <button className="pill" disabled={busy} onClick={runAll}>
            {phase === "tryon" ? "Dressing every angle…" : phase === "agent" ? "Agent constructing your model…" : "Dress me + build my 3D model"} ↗
          </button>
          <span className="note">{cloth ? "Cloth added" : "No cloth yet"} · {photoCount}/4 photos. Front plus one more angle minimum.</span>
        </div>
      </section>

      {(phase === "agent" || phase === "dressed" || phase === "done") && (
        <section className="step" id="result">
          <div className="label">Step 03 — You, wearing your cloth {tryonDemo ? "(demo sample)" : ""}</div>
          <div className="grid">
            {Object.entries(views).map(([v, url]) => (
              <div key={v} className="card" style={{ cursor: "default" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`${v} view wearing your cloth`} />
                <h3 style={{ textTransform: "capitalize" }}>{v} view</h3>
                <p>{tryonDemo ? "Sample — demo mode, not a try-on." : "AI-generated try-on."}</p>
              </div>
            ))}
          </div>
          {agentLog.length > 0 && (
            <div className="agentlog" aria-live="polite">
              {agentLog.map((l, i) => <div key={i}>{l}</div>)}
            </div>
          )}
        </section>
      )}

      {phase === "done" && analysis && (
        <section className="step" id="model">
          <div className="label">Step 04 — Your 3D model, constructed as SVG in your browser</div>
          <div className="row" style={{ marginTop: 0, marginBottom: 14 }}>
            <button className={`pill ${tab === "svg" ? "" : "ghost"}`} onClick={() => setTab("svg")}>SVG model</button>
            <button className={`pill ${tab === "turn" ? "" : "ghost"}`} onClick={() => setTab("turn")}>Photo turntable</button>
          </div>
          {tab === "svg" ? (
            <div className="modelgrid">
              {analysis.likeness ? <LikenessModel a={analysis} /> : <SvgModel a={analysis} />}
              <aside className="readout">
                <h3>Agent readout</h3>
                <p className="note">{analysis.likeness
                  ? "Your silhouette traced from your photos, your face mapped, real cloth texture sampled — constructed in your browser. No hosted model, nothing uploaded for this step."
                  : "Could not trace a clean silhouette from those photos, so this is the measured model. Plain-background, full-length photos trace best."}</p>
                <div className="swatches">
                  {analysis.palette.map((c) => <span key={c} title={c} style={{ background: c }} />)}
                </div>
                <dl>
                  <div><dt>Cloth palette</dt><dd>{analysis.palette.join(" · ")}</dd></div>
                  <div><dt>Skin / hair</dt><dd><i style={{ background: analysis.skin }} /> {analysis.skin} · <i style={{ background: analysis.hair }} /> {analysis.hair}</dd></div>
                  <div><dt>Proportions</dt><dd>shoulder {(analysis.shoulder * 100).toFixed(0)} · waist {(analysis.waist * 100).toFixed(0)} · hip {(analysis.hip * 100).toFixed(0)} per 100 height</dd></div>
                  <div><dt>Garment read</dt><dd>{analysis.hem} hem, {analysis.sleeves} sleeves</dd></div>
                </dl>
              </aside>
            </div>
          ) : <Turntable views={views} />}
          <details className="glb">
            <summary>Optional: photoreal GLB attempt (free GPU queue, may be slow)</summary>
            <div className="row">
              <button className="pill ghost" onClick={runGlb}>Try GLB generation ↗</button>
              {glbNote && <span className="note">{glbNote}</span>}
            </div>
            {glbUrl && <div style={{ marginTop: 14 }}><ModelViewer src={glbUrl} /></div>}
          </details>
        </section>
      )}

      <section className="step">
        <div className="label">Step 05 — Measurements for the tailor (optional)</div>
        <div className="inputs">
          {(["height", "chest", "waist"] as const).map((k) => (
            <div className="field" key={k}>
              <label htmlFor={k}>{k} (cm)</label>
              <input id={k} inputMode="decimal" placeholder="—" value={measure[k]} onChange={(e) => setMeasure({ ...measure, [k]: e.target.value.replace(/[^0-9.]/g, "") })} />
            </div>
          ))}
        </div>
        {size && <p className="note" style={{ marginTop: 12 }}>Suggested size from chest: <b>{size}</b>. Final cut stays with your tailor.</p>}
        <div className="sheet">{sheet}</div>
        <div className="row">
          <button className="pill ghost" onClick={async () => { await navigator.clipboard.writeText(sheet); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
            {copied ? "Copied" : "Copy tailor sheet"} ↗
          </button>
        </div>
      </section>

      <footer>
        AsoFit for HackTheFashion. Your cloth and photos are sent only for the try-on step you start, after your consent. The agent analysis and SVG construction happen in your browser. AI-generated try-on images are labelled on screen; demo mode never presents samples as your result.
      </footer>
    </main>
  );
}
