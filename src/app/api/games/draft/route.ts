import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import { handleDraftMutationServer, startOrResumeDraftSession } from "@/lib/server/game-db";
import {
  lockDraftSlotSchema,
  selectCaptainSchema,
  selectFormationSchema,
} from "@/lib/validation/schemas";

const postDraftBodySchema = z.object({
  resume: z.boolean().default(false),
  forceFresh: z.boolean().default(false),
  idempotencyKey: z.string().min(8).max(128),
});

const patchDraftBodySchema = z.discriminatedUnion("action", [
  selectFormationSchema.extend({ action: z.literal("select_formation") }),
  z.object({
    action: z.literal("open_slot"),
    sessionId: z.string().uuid(),
    sessionVersion: z.number().int().positive(),
    slotIndex: z.number().int().min(1).max(11),
    idempotencyKey: z.string().min(8).max(128),
  }),
  lockDraftSlotSchema.extend({ action: z.literal("lock_slot") }),
  selectCaptainSchema.extend({ action: z.literal("set_captain") }),
]);

export async function POST(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    rateLimit: { prefix: "draft-create", maxRequests: 25, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = postDraftBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    );
  }

  try {
    const payload = await startOrResumeDraftSession({
      db: guard.adminDb,
      userId: guard.userId,
      ...parsed.data,
    });
    return NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Unable to initialize official Draft session." },
      { status: 503 }
    );
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    rateLimit: { prefix: "draft-act", maxRequests: 80, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchDraftBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid draft action." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const outcome = await handleDraftMutationServer({
    db: guard.adminDb,
    userId: guard.userId,
    sessionId: d.sessionId,
    sessionVersion: d.sessionVersion,
    idempotencyKey: d.idempotencyKey,
    action: d.action,
    formationId: "formationId" in d ? d.formationId : undefined,
    slotIndex: "slotIndex" in d ? d.slotIndex : undefined,
    cardId: "cardId" in d ? d.cardId : undefined,
  });

  if (!outcome.ok) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }
  return NextResponse.json(outcome.data, { headers: { "Cache-Control": "private, no-store" } });
}
