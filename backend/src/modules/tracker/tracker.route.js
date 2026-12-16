import express from "express";
import { z } from "zod";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { listTrackerEntries, removeSavedJob, saveJob, updateTrackerEntry } from "./tracker.controller.js";

const router = express.Router();
const jobSchema = z.object({
  _id: z.string().optional(), externalId: z.string().max(160).optional(), source: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(200), company: z.string().trim().min(1).max(160),
  location: z.string().max(160).optional(), type: z.string().max(40).optional(), employmentType: z.string().max(50).optional(),
  url: z.string().url().max(2000).optional(), sourceUrl: z.string().max(2000).optional(), description: z.string().max(50000).optional(),
  summary: z.string().max(50000).optional(), tags: z.array(z.string().max(100)).optional(), postedAt: z.string().or(z.date()).optional(),
  matchScore: z.number().min(0).max(100).optional(), applyUrl: z.string().url().max(2000).optional(),
}).passthrough().refine((job) => Boolean(job.url || job.applyUrl), "A job application URL is required.");
const saveSchema = z.object({ body: z.object({ job: jobSchema }).strict() });
const updateSchema = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({
    status: z.enum(["saved", "applied", "interview", "offer", "rejected", "withdrawn"]).optional(),
    notes: z.string().trim().max(2000).optional(),
    appliedAt: z.string().datetime().optional(),
  }).strict().refine((body) => Object.keys(body).length > 0, "Provide an application field to update."),
});
const idSchema = z.object({ params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }) });

router.get("/", authenticate, listTrackerEntries);
router.post("/saved", authenticate, validate(saveSchema), saveJob);
router.patch("/:id", authenticate, validate(updateSchema), updateTrackerEntry);
router.delete("/:id", authenticate, validate(idSchema), removeSavedJob);

export default router;
