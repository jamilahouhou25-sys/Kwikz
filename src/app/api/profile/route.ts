import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { profileUpdateSchema } from "@/lib/validation/schemas";

const USERNAME_CHANGE_COOLDOWN_HOURS = 24;

export async function GET(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: false,
    requireActive: false,
    rateLimit: { prefix: "profile-export", maxRequests: 15, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  const [{ data: profile }, { data: sessions }, { data: results }, { data: records }] =
    await Promise.all([
      guard.adminDb.from("profiles").select("*").eq("id", guard.userId).maybeSingle(),
      guard.adminDb
        .from("game_sessions")
        .select("id, mode, submode, status, config_json, score, started_at, completed_at")
        .eq("user_id", guard.userId)
        .order("started_at", { ascending: false })
        .limit(100),
      guard.adminDb
        .from("game_results")
        .select("*")
        .eq("user_id", guard.userId)
        .order("completed_at", { ascending: false })
        .limit(100),
      guard.adminDb.from("personal_records").select("*").eq("user_id", guard.userId),
    ]);

  return NextResponse.json(
    {
      exportedAt: new Date().toISOString(),
      account: {
        id: guard.userId,
        email: guard.email,
        emailVerified: guard.emailVerified,
        role: guard.role,
      },
      profile,
      personalRecords: records ?? [],
      gameResults: results ?? [],
      recentSessions: sessions ?? [],
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function PATCH(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: false,
    requireActive: true,
    rateLimit: { prefix: "profile-update", maxRequests: 20, windowSeconds: 60 },
  });
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile values." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};
  const data = parsed.data;

  if (data.avatarId !== undefined) updates.avatar_id = data.avatarId;
  if (data.preferredLocale !== undefined) updates.preferred_locale = data.preferredLocale;
  if (data.reducedMotionPref !== undefined) {
    updates.reduced_motion_pref = data.reducedMotionPref;
  }
  if (data.publicDraftOptIn !== undefined) {
    updates.public_draft_opt_in = data.publicDraftOptIn;
  }

  if (data.username) {
    const { data: currentProf } = await guard.adminDb
      .from("profiles")
      .select("username_normalized, username_changed_at")
      .eq("id", guard.userId)
      .single();

    if (currentProf && data.username.normalized !== currentProf.username_normalized) {
      if (currentProf.username_changed_at) {
        const elapsedHours =
          (Date.now() - new Date(currentProf.username_changed_at).getTime()) /
          (1000 * 60 * 60);
        if (elapsedHours < USERNAME_CHANGE_COOLDOWN_HOURS) {
          return NextResponse.json(
            {
              error: `You can change your username once every ${USERNAME_CHANGE_COOLDOWN_HOURS} hours.`,
            },
            { status: 429 }
          );
        }
      }

      const { data: taken } = await guard.adminDb
        .from("profiles")
        .select("id")
        .eq("username_normalized", data.username.normalized)
        .neq("id", guard.userId)
        .maybeSingle();

      if (taken) {
        return NextResponse.json(
          { error: "This username is already taken." },
          { status: 409 }
        );
      }

      updates.username_display = data.username.display;
      updates.username_normalized = data.username.normalized;
      updates.username_changed_at = new Date().toISOString();
    }
  }

  if (Object.keys(updates).length > 0) {
    const { error: uErr } = await guard.adminDb
      .from("profiles")
      .update(updates)
      .eq("id", guard.userId);
    if (uErr) {
      return NextResponse.json({ error: "Unable to save preferences." }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: false,
    requireActive: false,
    rateLimit: { prefix: "profile-delete", maxRequests: 3, windowSeconds: 300 },
  });
  if (!guard.ok) return guard.response;

  const anonymizedSuffix = guard.userId.replace(/-/g, "").slice(0, 10);
  await guard.adminDb
    .from("profiles")
    .update({
      status: "deleted",
      username_display: `del_${anonymizedSuffix}`,
      username_normalized: `del_${anonymizedSuffix}`,
      public_draft_opt_in: false,
    })
    .eq("id", guard.userId);

  await guard.adminDb.from("game_results").delete().eq("user_id", guard.userId);
  await guard.adminDb.from("game_sessions").delete().eq("user_id", guard.userId);
  await guard.adminDb.from("personal_records").delete().eq("user_id", guard.userId);

  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut().catch(() => {});

  // Delete Supabase Auth record cleanly
  await guard.adminDb.auth.admin.deleteUser(guard.userId).catch(() => {});

  return NextResponse.json({ ok: true });
}
