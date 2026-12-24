import mongoose from "mongoose";

const schema = new mongoose.Schema({
  type: { type: String, enum: ["shortage", "leakage", "flooding"], required: true },
  description: { type: String, required: true, trim: true, maxlength: 500 },
  area: { type: String, required: true, trim: true, maxlength: 80 },
  lat: { type: Number, required: true, min: 24.6, max: 25.7 },
  lng: { type: Number, required: true, min: 66.6, max: 67.7 },
  photo: String,
  status: { type: String, enum: ["pending", "in-progress", "resolved"], default: "pending" },
  voters: { type: [String], default: [] },
}, { timestamps: true });

export default mongoose.model("Report", schema);
