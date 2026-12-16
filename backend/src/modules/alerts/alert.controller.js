import { timingSafeEqual } from "node:crypto";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { sendDailyAlertDigests } from "./services/alertMatching.service.js";
import { JobAlert } from "./alert.model.js";

export const MAX_ACTIVE_ALERTS_PER_USER = 3;

export async function assertActiveAlertCapacity(userId, excludeAlertId) {
  const filter = { user: userId, isActive: true };
  if (excludeAlertId) filter._id = { $ne: excludeAlertId };
  const activeAlerts = await JobAlert.countDocuments(filter);
  if (activeAlerts >= MAX_ACTIVE_ALERTS_PER_USER) {
    throw new ApiError(409, `You can have up to ${MAX_ACTIVE_ALERTS_PER_USER} active job alerts. Pause or delete one before adding another.`);
  }
}

export const listAlerts = asyncHandler(async (req, res) => {
  const alerts = await JobAlert.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
  res.status(200).json({ success: true, data: { alerts, maxActiveAlerts: MAX_ACTIVE_ALERTS_PER_USER } });
});

export const createAlert = asyncHandler(async (req, res) => {
  const { name, criteria, emailEnabled } = req.body;
  await assertActiveAlertCapacity(req.user._id);
  const alert = await JobAlert.create({ user: req.user._id, name, criteria, emailEnabled });
  res.status(201).json({ success: true, data: { alert }, message: "Job alert created." });
});

export const updateAlert = asyncHandler(async (req, res) => {
  if (req.body.isActive === true) {
    await assertActiveAlertCapacity(req.user._id, req.params.id);
  }
  const update = { $set: { ...req.body } };
  if (req.body.isActive === false || req.body.emailEnabled === false || req.body.criteria) {
    update.$set.pendingEmailJobs = [];
    update.$unset = { emailDigestLeaseUntil: 1 };
  }
  const alert = await JobAlert.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    update,
    { new: true, runValidators: true }
  );
  if (!alert) throw new ApiError(404, "Job alert not found.");
  res.status(200).json({ success: true, data: { alert }, message: "Job alert updated." });
});

export const deleteAlert = asyncHandler(async (req, res) => {
  const alert = await JobAlert.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!alert) throw new ApiError(404, "Job alert not found.");
  res.status(200).json({ success: true, message: "Job alert deleted." });
});

export const sendDailyAlertDigestsFromSchedule = asyncHandler(async (req, res) => {
  const cronSecret = process.env.CRON_SECRET;
  const authorization = req.get("authorization") || "";
  const expected = cronSecret ? `Bearer ${cronSecret}` : "";
  const providedBuffer = Buffer.from(authorization);
  const expectedBuffer = Buffer.from(expected);
  if (!cronSecret || providedBuffer.length !== expectedBuffer.length || !timingSafeEqual(providedBuffer, expectedBuffer)) {
    throw new ApiError(401, "Unauthorized scheduled alert digest.");
  }

  const digest = await sendDailyAlertDigests();
  res.status(200).json({ success: true, data: { digest }, message: "Daily alert digest completed." });
});
