import { ApiError } from "../utils/ApiError.js";

/**
 * Centralized error handling middleware
 */
export const errorHandler = (err, req, res, next) => {
  let error = err;

  if (error?.type === "entity.parse.failed") {
    error = new ApiError(400, "Invalid JSON request body.");
  }

  if (!(error instanceof ApiError)) {
    const statusCode = error.statusCode || 500;
    const isProduction = process.env.NODE_ENV === "production";
    const message = isProduction && statusCode >= 500 ? "Internal Server Error" : error.message || "Internal Server Error";
    error = new ApiError(statusCode, message, isProduction ? [] : err?.errors || [], err.stack);
    if (statusCode >= 500) console.error("API request failed", { method: req.method, path: req.path, statusCode, name: err.name });
  }

  const response = {
    ...error,
    message: error.message,
    ...(process.env.NODE_ENV !== "production" ? { stack: error.stack } : {}),
  };

  res.status(error.statusCode).json(response);
};
