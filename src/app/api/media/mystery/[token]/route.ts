import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getPhotoStageForAttempts } from "@/lib/game-engine/guess";
import { verifyMysteryMediaToken } from "@/lib/security/media-token";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const payload = verifyMysteryMediaToken(token);
  if (!payload) {
    return NextResponse.json({ error: "Invalid or expired media token." }, { status: 403 });
  }

  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    rateLimit: { prefix: "media-mystery", maxRequests: 120, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  const { data: session } = await guard.adminDb
    .from("game_sessions")
    .select("user_id, mode, submode")
    .eq("id", payload.sessionId)
    .maybeSingle();

  if (
    !session ||
    session.user_id !== guard.userId ||
    session.mode !== "guess" ||
    session.submode !== "photo"
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { data: round } = await guard.adminDb
    .from("game_rounds")
    .select("private_target_json, attempts_used, status")
    .eq("session_id", payload.sessionId)
    .eq("round_index", payload.roundIndex)
    .maybeSingle();

  if (!round) {
    return NextResponse.json({ error: "Round not found." }, { status: 404 });
  }

  const target = round.private_target_json as {
    slug?: string;
    opaqueMysteryHash?: string;
  };
  if (target.slug !== payload.assetSlug) {
    return NextResponse.json({ error: "Forbidden target mismatch." }, { status: 403 });
  }

  const authorizedStage = getPhotoStageForAttempts(
    Number(round.attempts_used),
    round.status !== "active"
  );
  if (payload.stage !== authorizedStage) {
    return NextResponse.json(
      { error: "Requested blur clarity is not unlocked yet." },
      { status: 403 }
    );
  }

  const hash = target.opaqueMysteryHash ?? "";
  if (!/^[a-z0-9]{6,64}$/.test(hash)) {
    return NextResponse.json({ error: "Invalid asset hash." }, { status: 404 });
  }

  const filePath = path.resolve(
    process.cwd(),
    "private-media",
    "mystery",
    `${hash}-${authorizedStage}.webp`
  );

  try {
    const fileBuf = await fs.readFile(filePath);
    return new NextResponse(fileBuf, {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Mystery asset unavailable." }, { status: 404 });
  }
}
