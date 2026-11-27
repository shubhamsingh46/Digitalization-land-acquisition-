import { SignJWT, jwtVerify } from "jose";

export type SessionJwtClaims = { userId: string; sessionId: string; expiresAt: Date };

export function createJwtTools(secret: string, issuer: string, audience: string) {
  const key = new TextEncoder().encode(secret);
  if (key.byteLength < 32) throw new Error("JWT signing secret must contain at least 32 bytes");

  return {
    async sign({ userId, sessionId, expiresAt }: SessionJwtClaims) {
      return new SignJWT({ sid: sessionId })
        .setProtectedHeader({ alg: "HS256", typ: "JWT" })
        .setSubject(userId)
        .setIssuer(issuer)
        .setAudience(audience)
        .setIssuedAt()
        .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
        .sign(key);
    },
    async verify(token: string): Promise<{ userId: string; sessionId: string }> {
      const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"], issuer, audience });
      if (typeof payload.sub !== "string" || typeof payload.sid !== "string")
        throw new Error("Invalid token claims");
      return { userId: payload.sub, sessionId: payload.sid };
    },
  };
}
