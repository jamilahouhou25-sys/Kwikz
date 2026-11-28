import { NextResponse } from "next/server";
import { validateDraftPoolCapacity } from "@/lib/game-engine/draft";
import { validateQuizPoolCapacity } from "@/lib/game-engine/quiz";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import {
  loadPublishedFormations,
  loadPublishedPlayerCards,
  loadPublishedQuizPool,
} from "@/lib/server/catalog-db";

export async function GET(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    requireAdmin: true,
  });
  if (!guard.ok) return guard.response;

  const [
    { count: totalPlayers },
    { count: publishedPlayers },
    { count: totalQuestions },
    { count: publishedQuestions },
    { count: totalUsers },
    { data: analytics },
    { data: logs },
  ] = await Promise.all([
    guard.adminDb.from("players").select("*", { count: "exact", head: true }),
    guard.adminDb
      .from("players")
      .select("*", { count: "exact", head: true })
      .eq("status", "published"),
    guard.adminDb.from("quiz_questions").select("*", { count: "exact", head: true }),
    guard.adminDb
      .from("quiz_questions")
      .select("*", { count: "exact", head: true })
      .eq("status", "published"),
    guard.adminDb.from("profiles").select("*", { count: "exact", head: true }),
    guard.adminDb
      .from("analytics_daily")
      .select("*")
      .order("day", { ascending: false })
      .limit(14),
    guard.adminDb
      .from("admin_audit_logs")
      .select("id, admin_user_id, action, target_type, target_id, outcome, details_json, created_at")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  let draftPoolCheck: { ok: boolean; errors: string[] } = { ok: false, errors: ["Unchecked"] };
  let quizPoolCheck: { ok: boolean; counts: Record<string, number>; errors: string[] } = {
    ok: false,
    counts: {},
    errors: ["Unchecked"],
  };

  try {
    const [formations, cards, questions] = await Promise.all([
      loadPublishedFormations(guard.adminDb),
      loadPublishedPlayerCards(guard.adminDb),
      loadPublishedQuizPool(guard.adminDb, {}),
    ]);
    draftPoolCheck = validateDraftPoolCapacity(formations, cards);
    quizPoolCheck = validateQuizPoolCapacity(questions);
  } catch (err) {
    draftPoolCheck = {
      ok: false,
      errors: [err instanceof Error ? err.message : "Failed pool check"],
    };
  }

  return NextResponse.json({
    counts: {
      totalPlayers: totalPlayers ?? 0,
      publishedPlayers: publishedPlayers ?? 0,
      totalQuestions: totalQuestions ?? 0,
      publishedQuestions: publishedQuestions ?? 0,
      totalUsers: totalUsers ?? 0,
    },
    poolHealth: {
      draft: draftPoolCheck,
      quiz: quizPoolCheck,
    },
    analytics: analytics ?? [],
    auditLogs: logs ?? [],
  });
}
