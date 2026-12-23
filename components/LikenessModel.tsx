"use client";
import { useEffect, useRef, useState } from "react";
import type { Analysis } from "@/lib/analyze";
import type { TracedView } from "@/lib/likeness";

// The model is constructed from the person's own traced silhouettes:
// each angle layer is their silhouette path filled with their photo,
// garment region textured with the real cloth, face mapped on top.
// Dragging crossfades + narrows between angles so it turns like a model.
const ANGLES: Record<string, number> = { front: 0, right: 90, back: 180, left: 270 };

export function LikenessModel({ a }: { a: Analysis }) {
  const [angle, setAngle] = useState(0);
  const [auto, setAuto] = useState(true);
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{ x: number; angle: number } | null>(null);
  useEffect(() => {
    if (!auto) return;
    let raf = 0; let last = performance.now();
    const tick = (t: number) => { setAngle((v) => (v + (t - last) * 0.04) % 360); last = t; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [auto]);

  const layers = a.traced.filter((t) => t.ok);
  const label = ["front", "right", "back", "left"][Math.round((((angle % 360) + 360) % 360) / 90) % 4];
  const shadeX = 50 + Math.sin((angle * Math.PI) / 180) * 36;

  const layerStyle = (t: TracedView) => {
    const delta = ((angle - (ANGLES[t.view] ?? 0)) * Math.PI) / 180;
    const facing = Math.cos(delta);
    const opacity = Math.pow(Math.max(0, facing), 2.4);
    const narrow = 0.58 + 0.42 * Math.abs(facing);
    return { opacity, narrow, facing };
  };

  return (
    <div>
      <div className="svgstage"
        onPointerDown={(e) => { drag.current = { x: e.clientX, angle }; setAuto(false); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e) => { if (drag.current) setAngle((((drag.current.angle + (e.clientX - drag.current.x) * 0.55) % 360) + 360) % 360); }}
        onPointerUp={() => { drag.current = null; }}
        onPointerLeave={() => { drag.current = null; }}>
        <svg viewBox="0 0 400 560" role="img" aria-label={`Model constructed from your traced silhouette and face, ${label} view`} style={{ transform: `scale(${zoom})` }}>
          <defs>
            <pattern id="realcloth" width="150" height="150" patternUnits="userSpaceOnUse">
              <image href={a.clothTexture} width="150" height="150" preserveAspectRatio="xMidYMid slice" />
            </pattern>
            <linearGradient id="likeshade" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#000" stopOpacity="0.18" />
              <stop offset={`${shadeX}%`} stopColor="#fff" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#000" stopOpacity="0.18" />
            </linearGradient>
            <radialGradient id="likefloor" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0%" stopColor="#141414" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#141414" stopOpacity="0" />
            </radialGradient>
            {layers.map((t) => (
              <clipPath key={t.view} id={`sil-${t.view}`}><path d={t.path} /></clipPath>
            ))}
          </defs>
          <ellipse cx="200" cy="524" rx="128" ry="17" fill="url(#likefloor)" />
          {layers.map((t) => {
            const { opacity, narrow } = layerStyle(t);
            if (opacity < 0.015) return null;
            return (
              <g key={t.view} opacity={opacity} transform={`translate(200 0) scale(${narrow} 1) translate(-200 0)`}>
                {/* traced silhouette filled with their own photo */}
                <g clipPath={`url(#sil-${t.view})`}>
                  <image href={t.img} x={t.imgBox.x} y={t.imgBox.y} width={t.imgBox.w} height={t.imgBox.h} preserveAspectRatio="none" />
                  {/* real cloth texture over the garment region */}
                  {t.garmentPath && <path d={t.garmentPath} fill="url(#realcloth)" opacity={a.demo ? 0.34 : 0.14} />}
                  <path d={t.path} fill="url(#likeshade)" />
                </g>
                <path d={t.path} fill="none" stroke="#14141433" strokeWidth="1.6" />
                {/* mapped face / hair crop */}
                {t.face && <image href={t.face.src} x={t.face.x} y={t.face.y} width={t.face.w} height={t.face.h} />}
              </g>
            );
          })}
        </svg>
        <span className="badge tag">{label} · {Math.round(angle)}°</span>
      </div>
      <div className="row">
        <button className="pill ghost" onClick={() => { setAuto(false); setAngle((v) => (v - 45 + 360) % 360); }}>← Turn</button>
        <button className="pill ghost" onClick={() => { setAuto(false); setAngle((v) => (v + 45) % 360); }}>Turn →</button>
        <button className="pill ghost" onClick={() => setAuto(!auto)}>{auto ? "Pause spin" : "Auto-rotate"} ↗</button>
        <button className="pill ghost" onClick={() => setZoom((z) => Math.min(1.5, z + 0.15))}>Zoom +</button>
        <button className="pill ghost" onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))}>Zoom −</button>
        <span className="note">Drag sideways — your traced silhouette turns with you.</span>
      </div>
    </div>
  );
}
