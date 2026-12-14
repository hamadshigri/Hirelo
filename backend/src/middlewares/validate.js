import { ApiError } from "../utils/ApiError.js";

/**
 * Zod validation middleware
 * @param {ZodSchema} schema - Zod validation schema
 */
export const validate = (schema) => (req, res, next) => {
  try {
    schema.parse({
      body: req.body,
      query: req.query,
      params: req.params,
    });
    next();
  } catch (err) {
    const issues = err.issues ?? err.errors ?? [];
    const safeIssues = issues.map(({ code, message, path }) => ({
      code,
      message,
      path: Array.isArray(path) ? path.map(String) : [],
    }));
    const errorMessage = safeIssues.map((issue) => issue.message).join(", ");
    next(new ApiError(400, errorMessage || "Invalid request data", safeIssues));
  }
};
