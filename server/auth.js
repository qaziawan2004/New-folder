import bcrypt from "bcrypt";
import { createHash, createHmac, randomInt, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import jwt from "jsonwebtoken";

const scrypt = promisify(scryptCallback);
const BCRYPT_ROUNDS = 12;
const BCRYPT_PASSWORD_PREFIX = "bcrypt-sha256:";

function bcryptInput(password) {
  return createHash("sha256").update("WaterCrisesAlert\0").update(password).digest("hex");
}

export async function hashPassword(password) {
  const hash = await bcrypt.hash(bcryptInput(password), BCRYPT_ROUNDS);
  return `${BCRYPT_PASSWORD_PREFIX}${hash}`;
}

export async function verifyPassword(password, encoded) {
  if (typeof password !== "string" || typeof encoded !== "string") return false;
  if (encoded.startsWith(BCRYPT_PASSWORD_PREFIX)) {
    return bcrypt.compare(bcryptInput(password), encoded.slice(BCRYPT_PASSWORD_PREFIX.length));
  }
  if (encoded.startsWith("$2")) return bcrypt.compare(password, encoded);

  return verifyLegacyScrypt(password, encoded);
}

async function verifyLegacyScrypt(password, encoded) {
  const [algorithm, n, r, p, storedSalt, hash] = encoded.split("$");
  if (algorithm !== "scrypt" || !/^\d+$/.test(n) || !/^\d+$/.test(r) || !/^\d+$/.test(p)
    || !/^[a-f0-9]{32}$/.test(storedSalt) || !/^[a-f0-9]{128}$/.test(hash)) return false;

  const expected = Buffer.from(hash, "hex");
  const actual = Buffer.from(await scrypt(password, storedSalt, expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: 64 * 1024 * 1024,
  }));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function generateOtp() {
  return String(randomInt(100000, 1000000));
}

export function hashOtp(challengeId, otp) {
  return createHmac("sha256", process.env.JWT_SECRET).update(`${challengeId}:${otp}`).digest("hex");
}

export function verifyOtp(challengeId, otp, encoded) {
  if (typeof otp !== "string" || !/^\d{6}$/.test(otp)
    || typeof encoded !== "string" || !/^[a-f0-9]{64}$/.test(encoded)) return false;
  const expected = Buffer.from(encoded, "hex");
  const actual = Buffer.from(hashOtp(challengeId, otp), "hex");
  return timingSafeEqual(actual, expected);
}

export function createToken(subject, role) {
  return jwt.sign({ sub: subject, role }, process.env.JWT_SECRET, { expiresIn: "8h" });
}

export function requireRole(role) {
  return (req, res, next) => {
    const token = req.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return res.status(401).json({ message: "Please log in to continue." });

    let claims;
    try {
      claims = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ message: "Please log in again." });
    }

    if (typeof claims !== "object" || claims.role !== role || typeof claims.sub !== "string") {
      return res.status(403).json({ message: "You do not have permission to do that." });
    }
    req.auth = { id: claims.sub, role: claims.role };
    return next();
  };
}
