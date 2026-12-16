import express from "express";
import { authenticate, requireAdmin } from "../../middlewares/auth.js";
import { getJobSync, getMatchedJobs, getJobById, reportJob, syncJobs, syncJobsFromSchedule, searchWorldwide } from "./job.controller.js";
import { validate } from "../../middlewares/validate.js";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { requireJobAccess } from "../billing/billing.middleware.js";

const router = express.Router();
const jobSyncLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 1, standardHeaders: "draft-8", legacyHeaders: false });
const worldwideSearchLimit = rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, message: "Search limit reached. Please wait a minute and try again." } });

const jobsQuery = z.object({
  query: z.object({
    search: z.string().trim().max(120).optional(),
    type: z.enum(["remote", "on-site", "hybrid"]).optional(),
    employmentType: z.enum(["full-time", "part-time", "contract", "internship", "temporary"]).optional(),
    source: z.enum(["arbeitnow", "skillzdunya", "remotive", "manual"]).optional(),
    location: z.string().trim().max(100).optional(),
    experienceLevel: z.enum(["entry", "mid", "senior", "lead", "executive"]).optional(),
    days: z.enum(["7", "30", "90"]).optional(),
    sort: z.enum(["match", "recent"]).optional(),
    page: z.coerce.number().int().min(1).max(5000).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  }).strict(),
});
const worldwideSearchRequest = z.object({
  body: z.object({
    query: z.string().trim().min(2).max(120),
    location: z.string().trim().max(100).optional(),
  }).strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});
const reportJobRequest = z.object({
  body: z.object({
    jobId: z.string().regex(/^[a-f\d]{24}$/i),
    reason: z.enum(["expired", "broken_link", "duplicate", "misleading"]),
    details: z.string().trim().max(300).optional(),
  }).strict(),
  query: z.object({}).strict(),
  params: z.object({}).strict(),
});

router.get("/admin/sync/status", authenticate, requireAdmin, getJobSync);
router.post("/admin/sync", authenticate, requireAdmin, jobSyncLimit, syncJobs);
router.get("/cron/sync", syncJobsFromSchedule);
router.post("/reports", authenticate, requireJobAccess, validate(reportJobRequest), reportJob);
router.post("/search-worldwide", authenticate, requireJobAccess, worldwideSearchLimit, validate(worldwideSearchRequest), searchWorldwide);
router.route("/matched").get(authenticate, requireJobAccess, validate(jobsQuery), getMatchedJobs);
router.route("/:id").get(authenticate, requireJobAccess, getJobById);

export default router;
