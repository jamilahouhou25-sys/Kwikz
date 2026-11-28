import { NextResponse } from "next/server";
import { z } from "zod";
import { validateQuizPoolCapacity } from "@/lib/game-engine/quiz";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import { loadPublishedQuizPool } from "@/lib/server/catalog-db";
import { leagueIdSchema } from "@/lib/validation/schemas";

const createQuestionSchema = z.object({
  slug: z.string().trim().min(3).max(80).optional(),
  leagueId: leagueIdSchema,
  theme: z.enum(["recent", "history"]),
  difficulty: z.number().int().min(1).max(5),
  sourceRef: z.string().trim().min(3).max(200),
  status: z.enum(["draft", "published"]).default("draft"),
  prompt: z.object({ fr: z.string().min(5), en: z.string().min(5), ar: z.string().min(5) }),
  explanation: z.object({ fr: z.string().min(5), en: z.string().min(5), ar: z.string().min(5) }),
  options: z
    .array(
      z.object({
        text: z.object({ fr: z.string().min(1), en: z.string().min(1), ar: z.string().min(1) }),
        isCorrect: z.boolean(),
      })
    )
    .length(4)
    .refine((opts) => opts.filter((o) => o.isCorrect).length === 1, {
      message: "Exactly 1 correct option required.",
    }),
});

const patchQuestionSchema = z.object({
  questionId: z.string().uuid(),
  status: z.enum(["draft", "published", "archived"]),
});

export async function GET(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    requireAdmin: true,
  });
  if (!guard.ok) return guard.response;

  const { data: questions } = await guard.adminDb
    .from("quiz_questions")
    .select(
      "id, slug, league_id, theme, difficulty, source_ref, status, quiz_question_translations(locale, prompt_text)"
    )
    .order("created_at", { ascending: false })
    .limit(250);

  return NextResponse.json({ items: questions ?? [] });
}

export async function POST(request: Request) {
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

  const parsed = createQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid question payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const { data: created, error } = await guard.adminDb
    .from("quiz_questions")
    .insert({
      slug: d.slug || null,
      league_id: d.leagueId,
      theme: d.theme,
      difficulty: d.difficulty,
      source_ref: d.sourceRef,
      status: d.status,
    })
    .select("id")
    .single();

  if (error || !created) {
    return NextResponse.json({ error: "Unable to create quiz question." }, { status: 400 });
  }

  await guard.adminDb.from("quiz_question_translations").insert(
    (["fr", "en", "ar"] as const).map((loc) => ({
      question_id: created.id,
      locale: loc,
      prompt_text: d.prompt[loc],
      explanation_text: d.explanation[loc],
    }))
  );

  for (let i = 0; i < 4; i++) {
    const opt = d.options[i]!;
    const { data: optRow } = await guard.adminDb
      .from("quiz_options")
      .insert({
        question_id: created.id,
        option_order: i + 1,
        is_correct: opt.isCorrect,
      })
      .select("id")
      .single();

    if (optRow) {
      await guard.adminDb.from("quiz_option_translations").insert(
        (["fr", "en", "ar"] as const).map((loc) => ({
          option_id: optRow.id,
          locale: loc,
          option_text: opt.text[loc],
        }))
      );
    }
  }

  await guard.adminDb.from("admin_audit_logs").insert({
    admin_user_id: guard.userId,
    action: "admin:create_question",
    target_type: "quiz_question",
    target_id: created.id,
    outcome: "success",
    details_json: { leagueId: d.leagueId, theme: d.theme, status: d.status },
  });

  return NextResponse.json({ ok: true, id: created.id });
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

  const parsed = patchQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const { questionId, status } = parsed.data;
  if (status !== "published") {
    const pool = await loadPublishedQuizPool(guard.adminDb, {});
    const remaining = pool.filter((q) => q.id !== questionId);
    const check = validateQuizPoolCapacity(remaining);
    if (!check.ok) {
      await guard.adminDb.from("admin_audit_logs").insert({
        admin_user_id: guard.userId,
        action: "admin:question_archive_blocked",
        target_type: "quiz_question",
        target_id: questionId,
        outcome: "rejected",
        details_json: { error: check.errors[0] },
      });
      return NextResponse.json(
        { error: `Cannot unpublish: ${check.errors[0]}` },
        { status: 409 }
      );
    }
  }

  await guard.adminDb.from("quiz_questions").update({ status }).eq("id", questionId);
  await guard.adminDb.from("admin_audit_logs").insert({
    admin_user_id: guard.userId,
    action: "admin:update_question_status",
    target_type: "quiz_question",
    target_id: questionId,
    outcome: "success",
    details_json: { status },
  });

  return NextResponse.json({ ok: true });
}
