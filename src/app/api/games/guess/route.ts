import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import {
  advanceGuessRoundServer,
  getGuessSessionView,
  startOrResumeGuessSession,
  submitGuessAttemptServer,
} from "@/lib/server/game-db";
import {
  advanceRoundSchema,
  guessSubmodeSchema,
  localeSchema,
  submitGuessAttemptSchema,
} from "@/lib/validation/schemas";

const postGuessBodySchema = z.object({
  submode: guessSubmodeSchema,
  resume: z.boolean().default(false),
  forceFresh: z.boolean().default(false),
  locale: localeSchema.default("fr"),
  idempotencyKey: z.string().min(8).max(128),
});

const patchGuessBodySchema = z.discriminatedUnion("action", [
  submitGuessAttemptSchema.extend({
    action: z.literal("submit"),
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
  const locale = localeSchema.safeParse(url.searchParams.get("locale") ?? "fr");
  if (!sessionId || !z.string().uuid().safeParse(sessionId).success) {
    return NextResponse.json({ error: "Invalid sessionId." }, { status: 400 });
  }

  const view = await getGuessSessionView({
    db: guard.adminDb,
    userId: guard.userId,
    sessionId,
    locale: locale.success ? locale.data : "fr",
  });
  if (!view) {
    return NextResponse.json({ error: "Session not found." }, { status: 404 });
  }
  return NextResponse.json(view, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    rateLimit: { prefix: "guess-create", maxRequests: 25, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = postGuessBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    );
  }

  try {
    const result = await startOrResumeGuessSession({
      db: guard.adminDb,
      userId: guard.userId,
      ...parsed.data,
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Unable to initialize official Guess session." },
      { status: 503 }
    );
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    rateLimit: { prefix: "guess-act", maxRequests: 60, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchGuessBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid action payload." },
      { status: 400 }
    );
  }

  const outcome =
    parsed.data.action === "submit"
      ? await submitGuessAttemptServer({
          db: guard.adminDb,
          userId: guard.userId,
          sessionId: parsed.data.sessionId,
          sessionVersion: parsed.data.sessionVersion,
          idempotencyKey: parsed.data.idempotencyKey,
          locale: parsed.data.locale,
          guessText: parsed.data.guessText,
          selectedPlayerId: parsed.data.selectedPlayerId,
        })
      : await advanceGuessRoundServer({
          db: guard.adminDb,
          userId: guard.userId,
          sessionId: parsed.data.sessionId,
          sessionVersion: parsed.data.sessionVersion,
          idempotencyKey: parsed.data.idempotencyKey,
          locale: parsed.data.locale,
        });

  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }
  return NextResponse.json(outcome.data, { headers: { "Cache-Control": "private, no-store" } });
}
