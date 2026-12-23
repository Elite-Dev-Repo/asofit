"use client";
import { useEffect, useRef, useState } from "react";

export function ModelViewer({ src }: { src: string }) {
  const [auto, setAuto] = useState(true);
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => { import("@google/model-viewer").catch(() => {}); }, []);
  return (
    <div>
      <div className="viewer">
        {/* @ts-expect-error custom element */}
        <model-viewer ref={ref} src={src} alt="3D model wearing the selected outfit" camera-controls auto-rotate={auto || undefined} shadow-intensity="0.6" exposure="1.05" />
      </div>
      <div className="row">
        <button className="pill ghost" onClick={() => setAuto(!auto)}>{auto ? "Pause spin" : "Auto-rotate"} ↗</button>
        <span className="note">Drag to turn it around. Scroll or pinch to zoom.</span>
      </div>
    </div>
  );
}

export function Turntable({ views }: { views: Record<string, string> }) {
  const order = ["front", "right", "back", "left"].filter((v) => views[v]);
  const [idx, setIdx] = useState(0);
  const startX = useRef<number | null>(null);
  const acc = useRef(0);
  if (!order.length) return null;
  const move = (x: number) => {
    if (startX.current === null) return;
    acc.current += x - startX.current;
    startX.current = x;
    if (Math.abs(acc.current) > 60) {
      setIdx((i) => (i + (acc.current > 0 ? 1 : -1) + order.length) % order.length);
      acc.current = 0;
    }
  };
  return (
    <div>
      <div className="turn"
        onPointerDown={(e) => { startX.current = e.clientX; acc.current = 0; }}
        onPointerMove={(e) => move(e.clientX)}
        onPointerUp={() => { startX.current = null; }}
        onPointerLeave={() => { startX.current = null; }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={views[order[idx]]} alt={`${order[idx]} view wearing the outfit`} draggable={false} />
        <span className="badge tag">{order[idx]} view</span>
      </div>
      <div className="row">
        <button className="pill ghost" onClick={() => setIdx((idx - 1 + order.length) % order.length)}>← Turn</button>
        <button className="pill ghost" onClick={() => setIdx((idx + 1) % order.length)}>Turn →</button>
        <span className="note">Drag sideways to turn around.</span>
      </div>
    </div>
  );
}
