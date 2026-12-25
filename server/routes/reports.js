import { Router } from "express";
import multer from "multer";
import { put } from "@vercel/blob";
import Report from "../models/Report.js";
import Rating from "../models/Rating.js";
import { requireRole } from "../auth.js";

const router = Router();
const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const isVercel = process.env.VERCEL === "1";
const requireUser = requireRole("user");
const requireAdmin = requireRole("admin");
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

async function listReports({ includeRatings = false, userId } = {}) {
  const reports = await Report.find().sort({ createdAt: -1 }).limit(300).lean();
  const reportIds = reports.map(({ _id }) => _id);
  const ratings = reportIds.length
    ? await Rating.find({ reportId: { $in: reportIds } }).select("reportId userId stars createdAt").lean()
    : [];
  const byReport = new Map();
  for (const rating of ratings) {
    const key = String(rating.reportId);
    byReport.set(key, [...(byReport.get(key) || []), rating]);
  }

  return reports.map((report) => {
    const entries = byReport.get(String(report._id)) || [];
    const result = { ...report, ratingCount: entries.length };
    if (includeRatings) result.ratings = entries;
    if (userId) result.myRating = entries.find((rating) => rating.userId === userId)?.stars || null;
    return result;
  });
}

router.get("/reports", async (req, res) => {
  res.json(await listReports());
});

router.get("/user/reports", requireUser, async (req, res) => {
  res.json(await listReports({ userId: req.auth.id }));
});

router.get("/admin/reports", requireAdmin, async (req, res) => {
  res.json(await listReports({ includeRatings: true }));
});

router.post("/reports", requireUser, upload.single("photo"), async (req, res) => {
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

router.post("/reports/:id/vote", requireUser, async (req, res) => {
  const voter = req.auth.id;
  const report = await Report.findByIdAndUpdate(req.params.id,
    { $addToSet: { voters: voter } }, { returnDocument: "after" });
  res.status(report ? 200 : 404).json(report ?? { message: "Not found" });
});

router.post("/reports/:id/ratings", requireUser, async (req, res) => {
  const { stars } = req.body ?? {};
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    return res.status(400).json({ message: "Choose a rating from 1 to 5 stars." });
  }
  const report = await Report.findById(req.params.id).select("status");
  if (!report) return res.status(404).json({ message: "Report not found." });
  if (report.status !== "resolved") {
    return res.status(409).json({ message: "You can rate a report after it is resolved." });
  }

  const filter = { reportId: report._id, userId: req.auth.id };
  let rating;
  try {
    rating = await Rating.findOneAndUpdate(filter, { $set: { stars } }, {
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      setDefaultsOnInsert: true,
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    rating = await Rating.findOneAndUpdate(filter, { $set: { stars } }, {
      returnDocument: "after",
      runValidators: true,
    });
  }
  return res.json({ stars: rating.stars });
});

router.patch("/reports/:id", requireAdmin, async (req, res) => {
  const report = await Report.findByIdAndUpdate(req.params.id,
    { status: req.body?.status }, { returnDocument: "after", runValidators: true });
  res.status(report ? 200 : 404).json(report ?? { message: "Not found" });
});

export default router;
