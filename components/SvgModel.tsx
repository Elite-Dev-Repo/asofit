"use client";
import { useEffect, useRef, useState } from "react";
import type { Analysis } from "@/lib/analyze";

// Parametric SVG person constructed from the agent's pixel analysis.
// Drag rotates 0-360deg: width, face/back details, arm swing and shading
// all interpolate with the angle so it turns like a model, not a photo flip.
export function SvgModel({ a }: { a: Analysis }) {
  const [angle, setAngle] = useState(0);
  const [auto, setAuto] = useState(true);
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{ x: number; angle: number } | null>(null);
  useEffect(() => {
    if (!auto) return;
    let raf = 0; let last = performance.now();
    const tick = (t: number) => { setAngle((v) => (v + (t - last) * 0.045) % 360); last = t; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [auto]);

  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const widthScale = 0.42 + 0.58 * Math.abs(cos); // side profile is narrower
  const face = Math.max(0, cos); // front features fade as you turn away
  const back = Math.max(0, -cos);
  const side = Math.abs(sin);
  const label = ["front", "right", "back", "left"][Math.round(((angle % 360) + 360) % 360 / 90) % 4];

  const cx = 200;
  const H = 470; // body height in svg units, head top ~40
  const sh = (a.shoulder * H) / 2, wa = (a.waist * H) / 2, hp = (a.hip * H) / 2;
  const hemY = a.hem === "long" ? 478 : a.hem === "midi" ? 408 : 348;
  const flare = hp * 1.45 + 14;
  const [c0, c1 = c0, c2 = c1, c3 = c2, c4 = c3] = a.palette;
  const armSwing = sin * 16;
  const sleeveW = a.sleeves === "wide" ? 46 : a.sleeves === "normal" ? 26 : 8;
  const shadeX = 50 + sin * 38;

  const garment = `M ${cx - sh} 128
    C ${cx - sh - 6} 190, ${cx - wa - 4} 220, ${cx - wa} 252
    C ${cx - hp - 8} 292, ${cx - flare} ${hemY - 70}, ${cx - flare} ${hemY}
    Q ${cx} ${hemY + 16} ${cx + flare} ${hemY}
    C ${cx + flare} ${hemY - 70}, ${cx + hp + 8} 292, ${cx + wa} 252
    C ${cx + wa + 4} 220, ${cx + sh + 6} 190, ${cx + sh} 128
    Q ${cx} 112 ${cx - sh} 128 Z`;
  const arm = (dir: 1 | -1) => {
    const sx = cx + dir * (sh - 2), ex = cx + dir * (sh + sleeveW * 0.55) + armSwing * dir, hx = cx + dir * (hp + 16) + armSwing * dir;
    return {
      sleeve: `M ${sx} 130 L ${ex} 238 L ${ex - dir * sleeveW} 252 L ${cx + dir * wa} 196 Z`,
      hand: [hx, 300] as const,
      limb: `M ${ex - dir * sleeveW * 0.4} 246 Q ${hx} 278 ${hx} 298`,
    };
  };
  const L = arm(-1), R = arm(1);

  return (
    <div>
      <div className="svgstage"
        onPointerDown={(e) => { drag.current = { x: e.clientX, angle }; setAuto(false); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e) => { if (drag.current) setAngle(((drag.current.angle + (e.clientX - drag.current.x) * 0.55) % 360 + 360) % 360); }}
        onPointerUp={() => { drag.current = null; }}
        onPointerLeave={() => { drag.current = null; }}>
        <svg viewBox="0 0 400 560" role="img" aria-label={`SVG model of you wearing your cloth, ${label} view`} style={{ transform: `scale(${zoom})` }}>
          <defs>
            <pattern id="clothpat" width="46" height="46" patternUnits="userSpaceOnUse" patternTransform={`rotate(${angle * 0.15})`}>
              <rect width="46" height="46" fill={c0} />
              <circle cx="12" cy="12" r="8" fill={c1} />
              <circle cx="12" cy="12" r="3.5" fill={c3} />
              <path d="M34 24 l9 11 l-9 11 l-9 -11 Z" fill={c2} />
              <circle cx="36" cy="8" r="4" fill={c4} />
              <path d="M0 40 Q12 32 23 40 T46 40" stroke={c2} strokeWidth="3" fill="none" />
            </pattern>
            <linearGradient id="shade" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#000" stopOpacity="0.34" />
              <stop offset={`${shadeX}%`} stopColor="#fff" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#000" stopOpacity="0.34" />
            </linearGradient>
            <radialGradient id="floor" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0%" stopColor="#141414" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#141414" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx={cx} cy="522" rx={120 * widthScale + 30} ry="17" fill="url(#floor)" />
          <g transform={`translate(${cx} 0) scale(${widthScale} 1) translate(${-cx} 0)`}>
            {/* legs + shoes below hem */}
            <path d={`M ${cx - hp * 0.55} ${hemY - 6} L ${cx - hp * 0.5} 508 L ${cx - 8} 508 L ${cx - 4} ${hemY - 6} Z`} fill={a.hem === "long" ? c1 : a.skin} />
            <path d={`M ${cx + 4} ${hemY - 6} L ${cx + 8} 508 L ${cx + hp * 0.5} 508 L ${cx + hp * 0.55} ${hemY - 6} Z`} fill={a.hem === "long" ? c1 : a.skin} />
            <ellipse cx={cx - hp * 0.42} cy="514" rx="24" ry="8" fill="#241d16" />
            <ellipse cx={cx + hp * 0.42} cy="514" rx="24" ry="8" fill="#241d16" />
            {/* arms behind garment sides */}
            {[L, R].map((armSide, i) => (
              <g key={i}>
                <path d={armSide.limb} stroke={a.skin} strokeWidth="17" strokeLinecap="round" fill="none" />
                <circle cx={armSide.hand[0]} cy={armSide.hand[1]} r="11" fill={a.skin} />
                {a.sleeves !== "none" && <path d={armSide.sleeve} fill="url(#clothpat)" stroke="#00000022" />}
              </g>
            ))}
            {/* garment body */}
            <path d={garment} fill="url(#clothpat)" stroke="#0000002a" strokeWidth="1.5" />
            <path d={garment} fill="url(#shade)" />
            {/* neckline front / back seam + zip */}
            <path d={`M ${cx - 26} 120 Q ${cx} ${120 + 30 * face + 6} ${cx + 26} 120`} stroke={c3} strokeWidth="5" fill="none" opacity={0.25 + face * 0.75} />
            <line x1={cx} y1="124" x2={cx} y2={hemY - 8} stroke="#00000055" strokeWidth="3" strokeDasharray="7 6" opacity={back} />
            <path d={`M ${cx - flare} ${hemY} Q ${cx} ${hemY + 16} ${cx + flare} ${hemY}`} stroke={c2} strokeWidth="6" fill="none" opacity="0.85" />
            {/* waist sash */}
            <path d={`M ${cx - wa - 5} 246 Q ${cx} 260 ${cx + wa + 5} 246 L ${cx + wa + 5} 258 Q ${cx} 270 ${cx - wa - 5} 258 Z`} fill={c2} opacity="0.9" />
            {/* neck + head */}
            <rect x={cx - 13} y="96" width="26" height="34" rx="9" fill={a.skin} />
            <ellipse cx={cx + sin * 7} cy="66" rx="34" ry="42" fill={a.skin} />
            <path d={`M ${cx - 36 + sin * 7} 66 Q ${cx - 38 + sin * 7} 18 ${cx + sin * 7} 20 Q ${cx + 38 + sin * 7} 18 ${cx + 36 + sin * 7} 66 Q ${cx + 20 + sin * 7} 38 ${cx + sin * 7} 40 Q ${cx - 22 + sin * 7} 38 ${cx - 36 + sin * 7} 66 Z`} fill={a.hair} />
            <g opacity={face}>
              <circle cx={cx - 13 + sin * 16} cy="68" r="3.2" fill="#1c1410" />
              <circle cx={cx + 13 + sin * 16} cy="68" r="3.2" fill="#1c1410" />
              <path d={`M ${cx - 9 + sin * 16} 90 Q ${cx + sin * 16} 97 ${cx + 9 + sin * 16} 90`} stroke="#7a4632" strokeWidth="3" fill="none" strokeLinecap="round" />
            </g>
            <ellipse cx={cx} cy="66" rx="34" ry="42" fill="url(#shade)" opacity={0.35 + side * 0.4} />
          </g>
        </svg>
        <span className="badge tag">{label} · {Math.round(angle)}°</span>
      </div>
      <div className="row">
        <button className="pill ghost" onClick={() => { setAuto(false); setAngle((v) => (v - 45 + 360) % 360); }}>← Turn</button>
        <button className="pill ghost" onClick={() => { setAuto(false); setAngle((v) => (v + 45) % 360); }}>Turn →</button>
        <button className="pill ghost" onClick={() => setAuto(!auto)}>{auto ? "Pause spin" : "Auto-rotate"} ↗</button>
        <button className="pill ghost" onClick={() => setZoom((z) => Math.min(1.5, z + 0.15))}>Zoom +</button>
        <button className="pill ghost" onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))}>Zoom −</button>
        <span className="note">Drag sideways to turn your model around.</span>
      </div>
    </div>
  );
}
