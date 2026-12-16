import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Notification } from "../src/modules/notifications/notification.model.js";
import { User } from "../src/modules/users/user.model.js";
import { matchesAlert, notifyAlertMatches } from "../src/modules/alerts/services/alertMatching.service.js";

const originalBulkWrite = Notification.bulkWrite;
const originalUserFindById = User.findById;
let bulkWrites;

before(() => {
  bulkWrites = [];
  Notification.bulkWrite = async (operations, options) => {
    bulkWrites.push({ operations, options });
    return { upsertedCount: operations.length };
  };
  User.findById = () => {
    throw new Error("Email lookup should not happen when email alerts are disabled.");
  };
});

after(() => {
  Notification.bulkWrite = originalBulkWrite;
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
  for (const { operations, options } of bulkWrites) {
    assert.equal(options.ordered, false);
    assert.equal(operations.length, 1);
    assert.equal(operations[0].updateOne.filter.notificationKey, "alert:alert-1:job:job-1");
    assert.equal(operations[0].updateOne.update.$setOnInsert.type, "job_match");
    assert.equal(operations[0].updateOne.upsert, true);
  }
});
