import mongoose from "mongoose";

const jobSchema = new mongoose.Schema(
  {
    externalId: {
      type: String,
      required: true,
      index: true,
    },
    source: {
      type: String,
      required: true,
      enum: ["arbeitnow", "skillzdunya", "remotive", "manual"],
      index: true,
    },
    title: {
      type: String,
      required: true,
    },
    company: {
      type: String,
      required: true,
      index: true,
    },
    location: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ["remote", "on-site", "hybrid", "unspecified"],
      default: "unspecified",
      required: true,
      index: true,
    },
    employmentType: {
      type: String,
      enum: ["full-time", "part-time", "contract", "internship", "temporary", "unspecified"],
      default: "unspecified",
      index: true,
    },
    url: {
      type: String,
      required: true,
    },
    sourceUrl: String,
    description: {
      type: String,
      required: true,
    },
    tags: [
      {
        type: String,
        index: true,
      },
    ],
    salary: {
      min: Number,
      max: Number,
      currency: String,
    },
    experienceLevel: {
      type: String,
      enum: ["entry", "mid", "senior", "lead", "executive"],
      index: true,
    },
    postedAt: {
      type: Date,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    fetchedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

jobSchema.index({ source: 1, externalId: 1 }, { unique: true });
jobSchema.index({ title: "text", description: "text", company: "text" });
jobSchema.index({ isActive: 1, postedAt: -1, createdAt: -1 });

export const Job = mongoose.model("Job", jobSchema);
