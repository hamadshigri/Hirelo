import mongoose from "mongoose";

const alertSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  criteria: {
    title: { type: String, trim: true, maxlength: 120 },
    skills: { type: [String], default: [] },
    location: { type: String, trim: true, maxlength: 120 },
    remoteOnly: { type: Boolean, default: false },
    employmentType: { type: String, enum: ["full-time", "part-time", "contract", "internship", "temporary"] },
  },
  isActive: { type: Boolean, default: true, index: true },
  emailEnabled: { type: Boolean, default: false },
  pendingEmailJobs: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Job" }],
    default: [],
    select: false,
  },
  emailDigestLeaseUntil: { type: Date, select: false },
  emailDigestLastSentAt: { type: Date, select: false },
}, { timestamps: true });

alertSchema.index({ user: 1, createdAt: -1 });
alertSchema.index({ user: 1, isActive: 1 });

export const JobAlert = mongoose.model("JobAlert", alertSchema);
