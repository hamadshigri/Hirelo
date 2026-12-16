import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import usersRouter from "../src/modules/users/user.route.js";
import { User } from "../src/modules/users/user.model.js";
import { TrackerEntry } from "../src/modules/tracker/tracker.model.js";
import { JobAlert } from "../src/modules/alerts/alert.model.js";
import { Notification } from "../src/modules/notifications/notification.model.js";
import { JobReport } from "../src/modules/jobs/jobReport.model.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";

const jwtSecret = "hirelo-account-management-test-secret";
const userId = "507f1f77bcf86cd799439011";
const originalFindById = User.findById;
const originalUserDeleteOne = User.deleteOne;
const originalTrackerFind = TrackerEntry.find;
const originalTrackerDeleteMany = TrackerEntry.deleteMany;
const originalAlertFind = JobAlert.find;
const originalAlertDeleteMany = JobAlert.deleteMany;
const originalNotificationFind = Notification.find;
const originalNotificationDeleteMany = Notification.deleteMany;
const originalJobReportFind = JobReport.find;
const originalJobReportDeleteMany = JobReport.deleteMany;
const originalStartSession = mongoose.startSession;
const originalJwtSecret = process.env.JWT_SECRET;
let account;
let deleteCounts;
let server;
let baseUrl;

function query(value) {
  return {
    sort() {
      return this;
    },
    lean() {
      return Promise.resolve(value);
    },
  };
}

function authToken() {
  return jwt.sign({ userId, role: "user" }, jwtSecret, { expiresIn: "5m" });
}

before(async () => {
  process.env.JWT_SECRET = jwtSecret;
  account = {
    _id: userId,
    email: "account@example.com",
    emailVerified: true,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    passwordHash: "must-not-be-exported",
    profile: { fullName: "Test User", skills: ["JavaScript"] },
    billing: {
      stripeCustomerId: "must-not-be-exported",
      stripeSubscriptionId: "must-not-be-exported",
      plan: "monthly",
      subscriptionStatus: "active",
      currentPeriodEnd: new Date("2027-01-01T00:00:00.000Z"),
    },
    verifyPassword: async (password) => password === "CorrectPassword123!",
  };
  deleteCounts = { tracker: 0, alerts: 0, notifications: 0, reports: 0, user: 0, sessions: 0 };

  User.findById = () => {
    let projection;
    return {
      select(fields) {
        projection = fields;
        return this;
      },
      lean() {
        return Promise.resolve(projection === "role isActive" ? { role: "user", isActive: true } : account);
      },
      then(resolve, reject) {
        return Promise.resolve(account).then(resolve, reject);
      },
    };
  };
  User.deleteOne = async () => {
    deleteCounts.user += 1;
    return { deletedCount: 1 };
  };
  TrackerEntry.find = () => query([{ jobKey: "board:1", status: "applied", notes: "Followed up" }]);
  TrackerEntry.deleteMany = async () => {
    deleteCounts.tracker += 1;
  };
  JobAlert.find = () => query([{ name: "Frontend roles", isActive: true }]);
  JobAlert.deleteMany = async () => {
    deleteCounts.alerts += 1;
  };
  Notification.find = () => query([{ title: "New job match", read: false }]);
  Notification.deleteMany = async () => {
    deleteCounts.notifications += 1;
  };
  JobReport.find = () => ({
    ...query([{ reason: "expired", status: "pending" }]),
    populate() {
      return this;
    },
  });
  JobReport.deleteMany = async () => {
    deleteCounts.reports += 1;
  };
  mongoose.startSession = async () => ({
    withTransaction: async (callback) => {
      deleteCounts.sessions += 1;
      return callback();
    },
    endSession: async () => {},
  });

  const app = express();
  app.use(express.json());
  app.use("/api/users", usersRouter);
  app.use(errorHandler);
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  User.findById = originalFindById;
  User.deleteOne = originalUserDeleteOne;
  TrackerEntry.find = originalTrackerFind;
  TrackerEntry.deleteMany = originalTrackerDeleteMany;
  JobAlert.find = originalAlertFind;
  JobAlert.deleteMany = originalAlertDeleteMany;
  Notification.find = originalNotificationFind;
  Notification.deleteMany = originalNotificationDeleteMany;
  JobReport.find = originalJobReportFind;
  JobReport.deleteMany = originalJobReportDeleteMany;
  mongoose.startSession = originalStartSession;
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("data export includes account data but excludes credentials and Stripe identifiers", async () => {
  const response = await fetch(`${baseUrl}/api/users/data-export`, {
    headers: { Authorization: `Bearer ${authToken()}` },
  });
  const exportData = await response.json();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition"), /attachment; filename="hirelo-data-/);
  assert.equal(exportData.account.email, account.email);
  assert.deepEqual(exportData.profile, account.profile);
  assert.equal(exportData.savedJobsAndApplications[0].status, "applied");
  assert.equal(exportData.jobAlerts[0].name, "Frontend roles");
  assert.equal(exportData.notifications[0].title, "New job match");
  assert.equal(exportData.jobReports[0].reason, "expired");
  assert.equal(exportData.subscription.plan, "monthly");
  assert.equal(JSON.stringify(exportData).includes("must-not-be-exported"), false);
  assert.equal(JSON.stringify(exportData).includes("passwordHash"), false);
});

test("account deletion checks the current password and removes owned data transactionally", async () => {
  account.billing = { plan: "monthly", subscriptionStatus: "active" };
  const wrongPassword = await fetch(`${baseUrl}/api/users/account`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${authToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "WrongPassword123!", confirmation: "DELETE" }),
  });
  assert.equal(wrongPassword.status, 400);
  assert.equal(deleteCounts.sessions, 0);

  const response = await fetch(`${baseUrl}/api/users/account`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${authToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword: "CorrectPassword123!", confirmation: "DELETE" }),
  });
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.match(response.headers.get("set-cookie"), /Max-Age=0/);
  assert.deepEqual(deleteCounts, { tracker: 1, alerts: 1, notifications: 1, reports: 1, user: 1, sessions: 1 });
});
