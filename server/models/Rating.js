import mongoose from "mongoose";

const schema = new mongoose.Schema({
  reportId: { type: mongoose.Schema.Types.ObjectId, ref: "Report", required: true },
  userId: { type: String, required: true },
  stars: { type: Number, required: true, min: 1, max: 5 },
}, { timestamps: true });

schema.index({ reportId: 1, userId: 1 }, { unique: true });

export default mongoose.model("Rating", schema);
