import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Notification } from "../src/modules/notifications/notification.model.js";
import { User } from "../src/modules/users/user.model.js";
import { Job } from "../src/modules/jobs/job.model.js";
import { JobAlert } from "../src/modules/alerts/alert.model.js";
import { assertActiveAlertCapacity, sendDailyAlertDigestsFromSchedule } from "../src/modules/alerts/alert.controller.js";
import { matchesAlert, notifyAlertMatches, sendDailyAlertDigests } from "../src/modules/alerts/services/alertMatching.service.js";

const originalBulkWrite = Notification.bulkWrite;
const originalAlertBulkWrite = JobAlert.bulkWrite;
const originalUserFindById = User.findById;
let bulkWrites;
let alertBulkWrites;

before(() => {
  bulkWrites = [];
  alertBulkWrites = [];
  Notification.bulkWrite = async (operations, options) => {
    bulkWrites.push({ operations, options });
    return { upsertedCount: operations.length };
  };
  JobAlert.bulkWrite = async (operations, options) => {
    alertBulkWrites.push({ operations, options });
    return { modifiedCount: operations.length };
  };
  User.findById = () => {
    throw new Error("Email lookup should not happen when email alerts are disabled.");
  };
});

after(() => {
  Notification.bulkWrite = originalBulkWrite;
  JobAlert.bulkWrite = originalAlertBulkWrite;
  User.findById = originalUserFindById;
});

test("alert filters match supported title, skill, location, remote and employment criteria", () => {
  const alert = {
    criteria: {
      title: "Frontend developer",
      skills: ["React", "TypeScript"],
      location: "Lahore",
      remoteOnly: true,
      employmentType: "full-time",
    },
  };
  const matchingJob = {
    title: "Senior Frontend Developer",
    company: "Example Co",
    description: "Build web interfaces with React.",
    tags: ["TypeScript"],
    location: "Lahore, Pakistan",
    type: "remote",
    employmentType: "full-time",
  };

  assert.equal(matchesAlert(alert, matchingJob), true);
  assert.equal(matchesAlert(alert, { ...matchingJob, type: "on-site" }), false);
  assert.equal(matchesAlert(alert, { ...matchingJob, employmentType: "contract" }), false);
  assert.equal(matchesAlert(alert, { ...matchingJob, location: "Karachi, Pakistan" }), false);
});

test("new matching jobs create deduplicated in-app notifications without sending email by default", async () => {
  const alert = {
    _id: "alert-1",
    user: "user-1",
    name: "Frontend roles",
    emailEnabled: false,
    criteria: { skills: ["React"] },
  };
  const jobs = [
    { _id: "job-1", title: "Frontend Engineer", company: "Example Co", description: "React", location: "Remote", url: "https://example.com/1" },
    { _id: "job-2", title: "Accountant", company: "Other Co", description: "Finance", location: "Lahore", url: "https://example.com/2" },
  ];

  const firstCount = await notifyAlertMatches([alert], jobs);
  const secondCount = await notifyAlertMatches([alert], jobs);

  assert.equal(firstCount, 1);
  assert.equal(secondCount, 1);
  assert.equal(bulkWrites.length, 2);
  assert.equal(alertBulkWrites.length, 0);
  for (const { operations, options } of bulkWrites) {
    assert.equal(options.ordered, false);
    assert.equal(operations.length, 1);
    assert.equal(operations[0].updateOne.filter.notificationKey, "alert:alert-1:job:job-1");
    assert.equal(operations[0].updateOne.update.$setOnInsert.type, "job_match");
    assert.equal(operations[0].updateOne.upsert, true);
  }
});

test("email-enabled matches are queued for a daily digest, not sent during feed sync", async () => {
  const alert = {
    _id: "alert-digest",
    user: "user-1",
    name: "Frontend roles",
    emailEnabled: true,
    criteria: { skills: ["React"] },
  };
  const job = {
    _id: "job-digest",
    title: "Frontend Engineer",
    company: "Example Co",
    description: "React",
    location: "Remote",
    url: "https://example.com/job",
  };

  await notifyAlertMatches([alert], [job]);

  assert.equal(alertBulkWrites.length, 1);
  assert.deepEqual(alertBulkWrites[0].operations[0].updateOne.filter, {
    _id: "alert-digest",
    isActive: true,
    emailEnabled: true,
  });
  assert.deepEqual(
    alertBulkWrites[0].operations[0].updateOne.update.$addToSet.pendingEmailJobs.$each,
    ["job-digest"]
  );
});

test("active alert limit blocks creating or reactivating a fourth alert", async () => {
  const originalCountDocuments = JobAlert.countDocuments;
  const filters = [];
  let activeCount = 2;
  try {
    JobAlert.countDocuments = async (filter) => {
      filters.push(filter);
      return activeCount;
    };
    await assert.doesNotReject(assertActiveAlertCapacity("user-1"));

    activeCount = 3;
    await assert.rejects(assertActiveAlertCapacity("user-1"), /up to 3 active job alerts/);
    await assert.rejects(assertActiveAlertCapacity("user-1", "paused-alert"), /up to 3 active job alerts/);
    assert.deepEqual(filters, [
      { user: "user-1", isActive: true },
      { user: "user-1", isActive: true },
      { user: "user-1", isActive: true, _id: { $ne: "paused-alert" } },
    ]);
  } finally {
    JobAlert.countDocuments = originalCountDocuments;
  }
});

test("daily digest scheduler rejects requests without the cron secret", async () => {
  const originalCronSecret = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  try {
    const error = await new Promise((resolve) => {
      sendDailyAlertDigestsFromSchedule({ get: () => "" }, {}, resolve);
    });
    assert.match(error.message, /Unauthorized scheduled alert digest/);
  } finally {
    if (originalCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalCronSecret;
  }
});

test("daily digest sends at most ten queued active jobs and removes only delivered jobs", async () => {
  const originalAlertFind = JobAlert.find;
  const originalAlertFindOneAndUpdate = JobAlert.findOneAndUpdate;
  const originalAlertUpdateOne = JobAlert.updateOne;
  const originalJobFind = Job.find;
  const originalUserFind = User.find;
  const originalFetch = globalThis.fetch;
  const originalSendGridKey = process.env.SENDGRID_API_KEY;
  const originalSendGridFrom = process.env.SENDGRID_FROM_EMAIL;
  const alert = {
    _id: "alert-digest",
    user: "user-1",
    name: "Frontend roles",
    isActive: true,
    emailEnabled: true,
    pendingEmailJobs: Array.from({ length: 12 }, (_, index) => `job-${index + 1}`),
  };
  const jobs = alert.pendingEmailJobs.map((id) => ({
    _id: id,
    title: `Frontend Engineer ${id}`,
    company: "Example Co",
    location: "Remote",
    url: `https://example.com/${id}`,
    isActive: true,
  }));
  const updates = [];
  const emailRequests = [];
  let claimed = false;
  const query = (value) => ({
    select() { return this; },
    lean: async () => value,
  });

  try {
    process.env.SENDGRID_API_KEY = "test-key";
    process.env.SENDGRID_FROM_EMAIL = "alerts@example.com";
    JobAlert.find = () => query([alert]);
    JobAlert.findOneAndUpdate = (filter) => {
      if (claimed) return query(null);
      claimed = true;
      assert.equal(filter.$and[1].$or[1].emailDigestLastSentAt.$lt.toISOString(), "2026-12-15T19:00:00.000Z");
      return query({ ...alert, emailDigestLeaseUntil: new Date() });
    };
    JobAlert.updateOne = async (filter, update) => { updates.push({ filter, update }); };
    Job.find = () => query(jobs);
    User.find = () => query([{
      _id: "user-1",
      email: "member@example.com",
      role: "user",
      billing: { trialEndsAt: new Date("2026-12-17T00:00:00.000Z"), subscriptionStatus: "none" },
    }]);
    globalThis.fetch = async (_url, options) => {
      emailRequests.push(JSON.parse(options.body));
      return { ok: true, status: 202 };
    };

    const result = await sendDailyAlertDigests(new Date("2026-12-16T08:00:00.000Z"));
    const repeatedResult = await sendDailyAlertDigests(new Date("2026-12-16T08:30:00.000Z"));

    assert.deepEqual(result, { sent: 1, failed: 0, skipped: 0, jobsSent: 10 });
    assert.deepEqual(repeatedResult, { sent: 0, failed: 0, skipped: 1, jobsSent: 0 });
    assert.equal(emailRequests.length, 1);
    assert.equal(emailRequests[0].personalizations[0].subject, "Your daily Hirelo job alert: Frontend roles");
    assert.deepEqual(updates[0].update.$pull.pendingEmailJobs.$in, alert.pendingEmailJobs.slice(0, 10));
    assert.equal(updates[0].update.$set.emailDigestLastSentAt.toISOString(), "2026-12-16T08:00:00.000Z");
    assert.equal(updates[0].update.$unset.emailDigestLeaseUntil, 1);
  } finally {
    JobAlert.find = originalAlertFind;
    JobAlert.findOneAndUpdate = originalAlertFindOneAndUpdate;
    JobAlert.updateOne = originalAlertUpdateOne;
    Job.find = originalJobFind;
    User.find = originalUserFind;
    globalThis.fetch = originalFetch;
    if (originalSendGridKey === undefined) delete process.env.SENDGRID_API_KEY;
    else process.env.SENDGRID_API_KEY = originalSendGridKey;
    if (originalSendGridFrom === undefined) delete process.env.SENDGRID_FROM_EMAIL;
    else process.env.SENDGRID_FROM_EMAIL = originalSendGridFrom;
  }
});
