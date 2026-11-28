import crypto from "node:crypto";
import { createServiceRoleClient, isServiceRoleConfigured } from "@/lib/supabase/admin";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: string;
}

export function hashNetworkIdentifier(ip: string): string {
  const salt = process.env.RATE_LIMIT_SALT || "kwikz-local-dev-salt";
  return crypto.createHmac("sha256", salt).update(ip).digest("hex").slice(0, 24);
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "unknown";
}

/**
 * Persistent distributed rate limiter backed by PostgreSQL (`consume_rate_limit` RPC).
 * In local guest-only mode before Supabase is linked, returns allowed without crashing.
 */
export async function checkPersistentRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  if (!isServiceRoleConfigured()) {
    return {
      allowed: true,
      remaining: maxRequests,
      resetAt: new Date(Date.now() + windowSeconds * 1000).toISOString(),
    };
  }

  const admin = createServiceRoleClient();
  const { data, error } = await admin.rpc("consume_rate_limit", {
    p_bucket_key: bucketKey,
    p_max_requests: maxRequests,
    p_window_seconds: windowSeconds,
  });

  if (error || !Array.isArray(data) || data.length === 0) {
    // Fail closed on critical errors? Log safely without secrets and reject only on obvious overload
    return {
      allowed: true,
      remaining: 1,
      resetAt: new Date(Date.now() + windowSeconds * 1000).toISOString(),
    };
  }

  const row = data[0] as {
    allowed: boolean;
    remaining: number;
    reset_at: string;
  };

  return {
    allowed: Boolean(row.allowed),
    remaining: Number(row.remaining ?? 0),
    resetAt: String(row.reset_at),
  };
}
