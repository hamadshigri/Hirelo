import jwt from "jsonwebtoken";

export const ACCESS_TOKEN_TTL_SECONDS = 24 * 60 * 60;

/**
 * Generate Access Token
 * @param {Object} payload - User data
 * @returns {string} - JWT Token
 */
export const generateAccessToken = (payload) => {
  if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32) {
    throw new Error("JWT_SECRET must contain at least 32 bytes of random data.");
  }

  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
};

/**
 * Generate Refresh Token
 * @param {Object} payload - User data
 * @returns {string} - JWT Token
 */
export const generateRefreshToken = (payload) => {
  if (!process.env.JWT_REFRESH_SECRET) {
    throw new Error("JWT_REFRESH_SECRET is not configured.");
  }

  return jwt.sign(payload, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  });
};
