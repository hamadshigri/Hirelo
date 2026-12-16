import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import { User } from "../src/modules/users/user.model.js";

const originalFetch = globalThis.fetch;
const originalFindOne = User.findOne;
const originalSave = User.prototype.save;
const originalNodeEnv = process.env.NODE_ENV;
const originalMongoUri = process.env.MONGODB_URI;
const originalFrontendUrl = process.env.FRONTEND_URL;
const originalJwtSecret = process.env.JWT_SECRET;
const originalSendGridKey = process.env.SENDGRID_API_KEY;
const originalSendGridFrom = process.env.SENDGRID_FROM_EMAIL;
const testEmail = "auth-flow@example.com";
const testPassword = "InitialPass123!";
let app;
let server;
let baseUrl;
let account;
let sentMessages;

function queryFor(value) {
  return {
    select() {
      return this;
    },
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };
}

function actionToken(message) {
  const html = message.content.find((part) => part.type === "text/html").value;
  const link = html.match(/href="([^"]+)"/)?.[1];
  assert.ok(link, "email contains an action link");
  return new URLSearchParams(new URL(link).hash.slice(1)).get("token");
}

before(async () => {
  process.env.NODE_ENV = "test";
  delete process.env.MONGODB_URI;
  process.env.FRONTEND_URL = "https://hirelo-inky.vercel.app";
  process.env.JWT_SECRET = "hirelo-auth-flow-test-secret-with-enough-bytes";
  process.env.SENDGRID_API_KEY = "test-sendgrid-key";
  process.env.SENDGRID_FROM_EMAIL = "verified@example.com";
  account = null;
  sentMessages = [];

  User.findOne = (filter) => {
    if (filter.email) {
      return queryFor(account?.email === filter.email ? account : null);
    }
    if (filter.emailVerificationTokenHash) {
      const matches = account
        && account.emailVerificationTokenHash === filter.emailVerificationTokenHash
        && account.emailVerificationTokenExpiresAt > filter.emailVerificationTokenExpiresAt.$gt;
      return queryFor(matches ? account : null);
    }
    if (filter.passwordResetTokenHash) {
      const matches = account
        && account.passwordResetTokenHash === filter.passwordResetTokenHash
        && account.passwordResetTokenExpiresAt > filter.passwordResetTokenExpiresAt.$gt;
      return queryFor(matches ? account : null);
    }
    return queryFor(null);
  };
  User.prototype.save = async function save() {
    account = this;
    return this;
  };
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith("https://api.sendgrid.com/")) {
      return originalFetch(url, options);
    }
    sentMessages.push(JSON.parse(options.body));
    return { ok: true, status: 202 };
  };

  ({ default: app } = await import("../src/app.js"));
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  User.findOne = originalFindOne;
  User.prototype.save = originalSave;
  globalThis.fetch = originalFetch;
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalMongoUri === undefined) delete process.env.MONGODB_URI;
  else process.env.MONGODB_URI = originalMongoUri;
  if (originalFrontendUrl === undefined) delete process.env.FRONTEND_URL;
  else process.env.FRONTEND_URL = originalFrontendUrl;
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
  if (originalSendGridKey === undefined) delete process.env.SENDGRID_API_KEY;
  else process.env.SENDGRID_API_KEY = originalSendGridKey;
  if (originalSendGridFrom === undefined) delete process.env.SENDGRID_FROM_EMAIL;
  else process.env.SENDGRID_FROM_EMAIL = originalSendGridFrom;
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("new accounts must verify email and can reset a password using a single-use link", async () => {
  const headers = { "Content-Type": "application/json" };
  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  assert.equal(registration.status, 201);
  assert.equal(account.emailVerified, false);
  const safeUser = account.toSafeObject();
  assert.equal(Object.hasOwn(safeUser, "emailVerificationTokenHash"), false);
  assert.equal(Object.hasOwn(safeUser, "passwordResetTokenHash"), false);
  assert.equal(sentMessages.length, 1);
  assert.match(sentMessages[0].content.find((part) => part.type === "text/html").value, /verify-email#token=/);

  const verificationToken = actionToken(sentMessages[0]);
  assert.equal(verificationToken.length, 64);
  assert.notEqual(account.emailVerificationTokenHash, verificationToken);

  const blockedLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  assert.equal(blockedLogin.status, 403);

  const verification = await fetch(`${baseUrl}/api/auth/verify-email`, {
    method: "POST",
    headers,
    body: JSON.stringify({ token: verificationToken }),
  });
  assert.equal(verification.status, 200);
  assert.equal(account.emailVerified, true);
  assert.equal(account.emailVerificationTokenHash, undefined);

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  assert.equal(login.status, 200);
  const accessCookie = login.headers.get("set-cookie");
  assert.match(accessCookie, /Max-Age=86400/);
  const accessToken = decodeURIComponent(accessCookie.match(/hirelo_access=([^;]+)/)[1]);
  const decodedAccessToken = jwt.decode(accessToken);
  assert.equal(decodedAccessToken.exp - decodedAccessToken.iat, 24 * 60 * 60);

  const resetRequest = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email: testEmail }),
  });
  assert.equal(resetRequest.status, 200);
  assert.match((await resetRequest.json()).message, /If an account exists/);
  assert.equal(sentMessages.length, 2);

  const resetToken = actionToken(sentMessages[1]);
  assert.match(sentMessages[1].content.find((part) => part.type === "text/html").value, /reset-password#token=/);
  assert.notEqual(account.passwordResetTokenHash, resetToken);

  const reset = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: "POST",
    headers,
    body: JSON.stringify({ token: resetToken, password: "ChangedPass456!" }),
  });
  assert.equal(reset.status, 200);
  assert.equal(account.passwordResetTokenHash, undefined);

  const replay = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: "POST",
    headers,
    body: JSON.stringify({ token: resetToken, password: "AnotherPass789!" }),
  });
  assert.equal(replay.status, 400);

  const newPasswordLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email: testEmail, password: "ChangedPass456!" }),
  });
  assert.equal(newPasswordLogin.status, 200);
});

test("legacy user records default to verified so existing accounts remain usable", () => {
  const legacyUser = new User({ email: "legacy@example.com", passwordHash: "existing-hash" });
  assert.equal(legacyUser.emailVerified, true);
});
