import mongoose from "mongoose";

const schema = new mongoose.Schema({
  challengeId: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  otpHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  attempts: { type: Number, default: 0, min: 0, max: 5 },
});

export default mongoose.model("LoginChallenge", schema);
