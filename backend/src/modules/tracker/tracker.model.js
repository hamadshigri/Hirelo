import mongoose from "mongoose";

const jobSnapshotSchema = new mongoose.Schema({
  externalId: { type: String, default: "", maxlength: 160 },
  title: { type: String, required: true, maxlength: 200 },
  company: { type: String, required: true, maxlength: 160 },
  location: { type: String, default: "Location not specified", maxlength: 160 },
  type: { type: String, default: "unspecified", maxlength: 40 },
  employmentType: { type: String, default: "unspecified", maxlength: 50 },
  url: { type: String, required: true, maxlength: 2000 },
  source: { type: String, required: true, maxlength: 80 },
  sourceUrl: { type: String, default: "", maxlength: 2000 },
  description: { type: String, default: "", maxlength: 12000 },
  tags: { type: [String], default: [] },
  postedAt: Date,
  matchScore: { type: Number, min: 0, max: 100 },
}, { _id: false });

const trackerSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  jobKey: { type: String, required: true, maxlength: 220 },
  job: { type: jobSnapshotSchema, required: true },
  isSaved: { type: Boolean, default: true },
  status: { type: String, enum: ["saved", "applied", "interview", "offer", "rejected", "withdrawn"], default: "saved" },
  appliedAt: Date,
  notes: { type: String, default: "", maxlength: 2000 },
}, { timestamps: true });

trackerSchema.index({ userId: 1, jobKey: 1 }, { unique: true });
trackerSchema.index({ userId: 1, isSaved: 1, status: 1, updatedAt: -1 });

export const TrackerEntry = mongoose.model("TrackerEntry", trackerSchema);
