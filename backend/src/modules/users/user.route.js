import express from "express";
import { authenticate } from "../../middlewares/auth.js";
import multer from "multer";
import { updateProfile, analyzeResume } from "./user.controller.js";
import { validate } from "../../middlewares/validate.js";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { ApiError } from "../../utils/ApiError.js";
import { deleteAccount, exportAccountData } from "./account.controller.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!file.originalname.toLowerCase().endsWith(".pdf")) {
      return callback(new ApiError(415, "Only PDF resumes are supported."));
    }
    callback(null, true);
  },
});
const uploadResume = (req, res, next) => upload.single("resume")(req, res, (error) => {
  if (!error) return next();
  if (error.code === "LIMIT_FILE_SIZE") return next(new ApiError(413, "Resume must be 10 MB or smaller."));
  if (error instanceof ApiError) return next(error);
  return next(new ApiError(400, "Could not read the uploaded resume."));
});
const resumeAnalysisLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Resume analysis limit reached. Try again later." },
});

const optionalText = (max = 500) => z.string().trim().max(max).optional();
const textList = z.array(z.string().trim().min(1).max(100)).max(40).optional();
const profileSchema = z.object({
  fullName: optionalText(120), phone: optionalText(40), country: optionalText(100), city: optionalText(100),
  linkedinUrl: optionalText(300), githubUrl: optionalText(300), portfolioUrl: optionalText(300),
  title: optionalText(160), desiredTitles: textList, yearsExperience: z.coerce.number().min(0).max(70).optional(),
  careerLevel: optionalText(50), employmentStatus: optionalText(60), skills: textList, softSkills: textList,
  programmingLanguages: textList, frameworks: textList, tools: textList, education: optionalText(300),
  educationHistory: z.array(z.object({ degree: optionalText(120), fieldOfStudy: optionalText(120), institution: optionalText(160), graduationYear: z.coerce.number().min(1950).max(2100).optional() })).max(10).optional(),
  workExperience: z.array(z.object({ company: optionalText(160), title: optionalText(160), employmentType: optionalText(50), startDate: optionalText(30), endDate: optionalText(30), responsibilities: optionalText(1500) })).max(20).optional(),
  preferredLocation: optionalText(200), preferredType: z.enum(["remote", "on-site", "hybrid"]).optional(),
  workModes: z.array(z.enum(["remote", "hybrid", "on-site"])).max(3).optional(), employmentTypes: textList,
  preferredExperienceLevel: optionalText(50), expectedSalary: z.coerce.number().min(0).max(100000000).optional(),
  salaryCurrency: optionalText(8), summary: optionalText(2000), resumeUrl: optionalText(1000),
}).strict();
const profileRequest = z.object({ body: z.object({ profile: profileSchema }).strict() });
const deleteAccountRequest = z.object({
  body: z.object({
    currentPassword: z.string().min(8).refine((password) => Buffer.byteLength(password, "utf8") <= 72, "Password must be 72 UTF-8 bytes or fewer."),
    confirmation: z.literal("DELETE"),
  }).strict(),
});

router.route("/profile").patch(authenticate, validate(profileRequest), updateProfile);
router.route("/analyze-resume").post(authenticate, resumeAnalysisLimit, uploadResume, analyzeResume);
router.route("/data-export").get(authenticate, exportAccountData);
router.route("/account").delete(authenticate, validate(deleteAccountRequest), deleteAccount);

export default router;
