import { NextResponse } from "next/server";
import type { GuessSubmode } from "@/lib/game-engine/types";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";

export async function GET(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: false,
    requireActive: true,
  });
  if (!guard.ok) {
    return NextResponse.json({
      active: { guess: {}, draft: null, quiz: null, duels: [] },
    });
  }

  const [{ data: sessions }, { data: duelRows }] = await Promise.all([
    guard.adminDb
      .from("game_sessions")
      .select("id, mode, submode, updated_at")
      .eq("user_id", guard.userId)
      .eq("status", "in_progress")
      .order("updated_at", { ascending: false }),
    guard.adminDb
      .from("duel_members")
      .select("room_id, duel_rooms(id, invite_code, status, expires_at)")
      .eq("user_id", guard.userId),
  ]);

  const guess: Partial<Record<GuessSubmode, string>> = {};
  let draft: string | null = null;
  let quiz: string | null = null;

  for (const s of sessions ?? []) {
    if (s.mode === "guess" && s.submode && !guess[s.submode as GuessSubmode]) {
      guess[s.submode as GuessSubmode] = s.id;
    } else if (s.mode === "draft" && !draft) {
      draft = s.id;
    } else if (s.mode === "quiz" && !quiz) {
      quiz = s.id;
    }
  }

  const duels: Array<{ roomId: string; inviteCode: string; status: string }> = [];
  for (const row of duelRows ?? []) {
    const room = row.duel_rooms as unknown as {
      id: string;
      invite_code: string;
      status: string;
      expires_at: string;
    } | null;
    if (
      room &&
      (room.status === "lobby" || room.status === "in_progress") &&
      new Date(room.expires_at).getTime() > Date.now()
    ) {
      duels.push({
        roomId: room.id,
        inviteCode: room.invite_code,
        status: room.status,
      });
    }
  }

  return NextResponse.json(
    { active: { guess, draft, quiz, duels } },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
