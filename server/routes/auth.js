import { Router } from "express";
import { randomUUID, timingSafeEqual } from "node:crypto";
import User from "../models/User.js";
import LoginChallenge from "../models/LoginChallenge.js";
import { createToken, generateOtp, hashOtp, hashPassword, verifyOtp, verifyPassword } from "../auth.js";
import { sendLoginOtp } from "../mailer.js";

const router = Router();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function matchesSecret(candidate, expected) {
  if (typeof candidate !== "string" || typeof expected !== "string") return false;
  const candidateBytes = Buffer.from(candidate);
  const expectedBytes = Buffer.from(expected);
  return candidateBytes.length === expectedBytes.length && timingSafeEqual(candidateBytes, expectedBytes);
}

function userSession(user) {
  return {
    token: createToken(String(user._id), "user"),
    user: {
      id: String(user._id),
      name: user.name || user.email.split("@")[0],
      email: user.email,
    },
  };
}

router.post("/login", (req, res) => {
  if (!matchesSecret(req.body?.password, process.env.ADMIN_PASSWORD)) {
    return res.status(401).json({ message: "Invalid admin credentials." });
  }
  return res.json({ token: createToken("admin", "admin"), role: "admin" });
});

router.post("/auth/register", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const fatherName = typeof req.body?.fatherName === "string" ? req.body.fatherName.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = req.body?.password;
  if (!name || name.length > 80) {
    return res.status(400).json({ message: "Enter a name between 1 and 80 characters." });
  }
  if (!fatherName || fatherName.length > 80) {
    return res.status(400).json({ message: "Enter a father's name between 1 and 80 characters." });
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (typeof password !== "string" || password.length < 10 || password.length > 128) {
    return res.status(400).json({ message: "Password must be between 10 and 128 characters." });
  }

  const passwordHash = await hashPassword(password);
  try {
    await User.create({ name, fatherName, email, passwordHash });
    return res.status(201).json({ message: "Account created. Sign in with your email and password." });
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

  const challengeId = randomUUID();
  const otp = generateOtp();
  const challenge = await LoginChallenge.create({
    challengeId,
    userId: user._id,
    otpHash: hashOtp(challengeId, otp),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  });

  try {
    await sendLoginOtp(user.email, otp);
  } catch (error) {
    await challenge.deleteOne();
    if (error.code === "SMTP_CONFIG_MISSING") {
      console.error(error.message);
      return res.status(503).json({
        message: "Email sign-in is not configured. Set the SMTP environment variables on the API deployment.",
      });
    }
    console.error("Could not deliver a sign-in code.", error);
    return res.status(503).json({ message: "Could not send a sign-in code. Please try again later." });
  }

  return res.json({ challengeId, expiresIn: OTP_TTL_MS / 1000 });
});

router.post("/auth/verify-otp", async (req, res) => {
  const { challengeId, otp } = req.body ?? {};
  const challenge = typeof challengeId === "string"
    ? await LoginChallenge.findOne({
      challengeId,
      expiresAt: { $gt: new Date() },
      attempts: { $lt: MAX_OTP_ATTEMPTS },
    })
    : null;

  if (!challenge || !verifyOtp(challengeId, otp, challenge.otpHash)) {
    if (challenge) {
      await LoginChallenge.updateOne(
        { _id: challenge._id, attempts: { $lt: MAX_OTP_ATTEMPTS } },
        { $inc: { attempts: 1 } },
      );
    }
    return res.status(401).json({ message: "That code is invalid or expired. Sign in again to get a new code." });
  }

  const consumed = await LoginChallenge.findOneAndDelete({
    _id: challenge._id,
    expiresAt: { $gt: new Date() },
    attempts: { $lt: MAX_OTP_ATTEMPTS },
  });
  if (!consumed) {
    return res.status(401).json({ message: "That code is invalid or expired. Sign in again to get a new code." });
  }

  const user = await User.findById(challenge.userId);
  if (!user) return res.status(401).json({ message: "That code is invalid or expired. Sign in again to get a new code." });
  return res.json(userSession(user));
});

export default router;
