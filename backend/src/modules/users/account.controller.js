import mongoose from "mongoose";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { clearAccessCookie } from "../auth/auth.controller.js";
import { cancelAccountSubscriptionsImmediately, getStripeClient } from "../billing/billing.service.js";
import { JobAlert } from "../alerts/alert.model.js";
import { Notification } from "../notifications/notification.model.js";
import { TrackerEntry } from "../tracker/tracker.model.js";
import { JobReport } from "../jobs/jobReport.model.js";
import { User } from "./user.model.js";

export const exportAccountData = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).lean();
  if (!user) throw new ApiError(404, "Account not found.");

  const [trackerEntries, alerts, notifications, jobReports] = await Promise.all([
    TrackerEntry.find({ userId: user._id }).sort({ updatedAt: -1 }).lean(),
    JobAlert.find({ user: user._id }).sort({ createdAt: -1 }).lean(),
    Notification.find({ user: user._id }).sort({ createdAt: -1 }).lean(),
    JobReport.find({ user: user._id }).sort({ createdAt: -1 }).populate("job", "title company url source").lean(),
  ]);
  const billing = user.billing || {};
  const exportData = {
    exportedAt: new Date().toISOString(),
    account: {
      email: user.email,
      createdAt: user.createdAt,
      emailVerified: user.emailVerified,
    },
    profile: user.profile || {},
    savedJobsAndApplications: trackerEntries,
    jobAlerts: alerts,
    notifications,
    jobReports,
    subscription: {
      plan: billing.plan || null,
      status: billing.subscriptionStatus || "none",
      trialEndsAt: billing.trialEndsAt || null,
      currentPeriodEnd: billing.currentPeriodEnd || null,
      cancelAtPeriodEnd: Boolean(billing.cancelAtPeriodEnd),
    },
  };

  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="hirelo-data-${new Date().toISOString().slice(0, 10)}.json"`);
  res.status(200).send(JSON.stringify(exportData, null, 2));
});

export const deleteAccount = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+passwordHash");
  if (!user || !user.isActive) throw new ApiError(404, "Account not found.");
  if (!(await user.verifyPassword(req.body.currentPassword))) {
    throw new ApiError(400, "Current password is incorrect.");
  }

  const subscriptionId = user.billing?.stripeSubscriptionId;
  const customerId = user.billing?.stripeCustomerId;
  if (subscriptionId || customerId) {
    try {
      await cancelAccountSubscriptionsImmediately(getStripeClient(), { subscriptionId, customerId });
    } catch (error) {
      console.error("Could not cancel all subscriptions during account deletion:", {
        name: error.name || "Error",
        statusCode: error.statusCode || error.status,
      });
      throw new ApiError(502, "We could not cancel all linked subscriptions, so your account was not deleted. Please try again.");
    }
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await TrackerEntry.deleteMany({ userId: user._id }, { session });
      await JobAlert.deleteMany({ user: user._id }, { session });
      await Notification.deleteMany({ user: user._id }, { session });
      await JobReport.deleteMany({ user: user._id }, { session });
      const result = await User.deleteOne({ _id: user._id }, { session });
      if (result.deletedCount !== 1) throw new ApiError(409, "Account changed while deletion was in progress. Please retry.");
    });
  } catch (error) {
    console.error("Account data deletion transaction failed:", { name: error.name || "Error" });
    throw new ApiError(503, subscriptionId || customerId
      ? "Your subscription has been canceled, but account data could not be deleted. Please retry."
      : "Account data could not be deleted. Please try again.");
  } finally {
    await session.endSession();
  }

  clearAccessCookie(res);
  res.status(200).json({
    success: true,
    message: "Your account and associated Hirelo data have been deleted. Any linked active subscriptions were canceled immediately; no refund was issued.",
  });
});
