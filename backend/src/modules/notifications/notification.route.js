import express from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { authenticate } from "../../middlewares/auth.js";
import { requireJobAccess } from "../billing/billing.middleware.js";
import { Notification } from "../notifications/notification.model.js";
import { markAsRead, deleteNotification } from "./notification.controller.js";
import { validate } from "../../middlewares/validate.js";
import { z } from "zod";

const router = express.Router();
const idRequest = z.object({ params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }) });

// GET /api/notifications - Get all notifications for authenticated user
router.get("/", authenticate, requireJobAccess, asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .lean();
  res.status(200).json({
    success: true,
    data: notifications,
  });
}));

// GET /api/notifications/unread - Get unread notifications count
router.get("/unread/count", authenticate, requireJobAccess, asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments({
    user: req.user._id,
    read: false,
  });
  res.status(200).json({
    success: true,
    data: { unreadCount: count },
  });
}));

// PATCH /api/notifications/:id/read - Mark notification as read
router.patch("/:id/read", authenticate, validate(idRequest), markAsRead);

// DELETE /api/notifications/:id - Delete notification
router.delete("/:id", authenticate, validate(idRequest), deleteNotification);

export default router;
