import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { mkdirSync } from "node:fs";
import reports from "./routes/reports.js";

const { PORT = 5170, MONGO_URI, ADMIN_PASSWORD, JWT_SECRET } = process.env;
if (!MONGO_URI || !ADMIN_PASSWORD || !JWT_SECRET) {
  console.error("Fill in server/.env (see .env.example)");
  process.exit(1);
}
mkdirSync("uploads", { recursive: true });

const app = express();
app.use(cors(), express.json());
app.use("/uploads", express.static("uploads"));
app.use("/api", reports);
app.use((err, req, res, next) => {
  console.error(err.message);
  const bad = ["ValidationError", "CastError", "MulterError"].includes(err.name);
  res.status(bad ? 400 : 500).json({ message: bad ? err.message : "Server error" });
});

await mongoose.connect(MONGO_URI);
app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`));
