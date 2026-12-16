import mongoose from "mongoose";

const jobReportSchema = new mongoose.Schema({
  job: { type: mongoose.Schema.Types.ObjectId, ref: "Job", required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  reason: {
    type: String,
    enum: ["expired", "broken_link", "duplicate", "misleading"],
    required: true,
  },
  details: { type: String, trim: true, maxlength: 300 },
  status: { type: String, enum: ["pending", "reviewed"], default: "pending", index: true },
  reviewedAt: Date,
}, { timestamps: true });

jobReportSchema.index({ job: 1, user: 1 }, { unique: true });
jobReportSchema.index({ status: 1, job: 1 });

export const JobReport = mongoose.model("JobReport", jobReportSchema);
