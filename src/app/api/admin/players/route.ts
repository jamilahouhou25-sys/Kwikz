import { NextResponse } from "next/server";
import { z } from "zod";
import { validateDraftPoolCapacity } from "@/lib/game-engine/draft";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import { loadPublishedFormations, loadPublishedPlayerCards } from "@/lib/server/catalog-db";

const patchPlayerStatusSchema = z.object({
  playerId: z.string().uuid(),
  cardId: z.string().uuid().optional(),
  status: z.enum(["draft", "published", "archived"]).optional(),
  rating: z.number().int().min(1).max(99).optional(),
  ratingNotes: z.string().min(3).max(400).optional(),
});

export async function GET(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    requireAdmin: true,
  });
  if (!guard.ok) return guard.response;

  const { data: rows, error } = await guard.adminDb
    .from("player_cards")
    .select(
      "id, season_label, rating, rating_source, rating_method, rating_notes, compatible_positions, is_mystery_eligible, is_draft_eligible, status, players(id, slug, canonical_name_fr, canonical_name_en, is_legend, guess_difficulty, primary_position, status), clubs(name_fr)"
    )
    .order("rating", { ascending: false })
    .limit(250);

  if (error) {
    return NextResponse.json({ error: "Unable to load players." }, { status: 500 });
  }

  return NextResponse.json({ items: rows ?? [] });
}

export async function PATCH(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    requireAdmin: true,
  });
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const parsed = patchPlayerStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload." },
      { status: 400 }
    );
  }

  const { playerId, cardId, status, rating, ratingNotes } = parsed.data;

  // Pool protection guard: refuse archiving a published player if doing so breaks Draft capacity
  if (status && status !== "published") {
    const [formations, allPublishedCards] = await Promise.all([
      loadPublishedFormations(guard.adminDb),
      loadPublishedPlayerCards(guard.adminDb),
    ]);
    const remaining = allPublishedCards.filter((c) => c.playerId !== playerId);
    const check = validateDraftPoolCapacity(formations, remaining);
    if (!check.ok) {
      await guard.adminDb.from("admin_audit_logs").insert({
        admin_user_id: guard.userId,
        action: "admin:player_archive_blocked",
        target_type: "player",
        target_id: playerId,
        outcome: "rejected",
        details_json: { reasons: check.errors.slice(0, 3) },
      });
      return NextResponse.json(
        { error: `Cannot unpublish/archive: ${check.errors[0]}` },
        { status: 409 }
      );
    }
  }

  if (status) {
    await guard.adminDb.from("players").update({ status }).eq("id", playerId);
    await guard.adminDb.from("player_cards").update({ status }).eq("player_id", playerId);
  }

  if (cardId && (rating !== undefined || ratingNotes !== undefined)) {
    const cardUpdates: Record<string, unknown> = {};
    if (rating !== undefined) cardUpdates.rating = rating;
    if (ratingNotes !== undefined) cardUpdates.rating_notes = ratingNotes;
    await guard.adminDb.from("player_cards").update(cardUpdates).eq("id", cardId);
  }

  await guard.adminDb.from("admin_audit_logs").insert({
    admin_user_id: guard.userId,
    action: "admin:update_player",
    target_type: "player",
    target_id: playerId,
    outcome: "success",
    details_json: { status, rating },
  });

  return NextResponse.json({ ok: true });
}
