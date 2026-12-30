"use client";
import { useEffect, useRef, useState } from "react";
import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/config";
import {
  PackItem, Mannequin, SAMPLE_MODELS, SAMPLE_ITEMS, REJECTED, Category,
  preflight, demoPreview, captionFor, exportSized, measurementsCard, download, uid, loadImage,
} from "@/lib/pack";

const CATEGORIES: { v: Category; label: string }[] = [
  { v: "top", label: "Top / shirt" }, { v: "dress", label: "Dress" }, { v: "jacket", label: "Jacket / coat" },
  { v: "trousers", label: "Trousers" }, { v: "skirt", label: "Skirt" },
  { v: "footwear", label: "Footwear (not supported yet)" }, { v: "bag", label: "Bag (not supported yet)" },
  { v: "jewellery", label: "Jewellery (not supported yet)" },
];

export default function Home() {
  const [mannequin, setMannequin] = useState<Mannequin>(SAMPLE_MODELS[0]);
  const [consent, setConsent] = useState(false);
  const [shopName, setShopName] = useState("");
  const [items, setItems] = useState<PackItem[]>([]);
  const [realEnabled, setRealEnabled] = useState(false);
  const [realConfirm, setRealConfirm] = useState(false);
  const [clothsyReady, setClothsyReady] = useState<boolean | null>(null);
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [beforeAfter, setBeforeAfter] = useState(50);
  const [demoAfter, setDemoAfter] = useState("");
  const mannequinInput = useRef<HTMLInputElement>(null);
  const batchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then((s) => setClothsyReady(!!s.clothsy)).catch(() => setClothsyReady(false));
    (async () => setDemoAfter(await demoPreview({ original: SAMPLE_ITEMS[0].image } as PackItem, SAMPLE_MODELS[0])))();
  }, []);

  const say = (m: string) => setLog((l) => [...l.slice(-7), m]);
  const patch = (id: string, p: Partial<PackItem>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));

  async function onMannequin(file: File) {
    setError("");
    try {
      const pf = await preflight(file, "Mannequin photo");
      setMannequin({ kind: "own", name: "Your store mannequin", image: pf.dataUrl });
      say(`Mannequin ready. ${pf.fixes.join(". ") || "No fixes needed."} ${pf.warnings.join(" ")}`);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not use that photo."); }
  }

  async function addFiles(files: FileList | File[]) {
    setError("");
    const list = Array.from(files).slice(0, 20 - items.length);
    if (!list.length) { setError("Batch is full at 20 items. Finish or remove some first."); return; }
    for (const file of list) {
      try {
        const pf = await preflight(file, file.name);
        setItems((xs) => [...xs, {
          id: uid(), title: "", category: "top", size: "", condition: "Good", price: "", flaw: "",
          chest: "", length: "", sleeve: "", waist: "", original: pf.dataUrl, rawName: file.name,
          fixes: pf.fixes, warnings: pf.warnings, status: "ready", regenerations: 0,
          idempotencyKey: `pack-${uid()}-${uid()}`,
        }]);
        say(`${file.name}: preflight passed${pf.fixes.length ? ` (${pf.fixes.join("; ")})` : ""}.`);
      } catch (e) { setError(e instanceof Error ? e.message : "A photo could not be used."); }
    }
  }

  async function loadSamples() {
    setError("");
    const made: PackItem[] = [];
    for (const s of SAMPLE_ITEMS) {
      const blob = await (await fetch(s.image)).blob();
      const pf = await preflight(blob, s.title);
      made.push({
        id: uid(), title: s.title, category: s.category, size: s.size, condition: s.condition,
        price: s.price, flaw: s.flaw, chest: s.chest, length: s.length, sleeve: s.sleeve, waist: s.waist,
        original: pf.dataUrl, rawName: "sample item", fixes: pf.fixes,
        warnings: [...pf.warnings, "Sample item with a messy floor-shot background, for the demo."],
        status: "ready", regenerations: 0, idempotencyKey: `pack-${uid()}-${uid()}`,
      });
    }
    setItems(made);
    say("3 sample thrift items loaded. Press Generate packs.");
    document.getElementById("generate")?.scrollIntoView({ behavior: "smooth" });
  }

  function validate(item: PackItem): string | null {
    if (REJECTED.includes(item.category))
      return `${item.category} cannot be placed on a model yet. Sell it with the cleaned real pack instead, no credit spent.`;
    if (!item.title.trim()) return "Add a title first. It improves garment placement and protects the credit.";
    if (item.condition !== "Like new" && !item.flaw.trim())
      return "Add a flaw note, or mark it Like new. Buyers must see condition before they claim.";
    return null;
  }

  async function generateOne(item: PackItem, regenerate = false): Promise<void> {
    const problem = validate(item);
    if (problem) { patch(item.id, { status: "rejected", rejectReason: problem }); say(`${item.title || item.rawName}: ${problem}`); return; }
    patch(item.id, { status: "generating", error: undefined, rejectReason: undefined });
    try {
      if (!realEnabled) {
        await new Promise((r) => setTimeout(r, 700));
        const preview = await demoPreview(item, mannequin);
        patch(item.id, { status: "review", preview, previewKind: "demo", regenerations: item.regenerations + (regenerate ? 1 : 0) });
        say(`${item.title}: demo pack ready. No credit spent.`);
        return;
      }
      if (mannequin.kind === "sample")
        throw new Error("Real generation needs your own consented mannequin photo. Sample models are placeholders for the demo only.");
      const toFile = async (dataUrl: string, name: string) =>
        new File([await (await fetch(dataUrl)).blob()], name, { type: "image/jpeg" });
      const form = new FormData();
      form.append("enableReal", "true");
      form.append("consent", "true");
      form.append("title", item.title);
      form.append("idempotencyKey", regenerate ? `${item.idempotencyKey}-r${item.regenerations + 1}` : item.idempotencyKey);
      form.append("garment", await toFile(item.original, "garment.jpg"));
      form.append("mannequin", await toFile(mannequin.image, "mannequin.jpg"));
      const res = await fetch("/api/pack-tryon", { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.resultUrl) throw new Error(body.error || "Generation failed. Failed try-ons are refunded.");
      let stored = body.resultUrl as string;
      try {
        const img = await loadImage(body.resultUrl);
        const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext("2d")!.drawImage(img, 0, 0);
        stored = c.toDataURL("image/jpeg", 0.92);
      } catch { /* keep remote URL if canvas copy is blocked */ }
      patch(item.id, { status: "review", preview: stored, previewKind: "ai", regenerations: item.regenerations + (regenerate ? 1 : 0) });
      say(`${item.title}: AI preview ready. Match-check it against the real photo.`);
    } catch (e) {
      patch(item.id, { status: "failed", error: e instanceof Error ? e.message : "Generation failed." });
      say(`${item.title}: ${e instanceof Error ? e.message : "failed"}`);
    }
  }

  async function generateAll() {
    if (realEnabled && (!realConfirm || !consent)) {
      setError("Real generation spends 1 credit per finished item. Tick the credit confirmation and mannequin consent first.");
      return;
    }
    setError(""); setRunning(true);
    const queue = items.filter((i) => ["ready", "failed", "rejected"].includes(i.status));
    queue.forEach((i) => patch(i.id, { status: "queued" }));
    for (const item of queue) await generateOne(item);
    setRunning(false);
  }

  const approved = items.filter((i) => i.status === "approved");
  const readyCount = items.filter((i) => ["ready", "failed", "rejected"].includes(i.status)).length;

  async function exportPack(item: PackItem, channel: "instagram" | "whatsapp" | "square") {
    const sizes = { instagram: [1080, 1350], whatsapp: [1080, 1920], square: [1080, 1080] } as const;
    const [w, h] = sizes[channel];
    const base = (item.title || "thrift-item").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    if (item.preview) download(await exportSized(item.preview, w, h,
      item.previewKind === "ai" ? "Styled preview on our store model (AI-generated)" : "Demo preview, not an AI try-on"), `${base}-${channel}-preview.jpg`);
    download(await exportSized(item.original, w, h, "Real item photo"), `${base}-${channel}-real.jpg`);
    download(await exportSized(measurementsCard(item), w, h), `${base}-${channel}-measurements.jpg`);
    say(`${item.title}: ${channel} pack exported (${w}×${h}).`);
  }

  return (
    <main className="wrap">
      <header className="top">
        <div className="logo">{PRODUCT_NAME}</div>
        <span className="badge">For thrift &amp; resale sellers</span>
      </header>
      <h1>Hanger shot in. <em>Listing pack</em> out.</h1>
      <p className="lede">
        For one-of-one sellers on Instagram and WhatsApp: turn the floor photo you already took into a
        trusted listing pack, on-body preview plus real photos, measurements and caption, in under a minute.
        No modelling, no steaming theatre, no lying about the item.
      </p>
      <p className="note">
        The job, priced: <b>first 10 packs free</b>, then pay per pack or in bundles of 50 / 200 / 500.
        You only pay for a pack you approved. Failed generations cost you nothing.
      </p>
      <div className="row">
        <button className="pill" onClick={loadSamples}>Try the demo batch ↗</button>
        <a className="pill ghost" href="#studio" style={{ textDecoration: "none" }}>Open the studio</a>
      </div>

      <section className="step">
        <div className="label">Before / after · drag the slider</div>
        <div className="ba">
          <img src={SAMPLE_ITEMS[0].image} alt="Sample garment shot on a messy floor" />
          {demoAfter && <img src={demoAfter} alt="Demo listing preview" style={{ clipPath: `inset(0 0 0 ${beforeAfter}%)` }} />}
          <span className="ba-tag left">Your hanger / floor shot</span>
          <span className="ba-tag right">Listing pack preview</span>
          <input type="range" min={0} max={100} value={beforeAfter} onChange={(e) => setBeforeAfter(+e.target.value)} aria-label="Before after slider" />
        </div>
        <p className="note">Demo preview shown. With real generation on, Clothsy AI puts the garment on your store mannequin. The real photo always stays in the pack.</p>
      </section>

      <section className="step" id="studio">
        <div className="label">Step 01 · Your store mannequin, set once</div>
        <div className="grid">
          {SAMPLE_MODELS.map((m) => (
            <button key={m.name} className={`card ${mannequin.name === m.name ? "sel" : ""}`} onClick={() => setMannequin(m)}>
              <img src={m.image} alt={m.name} /><h3>{m.name}</h3>
              <p>Placeholder for the demo. Licensed base models replace these.</p>
            </button>
          ))}
          <button className={`card ${mannequin.kind === "own" ? "sel" : ""}`} onClick={() => mannequinInput.current?.click()}>
            {mannequin.kind === "own" ? <img src={mannequin.image} alt="Your store mannequin" /> :
              <div className="slot" style={{ minHeight: 190 }}><b>Upload yours</b><span>Full-length, facing camera, plain background</span></div>}
            <h3>Your own mannequin</h3><p>One consented portrait, reused for every listing.</p>
          </button>
        </div>
        <input ref={mannequinInput} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && onMannequin(e.target.files[0])} />
        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>I confirm the mannequin is an adult, the photo is mine or I have written consent to use it,
          and I agree to AI try-on processing. Sample models are placeholders and are never used for real generation.</span>
        </label>
        <div className="inputs" style={{ marginTop: 14 }}>
          <div className="field"><label>Shop name for captions</label>
            <input value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="@yourthriftpage" /></div>
        </div>
      </section>

      <section className="step">
        <div className="label">Step 02 · Batch upload, up to 20 items</div>
        <div className="slot" onClick={() => batchInput.current?.click()} onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
          <b>Drop hanger / floor photos here, or tap to add</b>
          <span>Preflight fixes size, format and rotation before any credit is spent. {items.length}/20 in batch.</span>
        </div>
        <input ref={batchInput} type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && addFiles(e.target.files)} />
        <div className="row">
          <button className="pill ghost" onClick={loadSamples}>Load 3 sample items</button>
          {items.length > 0 && <button className="pill ghost" onClick={() => setItems([])}>Clear batch</button>}
        </div>

        {items.map((item) => (
          <article key={item.id} className="item">
            <img className="item-img" src={item.original} alt={item.title || item.rawName} />
            <div className="item-body">
              <div className="row" style={{ marginTop: 0, justifyContent: "space-between" }}>
                <b>{item.title || item.rawName}</b>
                <span className={`badge ${item.status === "approved" ? "" : "demo"}`}>{item.status}</span>
              </div>
              {(item.fixes.length > 0 || item.warnings.length > 0) &&
                <p className="note">{[...item.fixes.map((f) => `Fixed: ${f}`), ...item.warnings].join(" ")}</p>}
              {item.rejectReason && <p className="err">{item.rejectReason}</p>}
              {item.error && <p className="err">{item.error}</p>}
              <div className="inputs">
                <div className="field"><label>Title *</label><input value={item.title} placeholder="Vintage denim jacket"
                  onChange={(e) => patch(item.id, { title: e.target.value })} /></div>
                <div className="field"><label>Category</label>
                  <select value={item.category} onChange={(e) => patch(item.id, { category: e.target.value as Category })}>
                    {CATEGORIES.map((c) => <option key={c.v} value={c.v}>{c.label}</option>)}
                  </select></div>
                <div className="field"><label>Size on label</label><input value={item.size} placeholder="M / UK 12"
                  onChange={(e) => patch(item.id, { size: e.target.value })} /></div>
                <div className="field"><label>Condition</label>
                  <select value={item.condition} onChange={(e) => patch(item.id, { condition: e.target.value })}>
                    {["Like new", "Good", "Fair, flaws noted"].map((c) => <option key={c}>{c}</option>)}
                  </select></div>
                <div className="field"><label>Price</label><input value={item.price} placeholder="₦15,000"
                  onChange={(e) => patch(item.id, { price: e.target.value })} /></div>
                <div className="field"><label>Flaw note</label><input value={item.flaw} placeholder="Small fade on cuff"
                  onChange={(e) => patch(item.id, { flaw: e.target.value })} /></div>
                {(["chest", "length", "sleeve", "waist"] as const).map((k) => (
                  <div className="field" key={k}><label>{k} (inches)</label>
                    <input inputMode="decimal" value={item[k]} onChange={(e) => patch(item.id, { [k]: e.target.value })} /></div>
                ))}
              </div>

              {item.preview && (item.status === "review" || item.status === "approved") && (
                <div className="match">
                  <figure><img src={item.original} alt="Real garment" /><figcaption>Real item. Judge colour and condition here.</figcaption></figure>
                  <figure><img src={item.preview} alt="Listing preview" />
                    <figcaption>{item.previewKind === "ai"
                      ? "Styled preview on our store model (AI-generated)."
                      : "Demo preview, not an AI try-on. Real generation puts it on your mannequin."}</figcaption></figure>
                </div>
              )}
              {item.status === "review" && (
                <>
                  <p className="note">Match check: does the preview match the real garment&apos;s colour, pattern, length and neckline?</p>
                  <div className="row">
                    <button className="pill" onClick={() => { patch(item.id, { status: "approved" }); say(`${item.title}: pack approved.`); }}>Approve pack ↗</button>
                    <button className="pill ghost" disabled={running} onClick={() => generateOne(item, true)}>Regenerate once</button>
                    <button className="pill ghost" onClick={() => patch(item.id, { status: "dropped", preview: undefined })}>Drop preview, keep real pack</button>
                  </div>
                </>
              )}
              {(item.status === "approved" || item.status === "dropped") && (
                <div className="pack">
                  <div className="pack-imgs">
                    {item.preview && <img src={item.preview} alt="Preview" />}
                    <img src={item.original} alt="Real item" />
                    <img src={measurementsCard(item)} alt="Measurements card" />
                  </div>
                  <pre className="sheet">{captionFor(item, shopName)}</pre>
                  <div className="row">
                    <button className="pill" onClick={async () => {
                      await navigator.clipboard.writeText(captionFor(item, shopName));
                      setCopied(item.id); setTimeout(() => setCopied(""), 2000);
                    }}>{copied === item.id ? "Caption copied ✓" : "Copy caption ↗"}</button>
                    <button className="pill ghost" onClick={() => exportPack(item, "instagram")}>Instagram 4:5</button>
                    <button className="pill ghost" onClick={() => exportPack(item, "whatsapp")}>WhatsApp 9:16</button>
                    <button className="pill ghost" onClick={() => exportPack(item, "square")}>Square 1:1</button>
                  </div>
                </div>
              )}
              <div className="row">
                <button className="pill ghost" onClick={() => setItems((xs) => xs.filter((x) => x.id !== item.id))}>Remove item</button>
              </div>
            </div>
          </article>
        ))}
      </section>

      <section className="step" id="generate">
        <div className="label">Step 03 · Generate packs</div>
        <div className="card" style={{ cursor: "default" }}>
          <h3>{realEnabled ? "Real Clothsy generation" : "Demo mode (default)"}</h3>
          <p>{realEnabled
            ? "Clothsy AI puts each garment on your mannequin. 1 credit per finished item, failed items refunded."
            : "Packs are assembled with a clearly labelled demo preview. No credits are spent. Turn on real generation only when you mean it."}</p>
          <p className="note">Deployment check: {clothsyReady === null ? "checking…" : clothsyReady ? "Clothsy key configured." : "no Clothsy key on this deployment, demo only."}</p>
          <label className="consent">
            <input type="checkbox" checked={realEnabled} disabled={!clothsyReady}
              onChange={(e) => { setRealEnabled(e.target.checked); setRealConfirm(false); }} />
            <span>Enable real Clothsy generation for this batch</span>
          </label>
          {realEnabled && (
            <label className="consent">
              <input type="checkbox" checked={realConfirm} onChange={(e) => setRealConfirm(e.target.checked)} />
              <span>I understand this spends 1 credit per finished item ({readyCount} item{readyCount === 1 ? "" : "s"} queued),
              and my own consented mannequin photo will be processed.</span>
            </label>
          )}
          <div className="row">
            <button className="pill" disabled={running || readyCount === 0} onClick={generateAll}>
              {running ? "Generating…" : `Generate ${readyCount} pack${readyCount === 1 ? "" : "s"} ↗`}
            </button>
            <span className="note">{approved.length} approved · {items.length} in batch</span>
          </div>
          {log.length > 0 && <div className="agentlog">{log.map((l, i) => <div key={i}>› {l}</div>)}</div>}
        </div>
        {error && <p className="err">{error}</p>}
      </section>

      <section className="step">
        <div className="label">The honesty rule</div>
        <p className="lede" style={{ fontSize: 16 }}>
          The preview shows drape and proportion. It is never evidence of condition, exact colour, or fit.
          Colour comes from the real photo, condition from the flaw note, fit from measurements. Every pack says so.
          That is what stops &quot;not as described&quot; disputes, and it is why buyers trust the next listing too.
        </p>
        <p className="note">
          Channel note: Instagram and WhatsApp packs are ready now. Marketplace packs keep the real photo first
          with a labelled preview, and some marketplaces do not allow AI listing images at all, so check the
          current rules of the app you list on.
        </p>
      </section>

      <footer>
        {PRODUCT_NAME} · {PRODUCT_TAGLINE} One-of-one inventory, listed at brand speed.
        AI previews are labelled on the image and in the caption. Demo previews are labelled as demo.
      </footer>
    </main>
  );
}
