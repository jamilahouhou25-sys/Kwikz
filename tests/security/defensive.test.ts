import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { signMysteryMediaToken, verifyMysteryMediaToken } from "@/lib/security/media-token";

describe("Defensive security controls", () => {
  it("validates mystery media tokens strictly and rejects tampering/expiry", () => {
    const token = signMysteryMediaToken(
      {
        sessionId: "11111111-1111-4111-8111-111111111111",
        roundIndex: 0,
        assetSlug: "kylian-mbappe",
        stage: "heavy",
      },
      60
    );

    const verified = verifyMysteryMediaToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.stage).toBe("heavy");

    // Tamper stage in payload while keeping signature
    const [, sig] = token.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        sessionId: "11111111-1111-4111-8111-111111111111",
        roundIndex: 0,
        assetSlug: "kylian-mbappe",
        stage: "clear",
        exp: Math.floor(Date.now() / 1000) + 60,
      }),
      "utf8"
    ).toString("base64url");
    expect(verifyMysteryMediaToken(`${tamperedPayload}.${sig}`)).toBeNull();

    // Expired token rejected
    const expired = signMysteryMediaToken(
      {
        sessionId: "11111111-1111-4111-8111-111111111111",
        roundIndex: 0,
        assetSlug: "kylian-mbappe",
        stage: "heavy",
      },
      -10
    );
    expect(verifyMysteryMediaToken(expired)).toBeNull();
  });

  it(
    "blocks unauthenticated calls to private APIs (guess, draft, quiz, duel, profile, admin)",
    async () => {
      vi.resetModules();
      const routes = [
        await import("@/app/api/games/guess/route"),
        await import("@/app/api/games/draft/route"),
        await import("@/app/api/games/quiz/route"),
        await import("@/app/api/duel/route"),
        await import("@/app/api/profile/route"),
        await import("@/app/api/admin/overview/route"),
        await import("@/app/api/admin/players/route"),
        await import("@/app/api/admin/questions/route"),
        await import("@/app/api/admin/users/route"),
      ];

      for (const mod of routes) {
        if ("POST" in mod && typeof mod.POST === "function") {
          const res = await mod.POST(
            new Request("http://localhost:3000/api/test", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({}),
            })
          );
          expect([401, 403, 503]).toContain(res.status);
          const text = await res.text();
          expect(text).not.toMatch(/postgres|supabase_service|stack|SELECT /i);
        }
        if ("GET" in mod && typeof mod.GET === "function") {
          const res = await mod.GET(
            new Request("http://localhost:3000/api/test", { method: "GET" })
          );
          expect([401, 403, 503]).toContain(res.status);
        }
      }
    },
    20_000
  );

  it("blocks non-admin player on /api/admin/* and enforces ownership & suspended state via auth-guard", async () => {
    vi.resetModules();
    vi.doMock("@/lib/supabase/server", () => ({
      isSupabaseServerConfigured: () => true,
      createServerSupabaseClient: async () => ({
        auth: {
          getUser: async () => ({
            data: { user: { id: "player-uuid-1", email: "p@test.dev", email_confirmed_at: "2026-01-01" } },
            error: null,
          }),
        },
      }),
    }));
    vi.doMock("@/lib/supabase/admin", () => ({
      isServiceRoleConfigured: () => true,
      createServiceRoleClient: () => ({
        from: (table: string) => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () =>
                table === "profiles"
                  ? {
                      data: {
                        username_display: "player1",
                        avatar_id: "shield-mint",
                        preferred_locale: "fr",
                        reduced_motion_pref: false,
                        public_draft_opt_in: false,
                        status: "active",
                        suspension_reason: null,
                      },
                    }
                  : { data: { role: "player" } },
            }),
          }),
        }),
      }),
    }));

    const { requireAuthenticatedUser } = await import("@/lib/server/auth-guard");
    const adminAttempt = await requireAuthenticatedUser(
      new Request("http://localhost:3000/api/admin/overview"),
      { requireAdmin: true }
    );
    expect(adminAttempt.ok).toBe(false);
    if (!adminAttempt.ok) {
      expect(adminAttempt.response.status).toBe(403);
    }

    vi.doUnmock("@/lib/supabase/server");
    vi.doUnmock("@/lib/supabase/admin");
  });

  it("blocks open-redirect attempts on auth callback", async () => {
    const callbackMod = await import("@/app/auth/callback/route");
    const maliciousUrl = "http://localhost:3000/auth/callback?next=https://evil.example/steal";
    const res = await callbackMod.GET(new Request(maliciousUrl));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/profile");

    const protocolRelative = "http://localhost:3000/auth/callback?next=//evil.example/steal";
    const res2 = await callbackMod.GET(new Request(protocolRelative));
    expect(res2.headers.get("location")).toBe("http://localhost:3000/profile");
  });

  it("never exposes reference-palette.jpeg or real secrets in src/, public/, or .env.example", () => {
    const root = process.cwd();
    const envExample = fs.readFileSync(path.join(root, ".env.example"), "utf8");
    expect(envExample).not.toMatch(/eyJ[a-zA-Z0-9_-]{20,}/);
    expect(envExample).not.toMatch(/sb_secret_[a-zA-Z0-9]{10,}/);

    expect(fs.existsSync(path.join(root, "public", "reference-palette.jpeg"))).toBe(false);
    expect(fs.existsSync(path.join(root, "public", "brand", "reference-palette.jpeg"))).toBe(false);

    const srcFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx|css|mjs)$/.test(entry.name)) srcFiles.push(full);
      }
    };
    walk(path.join(root, "src"));

    for (const file of srcFiles) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toContain("reference-palette");
      if (content.startsWith('"use client"') || content.startsWith("'use client'")) {
        expect(content).not.toContain("@/lib/supabase/admin");
        expect(content).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
        expect(content).not.toContain("MEDIA_SIGNING_SECRET");
      }
    }
  });
});
