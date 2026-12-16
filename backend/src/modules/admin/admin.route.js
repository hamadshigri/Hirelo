import express from "express";
import { z } from "zod";
import { authenticate, requireAdmin } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { deactivateDuplicateJobs, deactivateExpiredJobs, getAdminOverview, listAdminJobs, listAdminUsers, setAdminJobStatus, setAdminUserStatus } from "./admin.controller.js";

const router = express.Router();
router.use(authenticate, requireAdmin);

const idParams = z.object({ params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }) });
const listUsersSchema = z.object({ query: z.object({ search: z.string().trim().max(120).optional(), page: z.coerce.number().int().min(1).max(100000).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) }).strict() });
const listJobsSchema = z.object({ query: z.object({ status: z.enum(["active", "inactive", "reported", "all"]).default("active"), source: z.enum(["arbeitnow", "skillzdunya", "remotive", "manual"]).optional(), search: z.string().trim().max(120).optional(), page: z.coerce.number().int().min(1).max(100000).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) }).strict() });

router.get("/overview", getAdminOverview);
router.get("/users", validate(listUsersSchema), listAdminUsers);
router.patch("/users/:id/status", validate(z.intersection(idParams, z.object({ body: z.object({ isActive: z.boolean() }).strict() }))), setAdminUserStatus);
router.get("/jobs", validate(listJobsSchema), listAdminJobs);
router.patch("/jobs/:id/status", validate(z.intersection(idParams, z.object({ body: z.object({ isActive: z.boolean() }).strict() }))), setAdminJobStatus);
router.post("/jobs/duplicates/cleanup", deactivateDuplicateJobs);
router.post("/jobs/expired/cleanup", validate(z.object({ body: z.object({ days: z.coerce.number().int().min(1).max(365).default(60) }).strict() })), deactivateExpiredJobs);

export default router;
