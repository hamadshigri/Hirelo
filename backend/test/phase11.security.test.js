import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { Job } from "../src/modules/jobs/job.model.js";
import { User } from "../src/modules/users/user.model.js";
import { setAccessCookie } from "../src/modules/auth/auth.controller.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";

const testSecret = "hirelo-phase-eleven-test-secret-that-is-long-enough";
const testUserId = "507f1f77bcf86cd799439011";
const originalJwtSecret = process.env.JWT_SECRET;
const originalFindById = User.findById;
const originalJobFind = Job.find;
let server;
let baseUrl;
let mockedUser = { role: "user", isActive: true };

process.env.JWT_SECRET = testSecret;
User.findById = () => ({
  select() { return this; },
  async lean() { return mockedUser; },
});

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  User.findById = originalFindById;
  Job.find = originalJobFind;
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

function token(role = "user") {
  return jwt.sign({ userId: testUserId, role }, testSecret, { expiresIn: "5m" });
}

test("protected routes require a valid token and use the current database role", async () => {
  const missing = await fetch(`${baseUrl}/api/admin/jobs`);
  assert.equal(missing.status, 401);

  mockedUser = { role: "user", isActive: true };
  const ordinaryUser = await fetch(`${baseUrl}/api/admin/jobs`, { headers: { Authorization: `Bearer ${token("admin")}` } });
  assert.equal(ordinaryUser.status, 403, "a stale admin role in the JWT must not grant access");

  mockedUser = { role: "admin", isActive: false };
  const disabledAdmin = await fetch(`${baseUrl}/api/admin/jobs`, { headers: { Authorization: `Bearer ${token("admin")}` } });
  assert.equal(disabledAdmin.status, 401);

  mockedUser = { role: "admin", isActive: true };
  const malformedCookie = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: "hirelo_access=%E0%A4%A" } });
  assert.equal(malformedCookie.status, 401, "malformed cookie encoding must not become a server error");
});

test("expired trials are blocked from listings while an active trial can browse", async () => {
  const expiredAt = new Date(Date.now() - 60_000);
  let billingUser = {
    _id: testUserId,
    role: "user",
    isActive: true,
    profile: { skills: ["JavaScript"] },
    billing: { trialStartedAt: new Date(expiredAt.getTime() - 3 * 24 * 60 * 60 * 1000), trialEndsAt: expiredAt, subscriptionStatus: "none" },
  };
  User.findById = () => ({
    select() { return this; },
    lean() { return Promise.resolve({ role: billingUser.role, isActive: billingUser.isActive }); },
    then(resolve, reject) { return Promise.resolve(billingUser).then(resolve, reject); },
  });
  Job.find = () => ({
    sort() { return this; },
    limit() { return this; },
    async lean() { return []; },
  });
  const headers = { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" };

  const expiredListing = await fetch(`${baseUrl}/api/jobs/matched`, { headers });
  assert.equal(expiredListing.status, 402);

  const expiredSearch = await fetch(`${baseUrl}/api/jobs/search-worldwide`, {
    method: "POST",
    headers,
    body: JSON.stringify({ query: "developer" }),
  });
  assert.equal(expiredSearch.status, 402);

  billingUser = {
    ...billingUser,
    billing: { ...billingUser.billing, trialEndsAt: new Date(Date.now() + 60_000) },
  };
  const activeTrialListing = await fetch(`${baseUrl}/api/jobs/matched`, { headers });
  assert.equal(activeTrialListing.status, 200);
  assert.deepEqual((await activeTrialListing.json()).data.jobs, []);
});

test("request validation never echoes submitted secret values", async () => {
  const secret = `private-${"x".repeat(80)}`;
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "valid@example.com", password: secret }),
  });
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.equal(JSON.stringify(body).includes(secret), false);
  assert.ok(body.errors.every((issue) => !Object.hasOwn(issue, "input")));
});

test("state-changing requests reject untrusted browser origins and unknown routes are JSON", async () => {
  const blocked = await fetch(`${baseUrl}/api/auth/logout`, { method: "POST", headers: { Origin: "https://attacker.example" } });
  assert.equal(blocked.status, 403);

  const allowed = await fetch(`${baseUrl}/api/auth/logout`, { method: "POST", headers: { Origin: "http://localhost:3000" } });
  assert.equal(allowed.status, 200);
  assert.match(allowed.headers.get("set-cookie"), /HttpOnly/i);

  const missing = await fetch(`${baseUrl}/api/no-such-route`);
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).message, "API route not found.");
});

test("production auth cookies use secure cross-site settings", () => {
  const previousEnvironment = process.env.NODE_ENV;
  const previousVercelEnvironment = process.env.VERCEL_ENV;
  const previousSameSite = process.env.COOKIE_SAME_SITE;
  delete process.env.NODE_ENV;
  process.env.VERCEL_ENV = "production";
  process.env.COOKIE_SAME_SITE = "lax";
  const response = { headers: {}, setHeader(name, value) { this.headers[name] = value; } };
  try {
    setAccessCookie(response, "test-token");
    assert.match(response.headers["Set-Cookie"], /HttpOnly/);
    assert.match(response.headers["Set-Cookie"], /Secure/);
    assert.match(response.headers["Set-Cookie"], /SameSite=None/);
    assert.match(response.headers["Set-Cookie"], /Max-Age=86400/);
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
    if (previousVercelEnvironment === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = previousVercelEnvironment;
    if (previousSameSite === undefined) delete process.env.COOKIE_SAME_SITE;
    else process.env.COOKIE_SAME_SITE = previousSameSite;
  }
});

test("production API errors hide internals and malformed JSON details", async () => {
  const previousEnvironment = process.env.NODE_ENV;
  const originalConsoleError = console.error;
  process.env.NODE_ENV = "production";
  console.error = () => {};
  const errorApp = express();
  errorApp.get("/failure", (_req, _res, next) => next(new Error("database password leaked")));
  errorApp.use(errorHandler);
  const errorServer = errorApp.listen(0);
  await new Promise((resolve) => errorServer.once("listening", resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${errorServer.address().port}/failure`);
    const body = await response.json();
    assert.equal(response.status, 500);
    assert.equal(body.message, "Internal Server Error");
    assert.equal(JSON.stringify(body).includes("database password leaked"), false);
    assert.equal(Object.hasOwn(body, "stack"), false);
  } finally {
    console.error = originalConsoleError;
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
    await new Promise((resolve, reject) => errorServer.close((error) => error ? reject(error) : resolve()));
  }
});

test("invalid resume file types receive a controlled client error", async () => {
  mockedUser = { role: "user", isActive: true };
  const form = new FormData();
  form.append("resume", new Blob(["not a PDF"], { type: "text/plain" }), "resume.txt");
  const response = await fetch(`${baseUrl}/api/users/analyze-resume`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}` },
    body: form,
  });
  const body = await response.json();
  assert.equal(response.status, 415);
  assert.equal(body.message, "Only PDF resumes are supported.");
});

test("AI and JSearch missing-key failures are graceful and do not make network calls", async () => {
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  const previousRapidKey = process.env.RAPID_API_KEY;
  process.env.GEMINI_API_KEY = "";
  process.env.RAPID_API_KEY = "";
  try {
    const ai = await import(`../src/services/ai.service.js?phase11=${Date.now()}`);
    await assert.rejects(ai.extractResumeData({ data: "", mimeType: "application/pdf" }), {
      statusCode: 503,
      message: "Resume analysis is not configured on the server.",
    });

    const { searchWorldwideJobs } = await import("../src/services/jobSearch.service.js");
    const result = await searchWorldwideJobs({ query: "software developer", location: "Pakistan" });
    assert.deepEqual(result.jobs, []);
    assert.equal(result.sources[0].status, "unavailable");
    assert.match(result.sources[0].reason, /RAPID_API_KEY/);
  } finally {
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGeminiKey;
    if (previousRapidKey === undefined) delete process.env.RAPID_API_KEY;
    else process.env.RAPID_API_KEY = previousRapidKey;
  }
});

test("resume analysis retries one transient Gemini server error", async () => {
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  const previousGeminiModel = process.env.GEMINI_MODEL;
  const originalFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "gemini-3.8-flash";
  let requestCount = 0;
  globalThis.fetch = async () => {
    requestCount += 1;
    if (requestCount === 1) {
      return new Response(JSON.stringify({
        error: { code: 503, message: "Temporary provider outage", status: "UNAVAILABLE" },
      }), {
        status: 503,
        statusText: "Service Unavailable",
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({
      candidates: [{
        content: { parts: [{ text: JSON.stringify({ fullName: "Test Candidate" }) }], role: "model" },
        finishReason: "STOP",
        index: 0,
      }],
      modelVersion: "gemini-3.8-flash",
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const ai = await import(`../src/services/ai.service.js?retry=${Date.now()}`);
    const result = await ai.extractResumeData({ data: Buffer.from("%PDF-1.7").toString("base64"), mimeType: "application/pdf" });
    assert.equal(result.fullName, "Test Candidate");
    assert.equal(requestCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGeminiKey;
    if (previousGeminiModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousGeminiModel;
  }
});

test("resume analysis reports when Gemini cannot return readable PDF content", async () => {
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  const previousGeminiModel = process.env.GEMINI_MODEL;
  const originalFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "gemini-3.8-flash";
  globalThis.fetch = async () => new Response(JSON.stringify({
    candidates: [{
      content: { parts: [], role: "model" },
      finishReason: "OTHER",
      index: 0,
    }],
    modelVersion: "gemini-3.8-flash",
  }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const ai = await import(`../src/services/ai.service.js?empty-response=${Date.now()}`);
    await assert.rejects(
      ai.extractResumeData({ data: Buffer.from("%PDF-1.7").toString("base64"), mimeType: "application/pdf" }),
      {
        statusCode: 422,
        message: "The PDF was received, but the AI could not read its contents. Try a text-based PDF or export the document again.",
      }
    );
  } finally {
    console.error = originalConsoleError;
    globalThis.fetch = originalFetch;
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGeminiKey;
    if (previousGeminiModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousGeminiModel;
  }
});

test("resume analysis normalizes common nullable and string-valued profile fields", async () => {
  const previousGeminiKey = process.env.GEMINI_API_KEY;
  const previousGeminiModel = process.env.GEMINI_MODEL;
  const originalFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "gemini-3.8-flash";
  globalThis.fetch = async () => new Response(JSON.stringify({
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            fullName: "  Test Candidate  ",
            yearsExperience: "5 years",
            skills: ["React", null, "Node.js"],
            workExperience: [{ company: "Example Co", title: "Engineer", responsibilities: null }],
            educationHistory: [{ degree: "BS", institution: "Example University", graduationYear: "2020" }],
          }),
        }],
        role: "model",
      },
      finishReason: "STOP",
      index: 0,
    }],
    modelVersion: "gemini-3.8-flash",
  }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

  try {
    const ai = await import(`../src/services/ai.service.js?normalized=${Date.now()}`);
    const result = await ai.extractResumeData({ data: Buffer.from("%PDF-1.7").toString("base64"), mimeType: "application/pdf" });
    assert.equal(result.fullName, "Test Candidate");
    assert.equal(result.yearsExperience, 5);
    assert.deepEqual(result.skills, ["React", "Node.js"]);
    assert.deepEqual(result.workExperience, [{ company: "Example Co", title: "Engineer" }]);
    assert.deepEqual(result.educationHistory, [{ degree: "BS", institution: "Example University", graduationYear: 2020 }]);
  } finally {
    globalThis.fetch = originalFetch;
    if (previousGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousGeminiKey;
    if (previousGeminiModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = previousGeminiModel;
  }
});
