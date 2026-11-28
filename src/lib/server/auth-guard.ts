import { NextResponse } from "next/server";
import { checkPersistentRateLimit, extractClientIp, hashNetworkIdentifier } from "@/lib/security/rate-limit";
import { createServiceRoleClient, isServiceRoleConfigured } from "@/lib/supabase/admin";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

export interface AuthenticatedContext {
  ok: true;
  userId: string;
  email: string;
  emailVerified: boolean;
  role: "player" | "admin";
  username: string;
  avatarId: string;
  preferredLocale: "fr" | "en" | "ar";
  reducedMotionPref: boolean;
  publicDraftOptIn: boolean;
  status: "active" | "suspended" | "deleted";
  adminDb: ReturnType<typeof createServiceRoleClient>;
}

export type GuardResult =
  | AuthenticatedContext
  | { ok: false; response: NextResponse };

export async function requireAuthenticatedUser(
  request: Request,
  options?: {
    requireVerified?: boolean;
    requireActive?: boolean;
    requireAdmin?: boolean;
    rateLimit?: {
      prefix: string;
      maxRequests: number;
      windowSeconds: number;
    };
  }
): Promise<GuardResult> {
  if (!isSupabaseServerConfigured() || !isServiceRoleConfigured()) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Cloud authentication service is not configured on this server." },
        { status: 503 }
      ),
    };
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }

  const requireVerified = options?.requireVerified ?? true;
  const requireActive = options?.requireActive ?? true;
  const requireAdmin = options?.requireAdmin ?? false;

  const emailVerified = Boolean(user.email_confirmed_at);
  if (requireVerified && !emailVerified) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Please verify your email address before using official features." },
        { status: 403 }
      ),
    };
  }

  const adminDb = createServiceRoleClient();
  const [{ data: profile }, { data: roleRow }] = await Promise.all([
    adminDb
      .from("profiles")
      .select(
        "username_display, avatar_id, preferred_locale, reduced_motion_pref, public_draft_opt_in, status, suspension_reason"
      )
      .eq("id", user.id)
      .maybeSingle(),
    adminDb.from("user_roles").select("role").eq("user_id", user.id).maybeSingle(),
  ]);

  if (!profile) {
    return {
      ok: false,
      response: NextResponse.json({ error: "User profile not found." }, { status: 403 }),
    };
  }

  const status =
    profile.status === "suspended"
      ? "suspended"
      : profile.status === "deleted"
      ? "deleted"
      : "active";

  if (requireActive && status !== "active") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            status === "suspended"
              ? `Account suspended${profile.suspension_reason ? `: ${profile.suspension_reason}` : "."}`
              : "Account is no longer active.",
        },
        { status: 403 }
      ),
    };
  }

  const role = roleRow?.role === "admin" ? "admin" : "player";
  if (requireAdmin && role !== "admin") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Administrator access required." }, { status: 403 }),
    };
  }

  if (options?.rateLimit) {
    const ipHash = hashNetworkIdentifier(extractClientIp(request));
    const bucketKey = `${options.rateLimit.prefix}:${user.id}:${ipHash}`;
    const rl = await checkPersistentRateLimit(
      bucketKey,
      options.rateLimit.maxRequests,
      options.rateLimit.windowSeconds
    );
    if (!rl.allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Too many requests. Please wait a few seconds." },
          {
            status: 429,
            headers: {
              "Retry-After": String(
                Math.max(1, Math.ceil((new Date(rl.resetAt).getTime() - Date.now()) / 1000))
              ),
            },
          }
        ),
      };
    }
  }

  const preferredLocale =
    profile.preferred_locale === "en" || profile.preferred_locale === "ar"
      ? profile.preferred_locale
      : "fr";

  return {
    ok: true,
    userId: user.id,
    email: user.email ?? "",
    emailVerified,
    role,
    username: profile.username_display,
    avatarId: profile.avatar_id,
    preferredLocale,
    reducedMotionPref: Boolean(profile.reduced_motion_pref),
    publicDraftOptIn: Boolean(profile.public_draft_opt_in),
    status,
    adminDb,
  };
}
