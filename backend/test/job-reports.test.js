import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import jobsRouter from "../src/modules/jobs/job.route.js";
import { Job } from "../src/modules/jobs/job.model.js";
import { JobReport } from "../src/modules/jobs/jobReport.model.js";
import { User } from "../src/modules/users/user.model.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";

const jwtSecret = "hirelo-job-reports-test-secret";
const userId = "507f1f77bcf86cd799439011";
const jobId = "607f1f77bcf86cd799439012";
const originalUserFindById = User.findById;
const originalJobFindOne = Job.findOne;
const originalReportCreate = JobReport.create;
const originalJwtSecret = process.env.JWT_SECRET;
let createdReports;
let reportError;
let jobIsActive;
let server;
let baseUrl;

function token() {
  return jwt.sign({ userId, role: "user" }, jwtSecret, { expiresIn: "5m" });
}

before(async () => {
  process.env.JWT_SECRET = jwtSecret;
  createdReports = [];
  reportError = null;
  jobIsActive = true;
  User.findById = () => {
    let authQuery = false;
    return {
      select() {
        authQuery = true;
        return this;
      },
      lean() {
        return Promise.resolve(authQuery
          ? { role: "user", isActive: true }
          : {
            _id: userId,
            role: "user",
            isActive: true,
            billing: { trialStartedAt: new Date(), trialEndsAt: new Date(Date.now() + 60_000), subscriptionStatus: "none" },
          });
      },
      then(resolve, reject) {
        return Promise.resolve({
          _id: userId,
          role: "user",
          isActive: true,
          billing: { trialStartedAt: new Date(), trialEndsAt: new Date(Date.now() + 60_000), subscriptionStatus: "none" },
        }).then(resolve, reject);
      },
    };
  };
  Job.findOne = () => ({
    select() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(jobIsActive ? { _id: jobId } : null).then(resolve, reject);
    },
  });
  JobReport.create = async (report) => {
    if (reportError) throw reportError;
    createdReports.push(report);
    return report;
  };

  const app = express();
  app.use(express.json());
  app.use("/api/jobs", jobsRouter);
  app.use(errorHandler);
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  User.findById = originalUserFindById;
  Job.findOne = originalJobFindOne;
  JobReport.create = originalReportCreate;
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("authenticated user can report an active listing with a supported reason", async () => {
  const response = await fetch(`${baseUrl}/api/jobs/reports`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ jobId, reason: "expired", details: "The employer says the role has been filled." }),
  });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(result.success, true);
  assert.equal(createdReports.length, 1);
  assert.equal(String(createdReports[0].job), jobId);
  assert.equal(String(createdReports[0].user), userId);
  assert.equal(createdReports[0].reason, "expired");
  assert.equal(createdReports[0].details, "The employer says the role has been filled.");
});

test("a user cannot report the same listing twice", async () => {
  reportError = { code: 11000 };
  const response = await fetch(`${baseUrl}/api/jobs/reports`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ jobId, reason: "broken_link" }),
  });
  const result = await response.json();

  assert.equal(response.status, 409);
  assert.equal(result.message, "You have already reported this listing.");
  reportError = null;
});

test("reporting rejects invalid reasons and listings that are no longer active", async () => {
  const invalidReason = await fetch(`${baseUrl}/api/jobs/reports`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ jobId, reason: "not-real" }),
  });
  assert.equal(invalidReason.status, 400);

  jobIsActive = false;
  const inactiveJob = await fetch(`${baseUrl}/api/jobs/reports`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ jobId, reason: "expired" }),
  });
  assert.equal(inactiveJob.status, 404);
  jobIsActive = true;
});
