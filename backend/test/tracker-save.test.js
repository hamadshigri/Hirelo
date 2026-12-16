import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import trackerRoutes from "../src/modules/tracker/tracker.route.js";
import { TrackerEntry } from "../src/modules/tracker/tracker.model.js";
import { User } from "../src/modules/users/user.model.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";

const jwtSecret = "hirelo-tracker-save-test-secret";
const userId = "507f1f77bcf86cd799439011";
const originalFindById = User.findById;
const originalFindOneAndUpdate = TrackerEntry.findOneAndUpdate;
const originalJwtSecret = process.env.JWT_SECRET;
let savedJob;
let server;
let baseUrl;

before(async () => {
  process.env.JWT_SECRET = jwtSecret;
  User.findById = () => ({
    select() {
      return this;
    },
    lean() {
      return Promise.resolve({ role: "user", isActive: true });
    },
  });
  TrackerEntry.findOneAndUpdate = async (_filter, update) => {
    savedJob = update.$set.job;
    return { jobKey: "board:external-1", job: savedJob };
  };

  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use("/api/tracker", trackerRoutes);
  app.use(errorHandler);
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  User.findById = originalFindById;
  TrackerEntry.findOneAndUpdate = originalFindOneAndUpdate;
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("saving a job with a long description stores a bounded snapshot", async () => {
  const response = await fetch(`${baseUrl}/api/tracker/saved`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwt.sign({ userId, role: "user" }, jwtSecret, { expiresIn: "5m" })}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      job: {
        source: "board",
        externalId: "external-1",
        title: "Software Engineer",
        company: "Example Co",
        url: "https://example.com/jobs/1",
        description: "D".repeat(15000),
        summary: "S".repeat(20000),
      },
    }),
  });
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.equal(savedJob.description.length, 12000);
  assert.equal(savedJob.summary, undefined);
});
