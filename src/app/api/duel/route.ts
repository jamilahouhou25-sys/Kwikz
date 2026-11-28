import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import {
  createDuelRoomServer,
  createRematchRoomServer,
  getAndReconcileDuelRoom,
  joinDuelRoomByCodeServer,
  startDuelRoomServer,
  submitDuelAnswerServer,
} from "@/lib/server/duel-service";
import {
  createDuelRoomSchema,
  duelAnswerSchema,
  joinDuelRoomSchema,
  localeSchema,
} from "@/lib/validation/schemas";

const postDuelBodySchema = z.discriminatedUnion("action", [
  createDuelRoomSchema.extend({ action: z.literal("create") }),
  joinDuelRoomSchema.extend({ action: z.literal("join") }),
]);

const patchDuelBodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("ready"),
    roomId: z.string().uuid(),
    isReady: z.boolean(),
    locale: localeSchema.default("fr"),
  }),
  z.object({
    action: z.literal("start"),
    roomId: z.string().uuid(),
    locale: localeSchema.default("fr"),
  }),
  duelAnswerSchema.extend({
    action: z.literal("answer"),
    locale: localeSchema.default("fr"),
  }),
  z.object({
    action: z.literal("rematch"),
    roomId: z.string().uuid(),
  }),
]);

export async function GET(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    rateLimit: { prefix: "duel-poll", maxRequests: 160, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const roomId = url.searchParams.get("roomId");
  const localeParsed = localeSchema.safeParse(url.searchParams.get("locale") ?? "fr");
  if (!roomId || !z.string().uuid().safeParse(roomId).success) {
    return NextResponse.json({ error: "Invalid roomId." }, { status: 400 });
  }

  const res = await getAndReconcileDuelRoom({
    db: guard.adminDb,
    roomId,
    viewerUserId: guard.userId,
    locale: localeParsed.success ? localeParsed.data : "fr",
    touchHeartbeat: true,
  });

  if (!res.ok) {
    return NextResponse.json({ error: res.error }, { status: res.status });
  }
  return NextResponse.json({ room: res.room }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    rateLimit: { prefix: "duel-create", maxRequests: 20, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = postDuelBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid duel request." },
      { status: 400 }
    );
  }

  if (parsed.data.action === "create") {
    try {
      const created = await createDuelRoomServer({
        db: guard.adminDb,
        userId: guard.userId,
        leagueFilter: parsed.data.leagueFilter,
        themeFilter: parsed.data.themeFilter,
        questionCount: parsed.data.questionCount,
      });
      return NextResponse.json(created);
    } catch {
      return NextResponse.json(
        { error: "Unable to create duel room." },
        { status: 503 }
      );
    }
  }

  const joined = await joinDuelRoomByCodeServer({
    db: guard.adminDb,
    userId: guard.userId,
    inviteCode: parsed.data.inviteCode,
  });
  if (!joined.ok) {
    return NextResponse.json({ error: joined.error }, { status: joined.status });
  }
  return NextResponse.json({ roomId: joined.roomId });
}

export async function PATCH(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    rateLimit: { prefix: "duel-act", maxRequests: 90, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchDuelBodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid duel action." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (d.action === "ready") {
    await guard.adminDb
      .from("duel_members")
      .update({
        is_ready: d.isReady,
        last_seen_at: new Date().toISOString(),
        connection_state: "connected",
        disconnected_at: null,
      })
      .eq("room_id", d.roomId)
      .eq("user_id", guard.userId);

    const view = await getAndReconcileDuelRoom({
      db: guard.adminDb,
      roomId: d.roomId,
      viewerUserId: guard.userId,
      locale: d.locale,
    });
    if (!view.ok) return NextResponse.json({ error: view.error }, { status: view.status });
    return NextResponse.json({ room: view.room });
  }

  if (d.action === "start") {
    const startRes = await startDuelRoomServer({
      db: guard.adminDb,
      roomId: d.roomId,
      userId: guard.userId,
    });
    if (!startRes.ok) {
      return NextResponse.json({ error: startRes.error }, { status: startRes.status });
    }
    const view = await getAndReconcileDuelRoom({
      db: guard.adminDb,
      roomId: d.roomId,
      viewerUserId: guard.userId,
      locale: d.locale,
    });
    if (!view.ok) return NextResponse.json({ error: view.error }, { status: view.status });
    return NextResponse.json({ room: view.room });
  }

  if (d.action === "answer") {
    const ansRes = await submitDuelAnswerServer({
      db: guard.adminDb,
      roomId: d.roomId,
      userId: guard.userId,
      roundIndex: d.roundIndex,
      optionId: d.optionId,
    });
    if (!ansRes.ok) {
      return NextResponse.json({ error: ansRes.error }, { status: ansRes.status });
    }
    const view = await getAndReconcileDuelRoom({
      db: guard.adminDb,
      roomId: d.roomId,
      viewerUserId: guard.userId,
      locale: d.locale,
    });
    if (!view.ok) return NextResponse.json({ error: view.error }, { status: view.status });
    return NextResponse.json({ room: view.room });
  }

  // rematch
  const rematchRes = await createRematchRoomServer({
    db: guard.adminDb,
    roomId: d.roomId,
    userId: guard.userId,
  });
  if (!rematchRes.ok) {
    return NextResponse.json({ error: rematchRes.error }, { status: rematchRes.status });
  }
  return NextResponse.json({ nextRoomId: rematchRes.nextRoomId });
}
