import crypto from "node:crypto";

export type MysteryPhotoStage = "heavy" | "medium" | "light" | "clear";

interface MediaTokenPayload {
  sessionId: string;
  roundIndex: number;
  assetSlug: string;
  stage: MysteryPhotoStage;
  exp: number;
}

function getSigningSecret(): string {
  return (
    process.env.MEDIA_SIGNING_SECRET ||
    "kwikz-local-dev-media-signing-secret-do-not-use-in-prod"
  );
}

/**
 * Signs an opaque, stage-locked token so the client can only fetch the exact
 * blur level currently authorized by the server for that official round.
 */
export function signMysteryMediaToken(payload: Omit<MediaTokenPayload, "exp">, ttlSeconds = 900): string {
  const fullPayload: MediaTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyMysteryMediaToken(token: string): MediaTokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as MediaTokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!["heavy", "medium", "light", "clear"].includes(parsed.stage)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
