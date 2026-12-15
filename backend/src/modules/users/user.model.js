import mongoose from "mongoose";
import { hashPassword, comparePassword } from "../../utils/password.js";

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    emailVerified: {
      type: Boolean,
      default: true,
    },
    emailVerificationTokenHash: {
      type: String,
      index: true,
      select: false,
    },
    emailVerificationTokenExpiresAt: {
      type: Date,
      select: false,
    },
    passwordResetTokenHash: {
      type: String,
      index: true,
      select: false,
    },
    passwordResetTokenExpiresAt: {
      type: Date,
      select: false,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
      index: true,
    },
    profile: {
      fullName: String,
      phone: String,
      country: String,
      city: String,
      linkedinUrl: String,
      githubUrl: String,
      portfolioUrl: String,
      title: String,
      desiredTitles: [String],
      yearsExperience: Number,
      careerLevel: String,
      employmentStatus: String,
      skills: [String],
      softSkills: [String],
      programmingLanguages: [String],
      frameworks: [String],
      tools: [String],
      education: String,
      educationHistory: [{ degree: String, fieldOfStudy: String, institution: String, graduationYear: Number }],
      workExperience: [{ company: String, title: String, employmentType: String, startDate: String, endDate: String, responsibilities: String }],
      preferredLocation: String,
      preferredType: { type: String, enum: ["remote", "on-site", "hybrid"] },
      workModes: [String],
      employmentTypes: [String],
      preferredExperienceLevel: String,
      expectedSalary: Number,
      salaryCurrency: String,
      resumeUrl: String,
      summary: String,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    billing: {
      trialStartedAt: Date,
      trialEndsAt: Date,
      stripeCustomerId: String,
      stripeSubscriptionId: String,
      stripeSubscriptionScheduleId: String,
      plan: { type: String, enum: ["weekly", "monthly", "yearly"] },
      pendingPlan: { type: String, enum: ["weekly", "monthly", "yearly"] },
      pendingPlanStartsAt: Date,
      subscriptionStatus: { type: String, default: "none" },
      currentPeriodEnd: Date,
      cancelAtPeriodEnd: { type: Boolean, default: false },
      lastStripeEventAt: Date,
    },
  },
  { timestamps: true }
);

// Methods
userSchema.methods.setPassword = async function (password) {
  this.passwordHash = await hashPassword(password);
};

userSchema.methods.verifyPassword = async function (password) {
  return comparePassword(password, this.passwordHash);
};

userSchema.methods.toSafeObject = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  delete obj.emailVerificationTokenHash;
  delete obj.emailVerificationTokenExpiresAt;
  delete obj.passwordResetTokenHash;
  delete obj.passwordResetTokenExpiresAt;
  if (obj.billing) {
    delete obj.billing.stripeCustomerId;
    delete obj.billing.stripeSubscriptionId;
    delete obj.billing.stripeSubscriptionScheduleId;
    delete obj.billing.lastStripeEventAt;
  }
  return obj;
};

export const User = mongoose.model("User", userSchema);
