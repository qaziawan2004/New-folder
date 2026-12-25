import { scrypt as scryptCallback, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import jwt from "jsonwebtoken";

const scrypt = promisify(scryptCallback);
const PASSWORD_COST = { N: 16384, r: 8, p: 1 };

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = await scrypt(password, salt, 64, { ...PASSWORD_COST, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${PASSWORD_COST.N}$${PASSWORD_COST.r}$${PASSWORD_COST.p}$${salt}$${Buffer.from(derivedKey).toString("hex")}`;
}

export async function verifyPassword(password, encoded) {
  const [algorithm, n, r, p, salt, hash] = encoded.split("$");
  if (algorithm !== "scrypt" || !/^\d+$/.test(n) || !/^\d+$/.test(r) || !/^\d+$/.test(p)
    || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(hash)) return false;

  const expected = Buffer.from(hash, "hex");
  const actual = Buffer.from(await scrypt(password, salt, expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: 64 * 1024 * 1024,
  }));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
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
