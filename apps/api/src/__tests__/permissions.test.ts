import assert from "node:assert/strict";
import { test } from "node:test";
import type { NextFunction, Request, Response } from "express";
import { requireCsrf, requirePermission } from "../modules/auth/authorization.middleware.js";
import { hasPermission, ROLE_PERMISSIONS, ROLES, type Role } from "../modules/auth/auth.types.js";

function callMiddleware(
  middleware: (request: Request, response: Response, next: NextFunction) => void,
  request: Partial<Request>,
) {
  return new Promise<unknown>((resolve) => {
    middleware(request as Request, {} as Response, (error?: unknown) => resolve(error));
  });
}

test("every supported role has an explicit permission policy", () => {
  assert.deepEqual(Object.keys(ROLE_PERMISSIONS).sort(), [...ROLES].sort());
  for (const role of ROLES) assert.equal(hasPermission(role, "dashboard:read"), true);
  for (const role of ROLES.filter((item) => item !== "super_admin")) {
    assert.equal(hasPermission(role, "users:create"), false, `${role} cannot create user accounts`);
  }
  assert.equal(hasPermission("landowner", "users:read"), false);
  assert.equal(hasPermission("central_government_officer", "users:status:update"), true);
  assert.equal(hasPermission("super_admin", "audit:read"), true);
  assert.equal(hasPermission("central_government_officer", "audit:read"), false);
  assert.equal(hasPermission("landowner", "landowners:self:read"), true);
  assert.equal(hasPermission("field_officer", "landowners:self:read"), false);
  assert.equal(hasPermission("land_acquisition_officer", "ai:use"), true);
  assert.equal(hasPermission("landowner", "ai:use"), false);
});

test("permission middleware allows authorized roles and rejects unauthorized roles", async () => {
  const authRequest = (role: Role) =>
    ({ auth: { user: { role }, sessionId: "session", csrfToken: "csrf" } }) as Partial<Request>;

  assert.equal(
    await callMiddleware(requirePermission("users:create"), authRequest("super_admin")),
    undefined,
  );
  const forbidden = await callMiddleware(requirePermission("users:create"), authRequest("landowner"));
  assert.equal((forbidden as { statusCode: number }).statusCode, 403);
});

test("CSRF middleware requires the session-bound token for unsafe methods", async () => {
  const base = {
    auth: { user: { role: "super_admin" }, sessionId: "session", csrfToken: "session-bound-token" },
    method: "PATCH",
    get: (header: string) => (header === "x-csrf-token" ? "session-bound-token" : undefined),
  } as Partial<Request>;

  assert.equal(await callMiddleware(requireCsrf, base), undefined);
  const rejected = await callMiddleware(requireCsrf, {
    ...base,
    get: (() => "wrong-token") as unknown as Request["get"],
  });
  assert.equal((rejected as { statusCode: number }).statusCode, 403);
  assert.equal(
    await callMiddleware(requireCsrf, { ...base, method: "GET", get: () => undefined }),
    undefined,
  );
});
