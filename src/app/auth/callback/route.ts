import { NextResponse } from "next/server";
import { createServiceRoleClient, isServiceRoleConfigured } from "@/lib/supabase/admin";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("://")) {
    return "/profile";
  }
  return raw;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"));

  if (code && isSupabaseServerConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.user && isServiceRoleConfigured()) {
      const adminDb = createServiceRoleClient();
      const { data: profile } = await adminDb
        .from("profiles")
        .select("id")
        .eq("id", data.user.id)
        .maybeSingle();

      if (!profile) {
        const metaUsername =
          typeof data.user.user_metadata?.username === "string"
            ? data.user.user_metadata.username
            : `player_${data.user.id.slice(0, 6)}`;
        const norm = metaUsername.toLowerCase().replace(/[^a-z0-9_-]/g, "_").slice(0, 24);
        await adminDb.from("profiles").insert({
          id: data.user.id,
          username_display: metaUsername.slice(0, 24),
          username_normalized: norm.length >= 3 ? norm : `p_${data.user.id.slice(0, 8)}`,
          status: "active",
        });
        await adminDb.from("user_roles").upsert(
          { user_id: data.user.id, role: "player" },
          { onConflict: "user_id" }
        );
      }
    }
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
