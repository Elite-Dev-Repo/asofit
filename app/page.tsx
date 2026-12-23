"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { GARMENTS, VIEWS, View } from "@/lib/garments";
import { ModelViewer, Turntable } from "@/components/Viewer";

type Phase = "idle" | "tryon" | "dressed" | "model" | "done";
const HINTS: Record<View, string> = {
  front: "Required. Full length, facing camera.",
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
  const [garmentId, setGarmentId] = useState(GARMENTS[0].id);
  const [photos, setPhotos] = useState<Partial<Record<View, File>>>({});
  const [previews, setPreviews] = useState<Partial<Record<View, string>>>({});
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [views, setViews] = useState<Record<string, string>>({});
  const [demo, setDemo] = useState<boolean | null>(null);
  const [tryonDemo, setTryonDemo] = useState(false);
  const [modelUrl, setModelUrl] = useState("");
  const [modelDemo, setModelDemo] = useState(false);
  const [showTurn, setShowTurn] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [engine, setEngine] = useState("");
  const [modelNote, setModelNote] = useState("");
  const [measure, setMeasure] = useState({ height: "", chest: "", waist: "" });
  const [copied, setCopied] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const garment = GARMENTS.find((g) => g.id === garmentId)!;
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
    `Style: ${garment.name} (${garment.fabric})`,
    measure.height && `Height: ${measure.height} cm`,
    measure.chest && `Chest: ${measure.chest} cm`,
    measure.waist && `Waist: ${measure.waist} cm`,
    size && `Suggested size: ${size}`,
    `Views fitted: ${Object.keys(views).join(", ") || "pending"}`,
  ].filter(Boolean).join("\n");

  async function onPhoto(view: View, file?: File) {
    if (!file) return;
    const small = await shrink(file);
    setPhotos((p) => ({ ...p, [view]: small }));
    setPreviews((p) => ({ ...p, [view]: URL.createObjectURL(small) }));
  }

  async function runTryon() {
    setError(""); setModelUrl(""); setShowTurn(false);
    if (!photos.front) return setError("Add your front photo first.");
    if (photoCount < 2) return setError("Add at least 2 photos — front plus left, back or right — so the 3D model has another angle.");
    if (!consent) return setError("Tick the consent box first: adult, your own photos, agree to processing.");
    setPhase("tryon");
    const form = new FormData();
    form.set("garmentId", garmentId); form.set("consent", "true");
    for (const v of VIEWS) if (photos[v]) form.set(v, photos[v]!);
    const res = await fetch("/api/tryon", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setPhase("idle"); return setError(data.error || "Try-on failed. Try again."); }
    setViews(data.views); setTryonDemo(!!data.demo); setPhase("dressed");
    document.getElementById("result")?.scrollIntoView({ behavior: "smooth" });
  }

  async function runModel(prefer?: string) {
    setError(""); setPhase("model"); setProgress(5); setModelNote("Starting 3D generation…");
    const res = await fetch("/api/model", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ views, prefer }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setPhase("dressed"); setShowTurn(true); setModelNote(""); return setError(`${data.error || "3D failed."} Showing the turntable instead.`); }
    setEngine(data.engine || ""); setModelNote(data.note || "");
    if (data.status === "success" && data.modelUrl) {
      setModelUrl(data.modelUrl); setModelDemo(!!data.demo); setPhase("done"); setProgress(100); return;
    }
    const taskId = data.taskId;
    let tries = 0;
    pollRef.current = setInterval(async () => {
      tries++;
      const r = await fetch(`/api/model?taskId=${encodeURIComponent(taskId)}`);
      const d = await r.json().catch(() => ({}));
      if (typeof d.progress === "number") setProgress(Math.max(5, d.progress));
      else setProgress(Math.min(90, 5 + tries));
      if (d.note) setModelNote(d.note);
      if (d.engine) setEngine(d.engine);
      if (d.status === "success" && d.modelUrl) {
        if (pollRef.current) clearInterval(pollRef.current);
        setModelUrl(d.modelUrl); setModelDemo(!!d.demo); setPhase("done"); setProgress(100);
        setModelNote(d.engine === "hunyuan" ? "Model generated with Hunyuan3D (free GPU)." : d.engine === "tripo" ? "Model generated with Tripo." : "");
      } else if (d.status === "failed" && d.canFallback && prefer !== "tripo") {
        if (pollRef.current) clearInterval(pollRef.current);
        setModelNote("Free 3D engine failed, trying the backup engine…");
        runModel("tripo");
      } else if (d.status === "failed" || tries > 90) {
        if (pollRef.current) clearInterval(pollRef.current);
        setPhase("dressed"); setShowTurn(true); setModelNote("");
        setError(`${d.error || "3D generation did not finish."} Showing the turntable of your dressed views instead.`);
      }
    }, 5000);
  }

  return (
    <main className="wrap">
      <div className="top">
        <div className="logo">AsoFit</div>
        {demo !== null && <span className={`badge ${demo ? "demo" : ""}`}>{demo ? "Demo mode — sample results" : "Live pipeline"}</span>}
      </div>

      <h1>See yourself in the cloth. Then <em>turn around</em> in 3D.</h1>
      <p className="lede">Upload 2–4 photos of yourself — front, left, back, right. Pick an aso-ebi, agbada or ankara style. AsoFit dresses every angle, then builds a 3D model of you wearing it, before the tailor cuts a single yard.</p>
      {demo && <p className="note">Demo mode is on because the try-on key is not set yet: you will see clearly labelled sample views and a sample 3D model. 3D generation itself runs on a free Hunyuan3D GPU once real dressed views exist.</p>}

      <section className="step">
        <div className="label">Step 01 — Pick the cloth</div>
        <div className="grid">
          {GARMENTS.map((g) => (
            <button key={g.id} className={`card ${g.id === garmentId ? "sel" : ""}`} onClick={() => setGarmentId(g.id)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.image} alt={g.name} />
              <h3>{g.name}</h3><p>{g.note}</p>
            </button>
          ))}
        </div>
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
          <span>I am an adult, these are my own photos, and I agree to them being processed for virtual try-on and 3D generation. Try-on images are AI-generated.</span>
        </label>
        {error && <div className="err">{error}</div>}
        <div className="row">
          <button className="pill" disabled={phase === "tryon" || phase === "model"} onClick={runTryon}>
            {phase === "tryon" ? "Dressing every angle…" : `Try on the ${garment.name}`} ↗
          </button>
          <span className="note">{photoCount}/4 photos added. Front plus one more angle minimum.</span>
        </div>
      </section>

      {(phase === "dressed" || phase === "model" || phase === "done") && (
        <section className="step" id="result">
          <div className="label">Step 03 — You, wearing it {tryonDemo ? "(demo sample views)" : ""}</div>
          <div className="grid">
            {Object.entries(views).map(([v, url]) => (
              <div key={v} className="card" style={{ cursor: "default" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`${v} view wearing ${garment.name}`} />
                <h3 style={{ textTransform: "capitalize" }}>{v} view</h3>
                <p>{tryonDemo ? "Sample view — demo mode." : "AI-generated try-on."}</p>
              </div>
            ))}
          </div>
          <div className="row">
            <button className="pill" disabled={phase === "model"} onClick={() => runModel()}>
              {phase === "model" ? "Building your 3D self…" : "Build my 3D model"} ↗
            </button>
            <button className="pill ghost" onClick={() => setShowTurn(!showTurn)}>{showTurn ? "Hide turntable" : "Turntable view"} ↗</button>
          </div>
          {phase === "model" && <div className="progress"><i style={{ width: `${progress ?? 10}%` }} /></div>}
          {modelNote && <p className="note" style={{ marginTop: 10 }}>{modelNote}</p>}
          {showTurn && <div style={{ marginTop: 18 }}><Turntable views={views} /></div>}
        </section>
      )}

      {phase === "done" && modelUrl && (
        <section className="step">
          <div className="label">Step 04 — Turn yourself around {modelDemo ? "(demo sample model)" : ""}</div>
          <ModelViewer src={modelUrl} />
          {modelDemo ? <p className="note">This is a sample 3D model shown in demo mode, not generated from your photos.</p> : engine && <p className="note">Generated from your dressed views{engine === "hunyuan" ? " with Hunyuan3D (free GPU)" : engine === "tripo" ? " with Tripo" : ""}. Drag to rotate, scroll or pinch to zoom.</p>}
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
        AsoFit for HackTheFashion. Photos are sent only for the try-on and 3D steps you start, after your consent. AI-generated try-on images are labelled on screen. Demo mode uses sample views and a sample model and never presents them as your result.
      </footer>
    </main>
  );
}
