import { JobAlert } from "../alert.model.js";
import { Notification } from "../../notifications/notification.model.js";
import { User } from "../../users/user.model.js";
import { sendJobAlertEmail } from "../../../services/email.service.js";
import { getBillingAccess } from "../../billing/billing.service.js";

const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").replace(/\s+/g, " ").trim();
const containsPhrase = (text, phrase) => ` ${normalize(text)} `.includes(` ${normalize(phrase)} `);

export function matchesAlert(alert, job) {
  const criteria = alert.criteria || {};
  const jobText = [job.title, job.company, job.description, ...(job.tags || [])].join(" ");
  if (criteria.title && !containsPhrase(jobText, criteria.title)) return false;
  if (criteria.skills?.length && !criteria.skills.some((skill) => containsPhrase(jobText, skill))) return false;
  if (criteria.location && !containsPhrase(job.location, criteria.location)) return false;
  if (criteria.remoteOnly && job.type !== "remote" && !/remote|worldwide|anywhere/i.test(job.location || "")) return false;
  if (criteria.employmentType && normalize(job.employmentType) !== normalize(criteria.employmentType)) return false;
  return true;
}

export async function notifyAlertMatches(alerts, jobs) {
  if (!alerts.length || !jobs.length) return 0;
  const operations = [];
  const emailMatches = [];
  for (const alert of alerts) {
    let matches = 0;
    const matchedJobs = [];
    for (const job of jobs) {
      if (!matchesAlert(alert, job)) continue;
      matchedJobs.push(job);
      operations.push({
        updateOne: {
          filter: { notificationKey: `alert:${alert._id}:job:${job._id}` },
          update: { $setOnInsert: {
            user: alert.user,
            job: job._id,
            type: "job_match",
            title: `New match: ${job.title}`,
            message: `${job.company} · ${job.location || "Location not specified"} matches your “${alert.name}” alert.`,
            actionUrl: job.url,
            notificationKey: `alert:${alert._id}:job:${job._id}`,
            metadata: { alertId: String(alert._id), alertName: alert.name },
          } },
          upsert: true,
        },
      });
      matches += 1;
      if (matches >= 10) break;
    }
    if (alert.emailEnabled && matchedJobs.length) emailMatches.push({ alert, jobs: matchedJobs });
  }
  if (operations.length) await Notification.bulkWrite(operations, { ordered: false });
  for (const { alert, jobs: matchedJobs } of emailMatches) {
    try {
      const user = await User.findById(alert.user).select("email").lean();
      if (user?.email) await sendJobAlertEmail({ to: user.email, alertName: alert.name, jobs: matchedJobs });
    } catch (error) {
      console.error("Could not send a job alert email:", error.name || "Error");
    }
  }
  return operations.length;
}

export function filterAlertsForEntitledUsers(alerts, users, now = new Date()) {
  const entitledUserIds = new Set(
    users.filter((user) => getBillingAccess(user, now).hasJobAccess).map((user) => String(user._id))
  );
  return alerts.filter((alert) => entitledUserIds.has(String(alert.user)));
}

export async function notifyActiveAlertsForJobs(jobs) {
  const alerts = await JobAlert.find({ isActive: true }).lean();
  if (!alerts.length) return 0;
  const userIds = [...new Set(alerts.map((alert) => String(alert.user)))];
  const users = await User.find({ _id: { $in: userIds } }).select("role billing").lean();
  return notifyAlertMatches(filterAlertsForEntitledUsers(alerts, users), jobs);
}
