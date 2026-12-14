import jwt from "jsonwebtoken";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { User } from "../modules/users/user.model.js";

/**
 * Authentication middleware to verify JWT
 */
export const authenticate = asyncHandler(async (req, res, next) => {
  const cookieToken = req.headers.cookie
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("hirelo_access="))
    ?.slice("hirelo_access=".length);
  const bearerToken = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  let token = bearerToken;
  if (cookieToken) {
    try {
      token = decodeURIComponent(cookieToken);
    } catch {
      throw new ApiError(401, "Invalid or expired token");
    }
  }

  if (!token) {
    throw new ApiError(401, "Authentication required");
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }

  const user = await User.findById(decoded.userId).select("role isActive").lean();
  if (!user || user.isActive === false) throw new ApiError(401, "This account is unavailable.");
  req.user = { _id: decoded.userId, role: user.role };
  req.userId = decoded.userId;
  next();
});

export const requireAdmin = (req, _res, next) => {
  if (req.user?.role !== "admin") return next(new ApiError(403, "Administrator access required"));
  next();
};
