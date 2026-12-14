import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { User } from "./user.model.js";
import { extractResumeData } from "../../services/ai.service.js";

export const updateProfile = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const { profile } = req.body;

  if (!profile) {
    throw new ApiError(400, "Profile data is required");
  }

  const updatedUser = await User.findById(userId);

  if (!updatedUser) {
    throw new ApiError(404, "User not found");
  }

  updatedUser.set("profile", { ...(updatedUser.profile?.toObject?.() ?? updatedUser.profile ?? {}), ...profile });
  await updatedUser.save();

  res.status(200).json({
    success: true,
    data: { user: updatedUser.toSafeObject() },
    message: "Profile updated successfully",
  });
});

export const analyzeResume = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, "Resume file is required");
  }

  if (req.file.mimetype !== "application/pdf" || !req.file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
    throw new ApiError(415, "Upload a valid PDF resume.");
  }

  const aiData = await extractResumeData({ data: req.file.buffer.toString("base64"), mimeType: "application/pdf" });

  res.status(200).json({
    success: true,
    data: { aiData },
    message: "Resume analyzed successfully",
  });
});
