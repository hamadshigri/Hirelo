import express from "express";
import { z } from "zod";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { requireJobAccess } from "../billing/billing.middleware.js";
import {
  createAlert,
  deleteAlert,
  listAlerts,
  sendDailyAlertDigestsFromSchedule,
  updateAlert,
} from "./alert.controller.js";

const router = express.Router();
const criteriaSchema = z
  .object({
    title: z.string().trim().max(120).optional(),
    skills: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
    location: z.string().trim().max(120).optional(),
    remoteOnly: z.boolean().optional(),
    employmentType: z
      .enum(["full-time", "part-time", "contract", "internship", "temporary"])
      .optional(),
  })
  .strict()
  .refine(
    (criteria) =>
      Boolean(
        criteria.title ||
        criteria.skills?.length ||
        criteria.location ||
        criteria.remoteOnly ||
        criteria.employmentType,
      ),
    "Add at least one alert filter.",
  );
const createSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(100),
      criteria: criteriaSchema,
      emailEnabled: z.boolean().optional(),
    })
    .strict(),
});
const updateSchema = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(100).optional(),
      criteria: criteriaSchema.optional(),
      isActive: z.boolean().optional(),
      emailEnabled: z.boolean().optional(),
    })
    .strict()
    .refine(
      (body) => Object.keys(body).length > 0,
      "Provide an alert field to update.",
    ),
});
const idSchema = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
});

router.get("/", authenticate, listAlerts);
router.get("/cron/digest", sendDailyAlertDigestsFromSchedule);
router.post(
  "/",
  authenticate,
  requireJobAccess,
  validate(createSchema),
  createAlert,
);
router.patch("/:id", authenticate, validate(updateSchema), updateAlert);
router.delete("/:id", authenticate, validate(idSchema), deleteAlert);

export default router;
