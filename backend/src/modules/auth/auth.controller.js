import { User } from "../users/user.model.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { generateAccessToken } from "../../utils/jwt.js";
import { TRIAL_DURATION_MS } from "../billing/billing.service.js";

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
    "Max-Age=900",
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
    billing: {
      trialStartedAt,
      trialEndsAt: new Date(trialStartedAt.getTime() + TRIAL_DURATION_MS),
      subscriptionStatus: "none",
    },
  });
  await user.setPassword(password);
  await user.save();

  res.status(201).json({ success: true, message: "User registered successfully" });
});

export const login = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase().trim();
  const { password } = req.body;
  const user = await User.findOne({ email }).select("+passwordHash");

  if (!user || !user.isActive || !(await user.verifyPassword(password))) {
    throw new ApiError(401, "Invalid credentials");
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
