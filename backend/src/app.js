import cors from "cors";
import express from "express";
import helmet from "helmet";
import { connectDatabase, getDatabaseStatus } from "./config/database.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import authRoutes from "./modules/auth/auth.route.js";
import userRoutes from "./modules/users/user.route.js";
import jobRoutes from "./modules/jobs/job.route.js";
import notificationRoutes from "./modules/notifications/notification.route.js";
import trackerRoutes from "./modules/tracker/tracker.route.js";
import alertRoutes from "./modules/alerts/alert.route.js";
import adminRoutes from "./modules/admin/admin.route.js";
import billingRoutes from "./modules/billing/billing.route.js";
import { ApiError } from "./utils/ApiError.js";

const app = express();
const isProduction = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
const frontendUrlSetting = process.env.FRONTEND_URL ?? (isProduction ? "" : "http://localhost:3000");
if (isProduction && !frontendUrlSetting) throw new Error("FRONTEND_URL must be configured for production.");
const allowedOrigins = frontendUrlSetting
  .split(",")
  .map((origin) => origin.trim());
for (const origin of allowedOrigins) {
  const parsed = new URL(origin);
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin || (isProduction && parsed.protocol !== "https:")) {
    throw new Error("FRONTEND_URL must contain comma-separated origins (HTTPS in production), without paths.");
  }
}
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 5) {
  throw new Error("TRUST_PROXY_HOPS must be an integer from 0 to 5.");
}

app.disable("x-powered-by");
app.set("trust proxy", trustProxyHops);
app.use(helmet());
app.use((req, _res, next) => {
  const origin = req.get("origin");
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && origin && !allowedOrigins.includes(origin)) {
    return next(new ApiError(403, "Request origin is not allowed."));
  }
  next();
});
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS."));
  },
  credentials: true,
}));
app.use("/api/billing/webhook", express.raw({ type: "application/json", limit: "1mb" }));
app.use(express.json({ limit: "1mb" }));

// Vercel can invoke src/app.js directly, so connect lazily before database-backed routes.
app.use("/api", async (req, _res, next) => {
  // Keep database-free unit tests and intentionally database-free local API starts usable.
  if (!process.env.MONGODB_URI && !isProduction) return next();
  try {
    const connected = await connectDatabase();
    if (!connected) return next(new ApiError(503, "Database is not configured."));
    return next();
  } catch (error) {
    console.error("Database connection unavailable for API request:", error.name || "Error");
    return next(new ApiError(503, "Database is temporarily unavailable. Please try again."));
  }
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/tracker", trackerRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/billing", billingRoutes);
app.use("/api/admin", adminRoutes);
app.get("/api/health", (_request, response) => {
  response.json({ data: {
    status: "ok",
    service: "hirelo-api",
    database: getDatabaseStatus(),
    timestamp: new Date().toISOString(),
  } });
});

app.use((req, _res, next) => next(new ApiError(404, "API route not found.")));

// Error Handler (must be last)
app.use(errorHandler);

export default app;
