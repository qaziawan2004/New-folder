import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import User from "../models/User.js";
import { createToken, hashPassword, verifyPassword } from "../auth.js";

const router = Router();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function matchesSecret(candidate, expected) {
  if (typeof candidate !== "string" || typeof expected !== "string") return false;
  const candidateBytes = Buffer.from(candidate);
  const expectedBytes = Buffer.from(expected);
  return candidateBytes.length === expectedBytes.length && timingSafeEqual(candidateBytes, expectedBytes);
}

function userSession(user) {
  return {
    token: createToken(String(user._id), "user"),
    user: { id: String(user._id), email: user.email },
  };
}

router.post("/login", (req, res) => {
  if (!matchesSecret(req.body?.password, process.env.ADMIN_PASSWORD)) {
    return res.status(401).json({ message: "Invalid admin credentials." });
  }
  return res.json({ token: createToken("admin", "admin"), role: "admin" });
});

router.post("/auth/register", async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = req.body?.password;
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (typeof password !== "string" || password.length < 10 || password.length > 128) {
    return res.status(400).json({ message: "Password must be between 10 and 128 characters." });
  }

  const passwordHash = await hashPassword(password);
  try {
    const user = await User.create({ email, passwordHash });
    return res.status(201).json(userSession(user));
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "An account already exists for that email." });
    throw error;
  }
});

router.post("/auth/login", async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = req.body?.password;
  if (!EMAIL_PATTERN.test(email) || typeof password !== "string") {
    return res.status(401).json({ message: "Invalid email or password." });
  }

  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return res.status(401).json({ message: "Invalid email or password." });
  }
  return res.json(userSession(user));
});

export default router;
