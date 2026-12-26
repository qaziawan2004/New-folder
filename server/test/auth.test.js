import assert from "node:assert/strict";
import { scrypt as scryptCallback } from "node:crypto";
import { test } from "node:test";
import { promisify } from "node:util";
import { createToken, generateOtp, hashOtp, hashPassword, requireRole, verifyOtp, verifyPassword } from "../auth.js";

process.env.JWT_SECRET = "test-only-secret-for-auth-tests";
const scrypt = promisify(scryptCallback);

test("password hashes verify without storing the original password", async () => {
  const password = "a-strong-test-password";
  const hash = await hashPassword(password);

  assert.notEqual(hash, password);
  assert.match(hash, /^bcrypt-sha256:\$2[aby]\$12\$/);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("incorrect-password", hash), false);
});

test("bcrypt password hashes preserve passwords longer than bcrypt's raw input limit", async () => {
  const password = `${"a".repeat(80)}-tail`;
  const hash = await hashPassword(password);

  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword(`${"a".repeat(80)}-other`, hash), false);
});

test("existing scrypt password hashes remain verifiable", async () => {
  const password = "an-existing-account-password";
  const salt = "a".repeat(32);
  const derivedKey = await scrypt(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  const hash = `scrypt$16384$8$1$${salt}$${Buffer.from(derivedKey).toString("hex")}`;

  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("incorrect-password", hash), false);
});

test("email verification codes are six digits and are verified without storing plaintext", () => {
  const challengeId = "challenge-1";
  const otp = generateOtp();
  const hash = hashOtp(challengeId, otp);

  assert.match(otp, /^\d{6}$/);
  assert.notEqual(hash, otp);
  assert.equal(verifyOtp(challengeId, otp, hash), true);
  assert.equal(verifyOtp(challengeId, "000000", hash), false);
  assert.equal(verifyOtp(challengeId, "invalid", hash), false);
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
