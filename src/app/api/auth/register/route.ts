import { NextResponse } from "next/server";
import { signUpSchema } from "@/lib/validation/schemas";
import {
  checkPersistentRateLimit,
  extractClientIp,
  hashNetworkIdentifier,
} from "@/lib/security/rate-limit";
import { createServiceRoleClient, isServiceRoleConfigured } from "@/lib/supabase/admin";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!isSupabaseServerConfigured() || !isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Authentication service unavailable." },
      { status: 503 }
    );
  }

  const ipHash = hashNetworkIdentifier(extractClientIp(request));
  const rl = await checkPersistentRateLimit(`signup:${ipHash}`, 5, 300);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sign-up attempts. Please wait a few minutes." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = signUpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid input." },
      { status: 400 }
    );
  }

  const { email, password, username, locale } = parsed.data;
  const adminDb = createServiceRoleClient();

  // Check unique normalized username BEFORE creating Supabase Auth user
  const { data: existingProfile } = await adminDb
    .from("profiles")
    .select("id")
    .eq("username_normalized", username.normalized)
    .maybeSingle();

  if (existingProfile) {
    return NextResponse.json(
      { error: "This username is already taken." },
      { status: 409 }
    );
  }

  const origin = request.headers.get("origin") || new URL(request.url).origin;
  const supabase = await createServerSupabaseClient();

  const { data: authData, error: signUpErr } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/profile`,
      data: {
        username: username.display,
        preferred_locale: locale,
      },
    },
  });

  if (signUpErr || !authData.user) {
    return NextResponse.json(
      { error: signUpErr?.message || "Unable to create account." },
      { status: 400 }
    );
  }

  // Provision profile & player role server-side (never trusting client role assignment)
  const { error: profErr } = await adminDb.from("profiles").insert({
    id: authData.user.id,
    username_display: username.display,
    username_normalized: username.normalized,
    avatar_id: "shield-mint",
    preferred_locale: locale,
    reduced_motion_pref: false,
    public_draft_opt_in: false,
    status: "active",
  });

  if (profErr) {
    await adminDb.auth.admin.deleteUser(authData.user.id).catch(() => {});
    return NextResponse.json(
      { error: "Unable to reserve this username. Please choose another." },
      { status: 409 }
    );
  }

  await adminDb.from("user_roles").upsert(
    { user_id: authData.user.id, role: "player" },
    { onConflict: "user_id" }
  );
  await adminDb.rpc("increment_analytics_daily", { p_metric: "new_accounts" });

  return NextResponse.json({
    ok: true,
    requiresEmailVerification: !authData.session,
  });
}
