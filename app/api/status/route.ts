import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export async function GET() {
  const clothsy = !!process.env.CLOTHSY_API_KEY;
  const tripo = !!process.env.TRIPO_API_KEY;
  return NextResponse.json({ clothsy, tripo, demo: !clothsy || !tripo });
}
