import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import { loadPublishedPlayerCards, loadPublishedQuizPool } from "@/lib/server/catalog-db";

export async function GET(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    requireAdmin: true,
  });
  if (!guard.ok) return guard.response;

  const type = new URL(request.url).searchParams.get("type") ?? "questions";

  if (type === "players") {
    const cards = await loadPublishedPlayerCards(guard.adminDb);
    await guard.adminDb.from("admin_audit_logs").insert({
      admin_user_id: guard.userId,
      action: "admin:export_players",
      target_type: "catalog",
      target_id: "players",
      outcome: "success",
      details_json: { count: cards.length },
    });
    return NextResponse.json({
      exportedAt: new Date().toISOString(),
      players: cards.map((c) => ({
        slug: c.slug,
        name: c.name,
        clubName: c.clubName,
        primaryPosition: c.primaryPosition,
        rating: c.rating,
        ratingSource: c.ratingSource,
        seasonLabel: c.seasonLabel,
        isLegend: c.isLegend,
      })),
    });
  }

  const questions = await loadPublishedQuizPool(guard.adminDb, {});
  await guard.adminDb.from("admin_audit_logs").insert({
    admin_user_id: guard.userId,
    action: "admin:export_questions",
    target_type: "catalog",
    target_id: "questions",
    outcome: "success",
    details_json: { count: questions.length },
  });
  return NextResponse.json({
    exportedAt: new Date().toISOString(),
    questions,
  });
}
