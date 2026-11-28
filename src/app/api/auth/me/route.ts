import { NextResponse } from "next/server";
import { getCurrentUserSummary } from "@/lib/auth/session";

export async function GET() {
  const user = await getCurrentUserSummary();
  return NextResponse.json(
    { user },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
