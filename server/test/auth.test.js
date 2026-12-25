import assert from "node:assert/strict";
import { test } from "node:test";
import { createToken, hashPassword, requireRole, verifyPassword } from "../auth.js";

process.env.JWT_SECRET = "test-only-secret-for-auth-tests";

test("password hashes verify without storing the original password", async () => {
  const password = "a-strong-test-password";
  const hash = await hashPassword(password);

  assert.notEqual(hash, password);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("incorrect-password", hash), false);
});

test("role middleware rejects users from admin endpoints", () => {
  const token = createToken("user-1", "user");
  const response = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;

  requireRole("admin")(
    { get: () => `Bearer ${token}` },
    response,
    () => { nextCalled = true; },
  );

  assert.equal(response.statusCode, 403);
  assert.equal(nextCalled, false);
});

test("role middleware attaches authenticated identity for the matching role", () => {
  const token = createToken("admin", "admin");
  const request = { get: () => `Bearer ${token}` };
  const response = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextCalled = false;

  requireRole("admin")(request, response, () => { nextCalled = true; });

  assert.equal(nextCalled, true);
  assert.deepEqual(request.auth, { id: "admin", role: "admin" });
});
