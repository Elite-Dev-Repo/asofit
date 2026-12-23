import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const clothsy = !!process.env.CLOTHSY_API_KEY;
  const tripo = !!process.env.TRIPO_API_KEY;
  // Hunyuan3D needs no key, so demo mode depends only on the try-on key.
  return NextResponse.json({ clothsy, tripo, hunyuan: true, hfToken: !!process.env.HF_TOKEN, demo: !clothsy });
}
