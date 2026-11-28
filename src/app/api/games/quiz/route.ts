import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import {
  advanceQuizQuestionServer,
  answerQuizQuestionServer,
  createQuizSessionServer,
  getQuizSessionViewServer,
} from "@/lib/server/game-db";
import {
  advanceRoundSchema,
  createQuizSessionSchema,
  localeSchema,
  submitQuizAnswerSchema,
} from "@/lib/validation/schemas";

const postQuizBodySchema = createQuizSessionSchema.extend({
  locale: localeSchema.default("fr"),
});

const patchQuizBodySchema = z.discriminatedUnion("action", [
  submitQuizAnswerSchema.extend({
    action: z.literal("answer"),
    locale: localeSchema.default("fr"),
  }),
  advanceRoundSchema.extend({
    action: z.literal("next"),
    locale: localeSchema.default("fr"),
  }),
]);

export async function GET(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const sessionId = url.searchParams.get("sessionId");
  const localeParsed = localeSchema.safeParse(url.searchParams.get("locale") ?? "fr");
  if (sessionId && !z.string().uuid().safeParse(sessionId).success) {
    return NextResponse.json({ error: "Invalid sessionId." }, { status: 400 });
  }

  const data = await getQuizSessionViewServer({
    db: guard.adminDb,
    userId: guard.userId,
    sessionId,
    locale: localeParsed.success ? localeParsed.data : "fr",
  });

  return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    rateLimit: { prefix: "quiz-create", maxRequests: 25, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = postQuizBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid quiz configuration." },
      { status: 400 }
    );
  }

  try {
    const data = await createQuizSessionServer({
      db: guard.adminDb,
      userId: guard.userId,
      ...parsed.data,
    });
    return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Unable to create official Quiz session." },
      { status: 503 }
    );
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    rateLimit: { prefix: "quiz-act", maxRequests: 90, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchQuizBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid quiz action." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const outcome =
    d.action === "answer"
      ? await answerQuizQuestionServer({
          db: guard.adminDb,
          userId: guard.userId,
          sessionId: d.sessionId,
          sessionVersion: d.sessionVersion,
          roundIndex: d.roundIndex,
          optionId: d.optionId,
          locale: d.locale,
          idempotencyKey: d.idempotencyKey,
        })
      : await advanceQuizQuestionServer({
          db: guard.adminDb,
          userId: guard.userId,
          sessionId: d.sessionId,
          sessionVersion: d.sessionVersion,
          locale: d.locale,
          idempotencyKey: d.idempotencyKey,
        });

  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }
  return NextResponse.json(outcome.data, { headers: { "Cache-Control": "private, no-store" } });
}
