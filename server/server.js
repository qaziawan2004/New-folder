import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { mkdirSync } from "node:fs";
import auth from "./routes/auth.js";
import reports from "./routes/reports.js";
import LoginChallenge from "./models/LoginChallenge.js";
import Rating from "./models/Rating.js";
import User from "./models/User.js";

const { PORT = 5170, MONGO_URI, ADMIN_PASSWORD, JWT_SECRET } = process.env;
if (!MONGO_URI || !ADMIN_PASSWORD || !JWT_SECRET) {
  throw new Error("Missing required server environment variables: MONGO_URI, ADMIN_PASSWORD, and JWT_SECRET.");
}
const isVercel = process.env.VERCEL === "1";
const allowedOrigins = process.env.CLIENT_ORIGIN
  ?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();
if (!isVercel) mkdirSync("uploads", { recursive: true });
app.use(cors({ origin: allowedOrigins?.length ? allowedOrigins : true }), express.json());
app.use("/uploads", express.static("uploads"));
app.use("/api", auth);
app.use("/api", reports);
app.get("/healthz", (req, res) => res.json({ status: "ok" }));
app.use((err, req, res, next) => {
  console.error(err.message);
  const bad = ["ValidationError", "CastError", "MulterError"].includes(err.name);
  res.status(bad ? 400 : 500).json({ message: bad ? err.message : "Server error" });
});

await mongoose.connect(MONGO_URI);
await Promise.all([User.init(), LoginChallenge.init(), Rating.init()]);
if (!isVercel) app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`));

export default app;
