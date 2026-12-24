import { Router } from "express";
import multer from "multer";
import jwt from "jsonwebtoken";
import { put } from "@vercel/blob";
import Report from "../models/Report.js";

const router = Router();
const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const isVercel = process.env.VERCEL === "1";
const upload = multer({
  storage: isVercel
    ? multer.memoryStorage()
    : multer.diskStorage({
      destination: "uploads",
      filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}.${ext[file.mimetype]}`),
    }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, file.mimetype in ext),
});

const admin = (req, res, next) => {
  try {
    jwt.verify(req.headers.authorization?.split(" ")[1], process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: "Please log in again" });
  }
};

router.post("/login", (req, res) => {
  if (req.body?.password !== process.env.ADMIN_PASSWORD)
    return res.status(401).json({ message: "Wrong admin password. Check ADMIN_PASSWORD in the server environment." });
  res.json({ token: jwt.sign({ role: "admin" }, process.env.JWT_SECRET, { expiresIn: "8h" }) });
});

router.get("/reports", async (req, res) => {
  res.json(await Report.find().sort({ createdAt: -1 }).limit(300));
});

router.post("/reports", upload.single("photo"), async (req, res) => {
  const { type, description, area, lat, lng } = req.body ?? {};
  let photo;
  if (req.file) {
    if (isVercel) {
      const blob = await put(`${crypto.randomUUID()}.${ext[req.file.mimetype]}`, req.file.buffer, {
        access: "public",
        contentType: req.file.mimetype,
      });
      photo = blob.url;
    } else {
      photo = `/uploads/${req.file.filename}`;
    }
  }
  res.status(201).json(await Report.create({ type, description, area, lat, lng, photo }));
});

router.post("/reports/:id/vote", async (req, res) => {
  const voter = String(req.body?.voter ?? "").slice(0, 40);
  if (!voter) return res.status(400).json({ message: "Missing voter" });
  const report = await Report.findByIdAndUpdate(req.params.id,
    { $addToSet: { voters: voter } }, { returnDocument: "after" });
  res.status(report ? 200 : 404).json(report ?? { message: "Not found" });
});

router.patch("/reports/:id", admin, async (req, res) => {
  const report = await Report.findByIdAndUpdate(req.params.id,
    { status: req.body?.status }, { returnDocument: "after", runValidators: true });
  res.status(report ? 200 : 404).json(report ?? { message: "Not found" });
});

export default router;
