import { asyncHandler } from "../../utils/asyncHandler.js";
import { Job } from "../jobs/job.model.js";
import { JobReport } from "./jobReport.model.js";
import { User } from "../users/user.model.js";
import { aggregateJobs, getJobSyncStatus } from "../../services/jobAggregator.service.js";
import { ApiError } from "../../utils/ApiError.js";
import { searchWorldwideJobs } from "../../services/jobSearch.service.js";
import { calculateJobMatch } from "../recommendations/services/jobMatching.service.js";
import { timingSafeEqual } from "node:crypto";

export const getMatchedJobs = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const user = await User.findById(userId);

  if (!user || !user.profile) {
    return res.status(400).json({
      success: false,
      message: "Please complete your profile first to get matched jobs.",
    });
  }

  const { search, type, employmentType, source, location, experienceLevel, days, page = 1, limit = 10, sort = "match" } = req.query;
  const query = { isActive: true, source: { $in: ["arbeitnow", "skillzdunya", "remotive", "manual"] } };

  if (search) {
    query.$text = { $search: search };
  }
  if (type) {
    query.type = type;
  }
  if (employmentType) query.employmentType = employmentType;
  if (source) {
    query.source = source;
  }
  if (location) query.location = { $regex: location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  if (experienceLevel) query.experienceLevel = experienceLevel;
  if (days) query.postedAt = { $gte: new Date(Date.now() - Number(days) * 24 * 60 * 60 * 1000) };

  const skip = (Number(page) - 1) * Number(limit);
  const jobs = await Job.find(query).sort({ postedAt: -1, createdAt: -1 }).limit(5000).lean();

  // Calculate match scores for all fetched jobs
  const scoredJobs = jobs.map((job) => ({ ...job, ...calculateJobMatch(user, job) }));

  // Sort by match score descending
  if (sort === "recent") scoredJobs.sort((a, b) => new Date(b.postedAt || b.createdAt) - new Date(a.postedAt || a.createdAt));
  else scoredJobs.sort((a, b) => b.matchScore - a.matchScore);

  const paginatedJobs = scoredJobs.slice(skip, skip + Number(limit));
  const syncStatus = getJobSyncStatus();

  res.status(200).json({
    success: true,
    data: {
      jobs: paginatedJobs,
      total: scoredJobs.length,
      page: Number(page),
      totalPages: Math.ceil(scoredJobs.length / Number(limit)),
      sync: { running: syncStatus.running, lastSync: syncStatus.lastSync ? { status: syncStatus.lastSync.status, completedAt: syncStatus.lastSync.completedAt, activeJobs: syncStatus.lastSync.activeJobs } : null },
    },
    message: "Matched jobs retrieved successfully",
  });
});

export const syncJobs = asyncHandler(async (_req, res) => {
  try {
    const result = await aggregateJobs();
    res.status(200).json({ success: true, data: { sync: result }, message: "Job feed refreshed successfully" });
  } catch {
    throw new ApiError(502, "The job provider is temporarily unavailable. Existing listings are still available.");
  }
});

export const syncJobsFromSchedule = asyncHandler(async (req, res) => {
  const cronSecret = process.env.CRON_SECRET;
  const authorization = req.get("authorization") || "";
  const expected = cronSecret ? `Bearer ${cronSecret}` : "";
  const providedBuffer = Buffer.from(authorization);
  const expectedBuffer = Buffer.from(expected);

  if (!cronSecret || providedBuffer.length !== expectedBuffer.length || !timingSafeEqual(providedBuffer, expectedBuffer)) {
    throw new ApiError(401, "Unauthorized scheduled job refresh.");
  }

  try {
    const result = await aggregateJobs();
    res.status(200).json({ success: true, data: { sync: result }, message: "Scheduled job feed refresh completed." });
  } catch {
    throw new ApiError(502, "The job provider is temporarily unavailable. Existing listings are still available.");
  }
});

export const getJobSync = asyncHandler(async (_req, res) => {
  res.status(200).json({ success: true, data: { sync: getJobSyncStatus() } });
});

export const searchWorldwide = asyncHandler(async (req, res) => {
  const data = await searchWorldwideJobs(req.body);
  const user = await User.findById(req.user._id);
  if (user) data.jobs = data.jobs.map((job) => ({ ...job, ...calculateJobMatch(user, job) }));
  res.status(200).json({ success: true, data, message: "Worldwide search completed." });
});

export const reportJob = asyncHandler(async (req, res) => {
  const { jobId, reason, details } = req.body;
  const job = await Job.findOne({ _id: jobId, isActive: true }).select("_id");
  if (!job) throw new ApiError(404, "This job listing is no longer available.");

  try {
    await JobReport.create({
      job: job._id,
      user: req.user._id,
      reason,
      ...(details ? { details } : {}),
    });
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, "You have already reported this listing.");
    throw error;
  }

  res.status(201).json({ success: true, message: "Thanks. Your report has been sent for review." });
});

export const getJobById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const job = await Job.findById(id);

  if (!job) {
    return res.status(404).json({
      success: false,
      message: "Job not found",
    });
  }

  const user = await User.findById(req.user._id);
  const match = user ? calculateJobMatch(user, job) : { matchScore: 0, matchedSkills: [], missingSkills: [], matchReasons: [], matchConcerns: [], matchBreakdown: {} };

  res.status(200).json({
    success: true,
    data: {
      job: {
        ...job.toObject(),
        ...match,
      },
    },
    message: "Job details retrieved successfully",
  });
});
