import { asyncHandler } from "../../utils/asyncHandler.js";
import { ApiError } from "../../utils/ApiError.js";
import { JobAlert } from "./alert.model.js";

export const listAlerts = asyncHandler(async (req, res) => {
  const alerts = await JobAlert.find({ user: req.user._id }).sort({ createdAt: -1 }).lean();
  res.status(200).json({ success: true, data: { alerts } });
});

export const createAlert = asyncHandler(async (req, res) => {
  const { name, criteria, emailEnabled } = req.body;
  const alert = await JobAlert.create({ user: req.user._id, name, criteria, emailEnabled });
  res.status(201).json({ success: true, data: { alert }, message: "Job alert created." });
});

export const updateAlert = asyncHandler(async (req, res) => {
  const alert = await JobAlert.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { $set: req.body },
    { new: true, runValidators: true }
  );
  if (!alert) throw new ApiError(404, "Job alert not found.");
  res.status(200).json({ success: true, data: { alert }, message: "Job alert updated." });
});

export const deleteAlert = asyncHandler(async (req, res) => {
  const alert = await JobAlert.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!alert) throw new ApiError(404, "Job alert not found.");
  res.status(200).json({ success: true, message: "Job alert deleted." });
});
