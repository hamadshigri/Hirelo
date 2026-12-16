import { createHash, randomBytes } from "node:crypto";
import { User } from "../users/user.model.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { ACCESS_TOKEN_TTL_SECONDS, generateAccessToken } from "../../utils/jwt.js";
import { TRIAL_DURATION_MS } from "../billing/billing.service.js";
import { sendTransactionalEmail } from "../../services/email.service.js";

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

function createActionToken() {
  const token = randomBytes(32).toString("hex");
  return {
    token,
    hash: createHash("sha256").update(token).digest("hex"),
  };
}

function actionUrl(path, token) {
  const frontendOrigin = (process.env.FRONTEND_URL || "http://localhost:3000").split(",")[0].trim();
  const url = new URL(path, frontendOrigin);
  url.hash = `token=${token}`;
  return url.toString();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[character]));
}

async function sendVerificationEmail(user, token) {
  const url = actionUrl("/verify-email", token);
  await sendTransactionalEmail({
    to: user.email,
    subject: "Verify your Hirelo email",
    text: `Verify your email address to activate your Hirelo account: ${url}\n\nThis link expires in 24 hours.`,
    html: `<p>Verify your email address to activate your Hirelo account.</p><p><a href="${escapeHtml(url)}">Verify email</a></p><p>This link expires in 24 hours.</p>`,
  });
}

function authCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
  // The deployed frontend and API use separate Vercel origins, so production auth cookies must be cross-site.
  const sameSite = isProduction ? "none" : (process.env.COOKIE_SAME_SITE || "lax");
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite,
    path: "/",
  };
}

export function setAccessCookie(res, token) {
  const options = authCookieOptions();
  const parts = [
    `hirelo_access=${encodeURIComponent(token)}`,
    `Path=${options.path}`,
    "HttpOnly",
    `Max-Age=${ACCESS_TOKEN_TTL_SECONDS}`,
    `SameSite=${options.sameSite[0].toUpperCase()}${options.sameSite.slice(1)}`,
  ];
  if (options.secure) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearAccessCookie(res) {
  const options = authCookieOptions();
  const parts = [
    "hirelo_access=",
    `Path=${options.path}`,
    "HttpOnly",
    "Max-Age=0",
    `SameSite=${options.sameSite[0].toUpperCase()}${options.sameSite.slice(1)}`,
  ];
  if (options.secure) parts.push("Secure");
  res.setHeader("Set-Cookie", parts.join("; "));
}

export const register = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase().trim();
  const { password } = req.body;

  if (await User.findOne({ email })) {
    throw new ApiError(400, "User already exists");
  }

  const trialStartedAt = new Date();
  const user = new User({
    email,
    emailVerified: false,
    billing: {
      trialStartedAt,
      trialEndsAt: new Date(trialStartedAt.getTime() + TRIAL_DURATION_MS),
      subscriptionStatus: "none",
    },
  });
  const verificationToken = createActionToken();
  user.emailVerificationTokenHash = verificationToken.hash;
  user.emailVerificationTokenExpiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);
  await user.setPassword(password);
  await user.save();
  await sendVerificationEmail(user, verificationToken.token);

  res.status(201).json({ success: true, message: "Check your email to verify your account." });
});

export const login = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase().trim();
  const { password } = req.body;
  const user = await User.findOne({ email }).select("+passwordHash");

  if (!user || !user.isActive || !(await user.verifyPassword(password))) {
    throw new ApiError(401, "Invalid credentials");
  }
  if (user.emailVerified === false) {
    throw new ApiError(403, "Please verify your email before signing in.");
  }

  const accessToken = generateAccessToken({ userId: user._id, role: user.role });
  setAccessCookie(res, accessToken);

  res.json({ success: true, data: { user: user.toSafeObject() } });
});

export const logout = asyncHandler(async (_req, res) => {
  clearAccessCookie(res);
  res.status(200).json({ success: true, message: "Signed out successfully" });
});

export const getCurrentUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user || !user.isActive) throw new ApiError(401, "Account is unavailable");
  res.status(200).json({ success: true, data: { user: user.toSafeObject() } });
});

export const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("+passwordHash");
  if (!user || !user.isActive) throw new ApiError(401, "Account is unavailable");

  const { currentPassword, newPassword } = req.body;
  if (!(await user.verifyPassword(currentPassword))) {
    throw new ApiError(400, "Current password is incorrect");
  }

  await user.setPassword(newPassword);
  await user.save();

  const accessToken = generateAccessToken({ userId: user._id, role: user.role });
  setAccessCookie(res, accessToken);
  res.status(200).json({ success: true, message: "Password updated successfully" });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const tokenHash = createHash("sha256").update(req.body.token).digest("hex");
  const user = await User.findOne({
    emailVerificationTokenHash: tokenHash,
    emailVerificationTokenExpiresAt: { $gt: new Date() },
  }).select("+emailVerificationTokenHash +emailVerificationTokenExpiresAt");

  if (!user || !user.isActive) {
    throw new ApiError(400, "This verification link is invalid or has expired.");
  }

  user.emailVerified = true;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationTokenExpiresAt = undefined;
  await user.save();
  res.status(200).json({ success: true, message: "Email verified. You can now sign in." });
});

export const resendVerificationEmail = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase().trim();
  const user = await User.findOne({ email });

  if (user?.isActive && user.emailVerified === false) {
    const verificationToken = createActionToken();
    user.emailVerificationTokenHash = verificationToken.hash;
    user.emailVerificationTokenExpiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);
    await user.save();
    await sendVerificationEmail(user, verificationToken.token);
  }

  res.status(200).json({ success: true, message: "If the account needs verification, a link will be sent to that email." });
});

export const requestPasswordReset = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase().trim();
  const user = await User.findOne({ email });

  if (user?.isActive) {
    const resetToken = createActionToken();
    user.passwordResetTokenHash = resetToken.hash;
    user.passwordResetTokenExpiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
    await user.save();

    const url = actionUrl("/reset-password", resetToken.token);
    await sendTransactionalEmail({
      to: user.email,
      subject: "Reset your Hirelo password",
      text: `Use this link to reset your Hirelo password: ${url}\n\nThis link expires in one hour. If you did not request a reset, you can ignore this email.`,
      html: `<p>Use this link to reset your Hirelo password.</p><p><a href="${escapeHtml(url)}">Reset password</a></p><p>This link expires in one hour. If you did not request a reset, you can ignore this email.</p>`,
    });
  }

  res.status(200).json({ success: true, message: "If an account exists for that email, a password reset link will be sent." });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const tokenHash = createHash("sha256").update(req.body.token).digest("hex");
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetTokenExpiresAt: { $gt: new Date() },
  }).select("+passwordResetTokenHash +passwordResetTokenExpiresAt +passwordHash");

  if (!user || !user.isActive) {
    throw new ApiError(400, "This password reset link is invalid or has expired.");
  }

  await user.setPassword(req.body.password);
  user.emailVerified = true;
  user.passwordResetTokenHash = undefined;
  user.passwordResetTokenExpiresAt = undefined;
  user.emailVerificationTokenHash = undefined;
  user.emailVerificationTokenExpiresAt = undefined;
  await user.save();
  res.status(200).json({ success: true, message: "Password reset successfully. You can now sign in." });
});
