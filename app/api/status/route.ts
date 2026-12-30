import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
// Demo mode is the default in the UI regardless of key presence.
// Real generation additionally requires explicit seller opt-in per batch.
export async function GET() {
  const clothsy = !!process.env.CLOTHSY_API_KEY;
  return NextResponse.json({ clothsy, demoDefault: true, realRequiresOptIn: true });
}
