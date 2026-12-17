import { JobAlert } from "../alert.model.js";
import { Notification } from "../../notifications/notification.model.js";
import { User } from "../../users/user.model.js";
import { Job } from "../../jobs/job.model.js";
import { sendJobAlertEmail } from "../../../services/email.service.js";
import { getBillingAccess } from "../../billing/billing.service.js";

const normalize = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const containsPhrase = (text, phrase) =>
  ` ${normalize(text)} `.includes(` ${normalize(phrase)} `);

export function matchesAlert(alert, job) {
  const criteria = alert.criteria || {};
  const jobText = [
    job.title,
    job.company,
    job.description,
    ...(job.tags || []),
  ].join(" ");
  if (criteria.title && !containsPhrase(jobText, criteria.title)) return false;
  if (
    criteria.skills?.length &&
    !criteria.skills.some((skill) => containsPhrase(jobText, skill))
  )
    return false;
  if (criteria.location && !containsPhrase(job.location, criteria.location))
    return false;
  if (
    criteria.remoteOnly &&
    job.type !== "remote" &&
    !/remote|worldwide|anywhere/i.test(job.location || "")
  )
    return false;
  if (
    criteria.employmentType &&
    normalize(job.employmentType) !== normalize(criteria.employmentType)
  )
    return false;
  return true;
}

export async function notifyAlertMatches(alerts, jobs) {
  if (!alerts.length || !jobs.length) return 0;
  const operations = [];
  const digestOperations = [];
  for (const alert of alerts) {
    let matches = 0;
    const matchedJobs = [];
    for (const job of jobs) {
      if (!matchesAlert(alert, job)) continue;
      matchedJobs.push(job);
      operations.push({
        updateOne: {
          filter: { notificationKey: `alert:${alert._id}:job:${job._id}` },
          update: {
            $setOnInsert: {
              user: alert.user,
              job: job._id,
              type: "job_match",
              title: `New match: ${job.title}`,
              message: `${job.company} · ${job.location || "Location not specified"} matches your “${alert.name}” alert.`,
              actionUrl: job.url,
              notificationKey: `alert:${alert._id}:job:${job._id}`,
              metadata: { alertId: String(alert._id), alertName: alert.name },
            },
          },
          upsert: true,
        },
      });
      matches += 1;
      if (matches >= 10) break;
    }
    if (alert.emailEnabled && matchedJobs.length) {
      digestOperations.push({
        updateOne: {
          filter: { _id: alert._id, isActive: true, emailEnabled: true },
          update: {
            $addToSet: {
              pendingEmailJobs: { $each: matchedJobs.map((job) => job._id) },
            },
          },
        },
      });
    }
  }
  if (operations.length)
    await Notification.bulkWrite(operations, { ordered: false });
  if (digestOperations.length)
    await JobAlert.bulkWrite(digestOperations, { ordered: false });
  return operations.length;
}

const DIGEST_LEASE_MS = 15 * 60 * 1000;

function pakistanDayStart(date) {
  const pakistanOffsetMs = 5 * 60 * 60 * 1000;
  const pakistanDate = new Date(date.getTime() + pakistanOffsetMs);
  return new Date(
    Date.UTC(
      pakistanDate.getUTCFullYear(),
      pakistanDate.getUTCMonth(),
      pakistanDate.getUTCDate(),
    ) - pakistanOffsetMs,
  );
}

export async function sendDailyAlertDigests(now = new Date()) {
  const candidates = await JobAlert.find({
    isActive: true,
    emailEnabled: true,
    pendingEmailJobs: { $exists: true, $ne: [] },
  })
    .select("+pendingEmailJobs")
    .lean();
  if (!candidates.length)
    return { sent: 0, failed: 0, skipped: 0, jobsSent: 0 };

  const userIds = [...new Set(candidates.map((alert) => String(alert.user)))];
  const users = await User.find({ _id: { $in: userIds } })
    .select("email role billing")
    .lean();
  const usersById = new Map(users.map((user) => [String(user._id), user]));
  const summary = { sent: 0, failed: 0, skipped: 0, jobsSent: 0 };
  const dayStart = pakistanDayStart(now);

  for (const candidate of candidates) {
    const alert = await JobAlert.findOneAndUpdate(
      {
        _id: candidate._id,
        isActive: true,
        emailEnabled: true,
        pendingEmailJobs: { $exists: true, $ne: [] },
        $and: [
          {
            $or: [
              { emailDigestLeaseUntil: { $exists: false } },
              { emailDigestLeaseUntil: { $lt: now } },
            ],
          },
          {
            $or: [
              { emailDigestLastSentAt: { $exists: false } },
              { emailDigestLastSentAt: { $lt: dayStart } },
            ],
          },
        ],
      },
      {
        $set: {
          emailDigestLeaseUntil: new Date(now.getTime() + DIGEST_LEASE_MS),
        },
      },
      { new: true },
    )
      .select("+pendingEmailJobs")
      .lean();
    if (!alert) {
      summary.skipped += 1;
      continue;
    }

    const clearLease = () =>
      JobAlert.updateOne(
        { _id: alert._id },
        { $unset: { emailDigestLeaseUntil: 1 } },
      );

    try {
      const user = usersById.get(String(alert.user));
      const entitled =
        user && filterAlertsForEntitledUsers([alert], [user], now).length > 0;
      if (!user?.email || !entitled) {
        await JobAlert.updateOne(
          { _id: alert._id },
          {
            $set: { pendingEmailJobs: [] },
            $unset: { emailDigestLeaseUntil: 1 },
          },
        );
        summary.skipped += 1;
        continue;
      }

      const pendingIds = alert.pendingEmailJobs || [];
      const pendingJobs = await Job.find({ _id: { $in: pendingIds } }).lean();
      const activeJobs = pendingJobs.filter((job) => job.isActive);
      if (!activeJobs.length) {
        await JobAlert.updateOne(
          { _id: alert._id },
          {
            $set: { pendingEmailJobs: [] },
            $unset: { emailDigestLeaseUntil: 1 },
          },
        );
        summary.skipped += 1;
        continue;
      }

      const jobsToSend = activeJobs.slice(0, 10);
      const result = await sendJobAlertEmail({
        to: user.email,
        alertName: alert.name,
        jobs: jobsToSend,
      });
      if (!result.sent) {
        console.error(
          "Daily job alert digest was not sent:",
          result.reason || "unknown",
        );
        await clearLease();
        summary.failed += 1;
        continue;
      }

      const remainingIds = new Set(
        activeJobs.slice(10).map((job) => String(job._id)),
      );
      const processedIds = pendingIds.filter(
        (id) => !remainingIds.has(String(id)),
      );
      await JobAlert.updateOne(
        { _id: alert._id },
        {
          $pull: { pendingEmailJobs: { $in: processedIds } },
          $set: { emailDigestLastSentAt: now },
          $unset: { emailDigestLeaseUntil: 1 },
        },
      );
      summary.sent += 1;
      summary.jobsSent += jobsToSend.length;
    } catch (error) {
      console.error(
        "Could not process a daily job alert digest:",
        error.name || "Error",
      );
      await clearLease();
      summary.failed += 1;
    }
  }
  return summary;
}

export function filterAlertsForEntitledUsers(alerts, users, now = new Date()) {
  const entitledUserIds = new Set(
    users
      .filter((user) => getBillingAccess(user, now).hasJobAccess)
      .map((user) => String(user._id)),
  );
  return alerts.filter((alert) => entitledUserIds.has(String(alert.user)));
}

export async function notifyActiveAlertsForJobs(jobs) {
  const alerts = await JobAlert.find({ isActive: true }).lean();
  if (!alerts.length) return 0;
  const userIds = [...new Set(alerts.map((alert) => String(alert.user)))];
  const users = await User.find({ _id: { $in: userIds } })
    .select("role billing")
    .lean();
  return notifyAlertMatches(filterAlertsForEntitledUsers(alerts, users), jobs);
}
