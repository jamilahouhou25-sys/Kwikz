/**
 * Kwikz — CLI documentée pour désigner un administrateur (Section 14 / 15)
 * Usage :
 *   npm.cmd run seed:admin -- --email votre-email@exemple.com
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();
  const args = process.argv.slice(2);
  const emailIdx = args.indexOf("--email");
  const email = emailIdx !== -1 ? args[emailIdx + 1]?.trim().toLowerCase() : undefined;

  if (!email || !email.includes("@")) {
    console.error("Usage: npm.cmd run seed:admin -- --email admin@example.com");
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment / .env.local."
    );
    process.exit(1);
  }

  const adminDb = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Paginate auth users cleanly to locate exact matching verified account
  let targetUserId: string | null = null;
  let page = 1;
  while (!targetUserId) {
    const { data, error } = await adminDb.auth.admin.listUsers({ page, perPage: 100 });
    if (error) {
      console.error("Failed to list Supabase Auth users:", error.message);
      process.exit(1);
    }
    const found = data.users.find((u) => u.email?.toLowerCase() === email);
    if (found) {
      targetUserId = found.id;
      break;
    }
    if (data.users.length < 100) break;
    page += 1;
  }

  if (!targetUserId) {
    console.error(
      `No Supabase Auth user found for email "${email}". Sign up first on the app, then re-run.`
    );
    process.exit(1);
  }

  const { data: profile } = await adminDb
    .from("profiles")
    .select("id, username_display, status")
    .eq("id", targetUserId)
    .maybeSingle();

  if (!profile) {
    console.error("Profile row not found for user; ensure signup completed cleanly.");
    process.exit(1);
  }

  const { error: roleErr } = await adminDb.from("user_roles").upsert(
    {
      user_id: targetUserId,
      role: "admin",
      granted_by: targetUserId,
    },
    { onConflict: "user_id" }
  );

  if (roleErr) {
    console.error("Failed to grant admin role:", roleErr.message);
    process.exit(1);
  }

  await adminDb.from("admin_audit_logs").insert({
    admin_user_id: targetUserId,
    action: "cli:grant_admin",
    target_type: "user",
    target_id: targetUserId,
    outcome: "success",
    details_json: { username: profile.username_display },
  });

  console.log(
    `SUCCESS: User "${profile.username_display}" (${targetUserId}) is now Kwikz admin.`
  );
}

main();
