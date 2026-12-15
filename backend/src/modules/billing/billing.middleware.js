import { ApiError } from "../../utils/ApiError.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { getBillingAccess, getBillingUser } from "./billing.service.js";

export const requireJobAccess = asyncHandler(async (req, _res, next) => {
  const user = await getBillingUser(req.user._id);
  if (!getBillingAccess(user).hasJobAccess) {
    throw new ApiError(402, "Your trial has ended. Choose a plan to view job listings.");
  }
  next();
});
