import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { Job } from "../jobs/job.model.js";
import { JobReport } from "../jobs/jobReport.model.js";
import { User } from "../users/user.model.js";
import { TrackerEntry } from "../tracker/tracker.model.js";
import { getJobSyncStatus } from "../../services/jobAggregator.service.js";

const escapeRegex = (value = "") => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getAdminOverview = asyncHandler(async (_req, res) => {
  const [users, activeUsers, jobs, activeJobs, savedJobs, applications, duplicateGroups, recentUsers, recentJobs] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ isActive: { $ne: false } }),
    Job.countDocuments(),
    Job.countDocuments({ isActive: true }),
    TrackerEntry.countDocuments({ isSaved: true }),
    TrackerEntry.countDocuments({ status: { $ne: "saved" } }),
    Job.aggregate([
      { $match: { url: { $type: "string", $ne: "" } } },
      { $group: { _id: { $toLower: { $trim: { input: "$url" } } }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $count: "count" },
    ]),
    User.find().sort({ createdAt: -1 }).limit(5).select("email role createdAt profile.fullName").lean(),
    Job.find().sort({ createdAt: -1 }).limit(5).select("title company source createdAt isActive").lean(),
  ]);
  const providers = getJobSyncStatus();
  const activity = [
    ...recentUsers.map((user) => ({ type: "user_registered", label: `${user.profile?.fullName || user.email} joined Hirelo`, at: user.createdAt })),
    ...recentJobs.map((job) => ({ type: "job_imported", label: `${job.title} at ${job.company} (${job.source})`, at: job.createdAt, isActive: job.isActive })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 8);

  res.status(200).json({
    success: true,
    data: {
      statistics: { users, activeUsers, jobs, activeJobs, inactiveJobs: jobs - activeJobs, savedJobs, applications, duplicateUrlGroups: duplicateGroups[0]?.count || 0 },
      providers,
      activity,
    },
  });
});

export const listAdminUsers = asyncHandler(async (req, res) => {
  const search = req.query.search || "";
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 20);
  const query = search ? { $or: [{ email: { $regex: escapeRegex(search), $options: "i" } }, { "profile.fullName": { $regex: escapeRegex(search), $options: "i" } }] } : {};
  const [users, total] = await Promise.all([
    User.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("email role isActive createdAt profile.fullName").lean(),
    User.countDocuments(query),
  ]);
  res.status(200).json({ success: true, data: { users: users.map((user) => ({ ...user, isActive: user.isActive !== false })), total, page, totalPages: Math.ceil(total / limit) } });
});

export const setAdminUserStatus = asyncHandler(async (req, res) => {
  if (req.params.id === String(req.user._id) && !req.body.isActive) throw new ApiError(400, "You cannot deactivate your own administrator account.");
  const user = await User.findByIdAndUpdate(req.params.id, { $set: { isActive: req.body.isActive } }, { new: true, runValidators: true }).select("email role isActive createdAt profile.fullName").lean();
  if (!user) throw new ApiError(404, "User not found.");
  res.status(200).json({ success: true, data: { user }, message: `Account ${user.isActive ? "activated" : "deactivated"}.` });
});

export const listAdminJobs = asyncHandler(async (req, res) => {
  const status = req.query.status || "active";
  const { source } = req.query;
  const search = req.query.search || "";
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 20);
  const query = {};
  if (status === "active" || status === "inactive") query.isActive = status === "active";
  if (status === "reported") query._id = { $in: await JobReport.distinct("job", { status: "pending" }) };
  if (source) query.source = source;
  if (search) query.$text = { $search: search };
  const [jobs, total] = await Promise.all([
    Job.find(query).sort({ fetchedAt: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Job.countDocuments(query),
  ]);
  const reports = jobs.length ? await JobReport.aggregate([
    { $match: { job: { $in: jobs.map((job) => job._id) }, status: "pending" } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: { job: "$job", reason: "$reason" }, count: { $sum: 1 }, details: { $push: "$details" } } },
    { $project: { count: 1, details: { $slice: ["$details", 3] } } },
  ]) : [];
  const reportsByJob = new Map();
  for (const report of reports) {
    const jobId = String(report._id.job);
    const summary = reportsByJob.get(jobId) || { reportCount: 0, reportReasons: [] };
    summary.reportCount += report.count;
    summary.reportReasons.push({ reason: report._id.reason, count: report.count, details: report.details.filter(Boolean) });
    reportsByJob.set(jobId, summary);
  }
  res.status(200).json({
    success: true,
    data: {
      jobs: jobs.map((job) => ({ ...job, ...(reportsByJob.get(String(job._id)) || { reportCount: 0, reportReasons: [] }) })),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    },
  });
});

export const setAdminJobStatus = asyncHandler(async (req, res) => {
  const job = await Job.findByIdAndUpdate(req.params.id, { $set: { isActive: req.body.isActive } }, { new: true, runValidators: true }).lean();
  if (!job) throw new ApiError(404, "Job listing not found.");
  if (!job.isActive) {
    await JobReport.updateMany(
      { job: job._id, status: "pending" },
      { $set: { status: "reviewed", reviewedAt: new Date() } }
    );
  }
  res.status(200).json({ success: true, data: { job }, message: `Job ${job.isActive ? "activated" : "deactivated"}.` });
});

export const deactivateDuplicateJobs = asyncHandler(async (_req, res) => {
  const groups = await Job.aggregate([
    { $match: { url: { $type: "string", $ne: "" } } },
    { $sort: { isActive: -1, fetchedAt: -1, createdAt: -1 } },
    { $group: { _id: { $toLower: { $trim: { input: "$url" } } }, keepId: { $first: "$_id" }, ids: { $push: "$_id" }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
  ]);
  const operations = groups.map((group) => ({ updateMany: { filter: { _id: { $in: group.ids, $ne: group.keepId }, isActive: true }, update: { $set: { isActive: false } } } }));
  const result = operations.length ? await Job.bulkWrite(operations, { ordered: false }) : { modifiedCount: 0 };
  const deactivated = result.modifiedCount || 0;
  res.status(200).json({ success: true, data: { duplicateUrlGroups: groups.length, deactivated }, message: `Deactivated ${deactivated} duplicate listings. The newest copy in each group was kept.` });
});

export const deactivateExpiredJobs = asyncHandler(async (req, res) => {
  const days = req.body.days ?? 60;
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const result = await Job.updateMany({
    isActive: true,
    $or: [{ postedAt: { $lt: cutoff } }, { postedAt: null, fetchedAt: { $lt: cutoff } }],
  }, { $set: { isActive: false } });
  res.status(200).json({ success: true, data: { deactivated: result.modifiedCount, cutoff, days }, message: `Deactivated ${result.modifiedCount} listings older than ${days} days.` });
});
