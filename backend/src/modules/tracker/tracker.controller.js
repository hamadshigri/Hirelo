import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { TrackerEntry } from "./tracker.model.js";

const makeJobKey = (job) => `${job.source}:${job.externalId || job._id || job.url}`.slice(0, 220);

export const listTrackerEntries = asyncHandler(async (req, res) => {
  const entries = await TrackerEntry.find({ userId: req.user._id }).sort({ updatedAt: -1 }).lean();
  res.status(200).json({ success: true, data: { entries }, message: "Saved jobs and applications retrieved." });
});

export const saveJob = asyncHandler(async (req, res) => {
  const input = req.body.job;
  const description = input.description || input.summary || "";
  const job = {
    ...input,
    url: input.url || input.applyUrl,
    sourceUrl: input.sourceUrl || "",
    description: description.slice(0, 12000),
    tags: Array.isArray(input.tags) ? input.tags.slice(0, 40) : [],
  };
  delete job.summary;
  const jobKey = makeJobKey(job);
  const entry = await TrackerEntry.findOneAndUpdate(
    { userId: req.user._id, jobKey },
    { $set: { job, isSaved: true }, $setOnInsert: { status: "saved" } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  res.status(200).json({ success: true, data: { entry }, message: "Job saved to your list." });
});

export const updateTrackerEntry = asyncHandler(async (req, res) => {
  const updates = {};
  const unset = {};
  let current;
  if (req.body.status !== undefined) {
    current = await TrackerEntry.findOne({ _id: req.params.id, userId: req.user._id }).select("appliedAt");
    if (!current) throw new ApiError(404, "Saved job or application not found.");
    updates.status = req.body.status;
    if (req.body.status === "saved") {
      updates.isSaved = true;
      unset.appliedAt = 1;
    } else {
      updates.appliedAt = req.body.appliedAt ? new Date(req.body.appliedAt) : current.appliedAt || new Date();
    }
  }
  if (req.body.notes !== undefined) updates.notes = req.body.notes;
  const entry = await TrackerEntry.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { $set: updates, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
    { new: true, runValidators: true }
  );
  if (!entry) throw new ApiError(404, "Saved job or application not found.");
  res.status(200).json({ success: true, data: { entry }, message: "Application updated." });
});

export const removeSavedJob = asyncHandler(async (req, res) => {
  const entry = await TrackerEntry.findOne({ _id: req.params.id, userId: req.user._id });
  if (!entry) throw new ApiError(404, "Saved job or application not found.");
  if (entry.status !== "saved") {
    entry.isSaved = false;
    await entry.save();
  } else {
    await entry.deleteOne();
  }
  res.status(200).json({ success: true, data: { id: req.params.id }, message: "Job removed from saved jobs." });
});
