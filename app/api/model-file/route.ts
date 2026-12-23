import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("url");
  if (!raw) return NextResponse.json({ error: "url required" }, { status: 400 });
  let url: URL;
  try { url = new URL(raw); } catch { return NextResponse.json({ error: "Bad url" }, { status: 400 }); }
  if (url.protocol !== "https:" || !/(^|\.)(tripo3d\.(ai|com)|hf\.space)$/.test(url.hostname))
    return NextResponse.json({ error: "Only model files from the 3D engines can be proxied." }, { status: 403 });
  const upstream = await fetch(url.toString());
  if (!upstream.ok || !upstream.body) return NextResponse.json({ error: `Model download failed (${upstream.status}). It may have expired; generate again.` }, { status: 502 });
  return new Response(upstream.body, {
    headers: { "Content-Type": "model/gltf-binary", "Content-Disposition": 'attachment; filename="asofit-model.glb"', "Cache-Control": "private, max-age=300" },
  });
}
