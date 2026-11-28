import { NextResponse } from "next/server";
import type { GuestSavedDraftXI } from "@/lib/guest-storage";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";

export async function GET(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: false,
    requireActive: false,
  });
  if (!guard.ok) return guard.response;

  const [{ data: results }, { data: draftResults }] = await Promise.all([
    guard.adminDb
      .from("game_results")
      .select(
        "id, mode, submode, league_filter, theme_filter, question_count, score_numeric, max_score, duration_seconds, metadata_json, completed_at"
      )
      .eq("user_id", guard.userId)
      .eq("is_invalidated", false)
      .order("completed_at", { ascending: false })
      .limit(60),
    guard.adminDb
      .from("game_results")
      .select("score_numeric, metadata_json, completed_at")
      .eq("user_id", guard.userId)
      .eq("mode", "draft")
      .eq("is_invalidated", false)
      .order("score_numeric", { ascending: false })
      .order("completed_at", { ascending: true })
      .limit(1),
  ]);

  let bestDraft: GuestSavedDraftXI | null = null;
  const topDraft = draftResults?.[0];
  if (topDraft && topDraft.metadata_json) {
    const meta = topDraft.metadata_json as {
      formationId?: string;
      formationCode?: string;
      exactRating?: number;
      captainSlotIndex?: number;
      picks?: Array<{ slotIndex: number; cardId: string }>;
    };
    if (meta.formationId && meta.formationCode && Array.isArray(meta.picks)) {
      bestDraft = {
        formationId: meta.formationId,
        formationCode: meta.formationCode,
        exactRating: Number(meta.exactRating ?? topDraft.score_numeric),
        captainSlotIndex: Number(meta.captainSlotIndex ?? 1),
        picks: meta.picks.map((p) => ({
          slotIndex: Number(p.slotIndex),
          cardId: String(p.cardId),
        })),
        dateIso: topDraft.completed_at,
      };
    }
  }

  return NextResponse.json(
    {
      history: (results ?? []).map((r) => ({
        ...r,
        score_numeric: Number(r.score_numeric),
        max_score: Number(r.max_score),
      })),
      bestDraft,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
