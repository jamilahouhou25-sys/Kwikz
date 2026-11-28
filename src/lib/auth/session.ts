import { cookies } from "next/headers";
import { isSupportedLocale, type Locale } from "@/i18n/types";
import type { AuthUserSummary } from "@/components/providers/KwikzContext";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { createServiceRoleClient, isServiceRoleConfigured } from "@/lib/supabase/admin";

export async function getInitialLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const val = cookieStore.get("kwikz_locale")?.value;
  return isSupportedLocale(val) ? val : "fr";
}

export async function getCurrentUserSummary(): Promise<AuthUserSummary | null> {
  if (!isSupabaseServerConfigured()) {
    return null;
  }

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return null;
    }

    const db = isServiceRoleConfigured() ? createServiceRoleClient() : supabase;

    const [{ data: profile }, { data: roleRow }] = await Promise.all([
      db
        .from("profiles")
        .select(
          "username_display, avatar_id, preferred_locale, reduced_motion_pref, public_draft_opt_in, status, suspension_reason"
        )
        .eq("id", user.id)
        .maybeSingle(),
      db.from("user_roles").select("role").eq("user_id", user.id).maybeSingle(),
    ]);

    const fallbackUsername =
      (user.user_metadata?.username as string | undefined) ||
      `player_${user.id.slice(0, 6)}`;

    return {
      id: user.id,
      username: profile?.username_display ?? fallbackUsername,
      avatarId: profile?.avatar_id ?? "shield-mint",
      role: roleRow?.role === "admin" ? "admin" : "player",
      preferredLocale: isSupportedLocale(profile?.preferred_locale)
        ? profile.preferred_locale
        : "fr",
      reducedMotionPref: Boolean(profile?.reduced_motion_pref ?? false),
      publicDraftOptIn: Boolean(profile?.public_draft_opt_in ?? false),
      emailVerified: Boolean(user.email_confirmed_at),
      status:
        profile?.status === "suspended"
          ? "suspended"
          : profile?.status === "deleted"
          ? "deleted"
          : "active",
      suspensionReason: profile?.suspension_reason ?? null,
    };
  } catch {
    return null;
  }
}
