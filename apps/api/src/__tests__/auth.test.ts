import assert from "node:assert/strict";
import { test } from "node:test";
import { User } from "../models/user.model.js";
import { createUserSchema, registerSchema } from "../modules/auth/auth.schemas.js";
import { createJwtTools } from "../modules/auth/jwt.service.js";
import { hashPassword, verifyPassword } from "../modules/auth/password.service.js";

test("password hashes use Argon2id and verify without storing plaintext", async () => {
  const password = "Correct-Horse-Battery-42!";
  const passwordHash = await hashPassword(password);

  assert.notEqual(passwordHash, password);
  assert.match(passwordHash, /^\$argon2id\$/);
  assert.equal(await verifyPassword(passwordHash, password), true);
  assert.equal(await verifyPassword(passwordHash, "wrong-password"), false);
});

test("user JSON never includes passwordHash", () => {
  const user = new User({
    displayName: "Demo Landowner",
    email: "demo@example.test",
    passwordHash: "argon2-secret-hash",
    role: "landowner",
    status: "pending",
  });

  const serialized = user.toJSON() as Record<string, unknown>;
  assert.equal("passwordHash" in serialized, false);
  assert.equal(serialized.email, "demo@example.test");
});

test("public registration cannot select an elevated role", () => {
  const base = {
    displayName: "Demo Applicant",
    email: "Applicant@example.test",
    password: "Long-Unique-Passphrase-12",
  };

  const valid = registerSchema.parse(base);
  assert.equal(valid.email, "applicant@example.test");
  assert.equal(registerSchema.safeParse({ ...base, role: "super_admin" }).success, false);
  assert.equal(registerSchema.safeParse({ ...base, password: "short" }).success, false);
});

test("administrator provisioning schema cannot create a Super Admin", () => {
  const result = createUserSchema.safeParse({
    displayName: "Demo Officer",
    email: "officer@example.test",
    password: "Long-Unique-Passphrase-12",
    role: "super_admin",
  });
  assert.equal(result.success, false);
});

test("JWT verifier checks signature, issuer, audience, and expiry", async () => {
  const now = Date.now();
  const validJwt = createJwtTools("t".repeat(32), "test-issuer", "test-audience");
  const wrongKeyJwt = createJwtTools("x".repeat(32), "test-issuer", "test-audience");
  const token = await validJwt.sign({
    userId: "user-1",
    sessionId: "session-1",
    expiresAt: new Date(now + 60_000),
  });

  assert.deepEqual(await validJwt.verify(token), { userId: "user-1", sessionId: "session-1" });
  await assert.rejects(wrongKeyJwt.verify(token));
  const expired = await validJwt.sign({
    userId: "user-1",
    sessionId: "session-1",
    expiresAt: new Date(now - 60_000),
  });
  await assert.rejects(validJwt.verify(expired));
  assert.throws(() => createJwtTools("short", "test-issuer", "test-audience"));
});
