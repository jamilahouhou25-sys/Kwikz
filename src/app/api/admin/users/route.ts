import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import { usernameSchema } from "@/lib/validation/schemas";

const adminUserActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("suspend"),
    userId: z.string().uuid(),
    reason: z.string().trim().min(4).max(200),
  }),
  z.object({
    action: z.literal("restore"),
    userId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("rename"),
    userId: z.string().uuid(),
    username: usernameSchema,
  }),
  z.object({
    action: z.literal("invalidate_result"),
    resultId: z.string().uuid(),
    reason: z.string().trim().min(4).max(200),
  }),
]);

export async function GET(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    requireAdmin: true,
  });
  if (!guard.ok) return guard.response;

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase();
  let query = guard.adminDb
    .from("profiles")
    .select("id, username_display, status, suspension_reason, created_at")
    .order("created_at", { ascending: false })
    .limit(30);

  if (q.length >= 2) {
    query = query.ilike("username_normalized", `%${q}%`);
  }

  const { data: users } = await query;
  const userIds = (users ?? []).map((u) => u.id);
  const [{ data: roles }, { data: recentResults }] =
    userIds.length > 0
      ? await Promise.all([
          guard.adminDb.from("user_roles").select("user_id, role").in("user_id", userIds),
          guard.adminDb
            .from("game_results")
            .select("id, user_id, mode, score_numeric, max_score, is_invalidated, completed_at")
            .in("user_id", userIds)
            .order("completed_at", { ascending: false })
            .limit(40),
        ])
      : [{ data: [] }, { data: [] }];

  const roleMap = new Map((roles ?? []).map((r) => [r.user_id, r.role]));
  return NextResponse.json({
    users: (users ?? []).map((u) => ({
      ...u,
      role: roleMap.get(u.id) ?? "player",
    })),
    recentResults: recentResults ?? [],
  });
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

  const parsed = adminUserActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid moderation action." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (d.action === "suspend") {
    if (d.userId === guard.userId) {
      return NextResponse.json({ error: "Cannot suspend yourself." }, { status: 400 });
    }
    await guard.adminDb
      .from("profiles")
      .update({ status: "suspended", suspension_reason: d.reason })
      .eq("id", d.userId);
    await guard.adminDb.from("admin_audit_logs").insert({
      admin_user_id: guard.userId,
      action: "admin:suspend_user",
      target_type: "user",
      target_id: d.userId,
      outcome: "success",
      details_json: { reason: d.reason },
    });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "restore") {
    await guard.adminDb
      .from("profiles")
      .update({ status: "active", suspension_reason: null })
      .eq("id", d.userId);
    await guard.adminDb.from("admin_audit_logs").insert({
      admin_user_id: guard.userId,
      action: "admin:restore_user",
      target_type: "user",
      target_id: d.userId,
      outcome: "success",
      details_json: {},
    });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "rename") {
    const { data: clash } = await guard.adminDb
      .from("profiles")
      .select("id")
      .eq("username_normalized", d.username.normalized)
      .neq("id", d.userId)
      .maybeSingle();

    if (clash) {
      return NextResponse.json({ error: "Username already taken." }, { status: 409 });
    }
    await guard.adminDb
      .from("profiles")
      .update({
        username_display: d.username.display,
        username_normalized: d.username.normalized,
      })
      .eq("id", d.userId);
    await guard.adminDb.from("admin_audit_logs").insert({
      admin_user_id: guard.userId,
      action: "admin:rename_user",
      target_type: "user",
      target_id: d.userId,
      outcome: "success",
      details_json: { newUsername: d.username.display },
    });
    return NextResponse.json({ ok: true });
  }

  // invalidate_result
  await guard.adminDb
    .from("game_results")
    .update({ is_invalidated: true, invalidation_reason: d.reason })
    .eq("id", d.resultId);
  await guard.adminDb.from("admin_audit_logs").insert({
    admin_user_id: guard.userId,
    action: "admin:invalidate_result",
    target_type: "game_result",
    target_id: d.resultId,
    outcome: "success",
    details_json: { reason: d.reason },
  });
  return NextResponse.json({ ok: true });
}
