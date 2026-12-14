const WEIGHTS = Object.freeze({ skills: 40, title: 20, experience: 15, locationAndMode: 15, employmentType: 10 });
const LEVEL_ALIASES = new Map([
  ["intern", "entry"], ["internship", "entry"], ["entry level", "entry"], ["junior", "entry"],
  ["mid level", "mid"], ["mid-level", "mid"], ["intermediate", "mid"],
  ["senior", "senior"], ["lead", "lead"], ["principal", "lead"], ["executive", "executive"], ["director", "executive"],
]);
const STOP_WORDS = new Set(["and", "or", "the", "for", "with", "of", "in", "to", "a", "an", "level", "role"]);

const asList = (value) => (Array.isArray(value) ? value : []).filter((item) => typeof item === "string" && item.trim());
const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").replace(/\s+/g, " ").trim();
const containsPhrase = (text, phrase) => ` ${normalize(text)} `.includes(` ${normalize(phrase)} `);

function normalizeLevel(value) {
  const normalized = normalize(value);
  if (!normalized) return "";
  return LEVEL_ALIASES.get(normalized) || (LEVEL_ALIASES.has(normalized.split(" ")[0]) ? LEVEL_ALIASES.get(normalized.split(" ")[0]) : normalized);
}

function getCandidateSkills(profile) {
  return [...new Set([
    ...asList(profile.skills),
    ...asList(profile.programmingLanguages),
    ...asList(profile.frameworks),
    ...asList(profile.tools),
  ].map((skill) => skill.trim()).filter(Boolean))];
}

function calculateTitleScore(profile, jobTitle) {
  const targetTitles = [...new Set([profile.title, ...asList(profile.desiredTitles)].filter(Boolean))];
  if (!targetTitles.length) return { score: 0, reason: "Add target job titles to improve title matching." };

  const normalizedJobTitle = normalize(jobTitle);
  const jobWords = new Set(normalizedJobTitle.split(" ").filter((word) => word.length > 2 && !STOP_WORDS.has(word)));
  const bestOverlap = targetTitles.reduce((best, target) => {
    const normalizedTarget = normalize(target);
    if (!normalizedTarget) return best;
    if (normalizedJobTitle.includes(normalizedTarget) || normalizedTarget.includes(normalizedJobTitle)) return 1;
    const targetWords = normalizedTarget.split(" ").filter((word) => word.length > 2 && !STOP_WORDS.has(word));
    if (!targetWords.length) return best;
    const overlap = targetWords.filter((word) => jobWords.has(word)).length / targetWords.length;
    return Math.max(best, overlap);
  }, 0);

  const score = Math.round(bestOverlap * WEIGHTS.title);
  return { score, reason: bestOverlap >= 0.5 ? "The job title aligns with a role on your profile." : "The job title has limited overlap with your target roles." };
}

function calculateExperienceScore(profile, job) {
  const targetLevel = normalizeLevel(profile.preferredExperienceLevel || profile.careerLevel);
  const jobLevel = normalizeLevel(job.experienceLevel);
  const years = Number(profile.yearsExperience);
  const hasYears = Number.isFinite(years) && years >= 0;

  if (targetLevel && jobLevel) {
    if (targetLevel === jobLevel) return { score: WEIGHTS.experience, reason: "The experience level matches your preference." };
    const adjacent = (targetLevel === "entry" && jobLevel === "mid") || (targetLevel === "mid" && ["entry", "senior"].includes(jobLevel)) || (targetLevel === "senior" && ["mid", "lead"].includes(jobLevel)) || (targetLevel === "lead" && ["senior", "executive"].includes(jobLevel));
    return adjacent
      ? { score: 9, reason: "The experience level is close to your stated preference." }
      : { score: 3, reason: "The experience level differs from your stated preference." };
  }

  if (jobLevel && hasYears) {
    const compatible = (years <= 2 && ["entry", "mid"].includes(jobLevel)) || (years <= 5 && ["mid", "senior"].includes(jobLevel)) || (years > 5 && ["senior", "lead", "executive"].includes(jobLevel));
    return compatible
      ? { score: 12, reason: "The listing's experience level appears compatible with your years of experience." }
      : { score: 4, reason: "The listing's experience level may not fit your years of experience." };
  }

  return { score: jobLevel ? 7 : 11, reason: "The listing does not provide enough experience detail for a close comparison." };
}

function calculateLocationAndModeScore(profile, job) {
  const locationPreferences = [profile.preferredLocation, profile.city, profile.country]
    .filter(Boolean)
    .flatMap((value) => String(value).split(/[,;|]/))
    .map((value) => normalize(value).replace(/^(remote|anywhere|worldwide|global)\s*(in|from)?\s*/, "").trim())
    .filter((value) => value.length > 2 && !["remote", "anywhere", "worldwide", "global"].includes(value));
  const preferredMode = String(profile.preferredType || "").toLowerCase();
  const jobLocation = normalize(job.location);
  const jobType = String(job.type || "unspecified").toLowerCase();
  const isRemote = jobType === "remote" || /remote|worldwide|anywhere|global/.test(jobLocation);
  const hasLocationPreference = locationPreferences.length > 0;
  const hasModePreference = Boolean(preferredMode);
  if (!hasLocationPreference && !hasModePreference) return { score: Math.round(WEIGHTS.locationAndMode / 2), reasons: [] };

  let score = 0;
  const reasons = [];
  if (hasLocationPreference) {
    const locationMatch = locationPreferences.some((preference) => jobLocation.includes(preference));
    const locationPoints = hasModePreference ? 9 : WEIGHTS.locationAndMode;
    if (locationMatch || /worldwide|anywhere|global/.test(jobLocation)) {
      score += locationPoints;
      reasons.push("The location or eligibility matches your preference.");
    }
  }
  if (hasModePreference) {
    const modePoints = hasLocationPreference ? 6 : WEIGHTS.locationAndMode;
    if (jobType === "unspecified" || preferredMode === jobType || (preferredMode === "remote" && isRemote)) {
      score += jobType === "unspecified" ? Math.round(modePoints * 0.6) : modePoints;
      reasons.push(jobType === "unspecified" ? "The listing does not specify a work mode." : "The work mode matches your preference.");
    }
  }
  return { score, reasons };
}

function calculateEmploymentScore(profile, job) {
  const preferences = asList(profile.employmentTypes).map(normalize).filter(Boolean);
  if (!preferences.length) return { score: Math.round(WEIGHTS.employmentType / 2), reason: "No employment type preference is set." };
  const jobType = normalize(job.employmentType);
  if (!jobType || jobType === "unspecified") return { score: 6, reason: "The listing does not specify an employment type." };
  const matches = preferences.some((preference) => jobType.includes(preference) || preference.includes(jobType));
  return matches
    ? { score: WEIGHTS.employmentType, reason: "The employment type matches your preference." }
    : { score: 0, reason: "The employment type differs from your preference." };
}

export function calculateJobMatch(user, job) {
  const profile = user?.profile || {};
  const candidateSkills = getCandidateSkills(profile);
  const jobText = normalize([job.title, job.company, job.description, ...(job.tags || [])].join(" "));
  const matchedSkills = candidateSkills.filter((skill) => containsPhrase(jobText, skill));
  const skillsScore = candidateSkills.length
    ? Math.round((matchedSkills.length / candidateSkills.length) * WEIGHTS.skills)
    : 0;
  const title = calculateTitleScore(profile, job.title);
  const experience = calculateExperienceScore(profile, job);
  const location = calculateLocationAndModeScore(profile, job);
  const employment = calculateEmploymentScore(profile, job);
  const score = Math.min(100, skillsScore + title.score + experience.score + location.score + employment.score);
  const profileSkillSet = new Set(candidateSkills.map(normalize));
  const profileTags = asList(job.tags).filter((tag) => !profileSkillSet.has(normalize(tag))).slice(0, 5);

  const matchReasons = [
    ...(matchedSkills.length ? [`Your profile skills appear in the listing: ${matchedSkills.slice(0, 5).join(", ")}.`] : []),
    ...(title.score >= 10 ? [title.reason] : []),
    experience.score >= 9 ? experience.reason : "",
    ...location.reasons,
    employment.score >= 6 ? employment.reason : "",
  ].filter(Boolean).slice(0, 5);
  const matchConcerns = [
    ...(candidateSkills.length && !matchedSkills.length ? ["None of your listed skills were found in the job text or tags."] : []),
    ...(profileTags.length ? [`Job tags not listed among your profile skills: ${profileTags.join(", ")}. Review them against the full description.`] : []),
    ...(title.score > 0 && title.score < 10 ? [title.reason] : []),
    ...(experience.score < 9 ? [experience.reason] : []),
    ...(employment.score === 0 ? [employment.reason] : []),
  ].slice(0, 4);

  return {
    matchScore: score,
    matchedSkills: matchedSkills.slice(0, 8),
    missingSkills: profileTags,
    matchReasons,
    matchConcerns,
    matchBreakdown: {
      skills: skillsScore,
      title: title.score,
      experience: experience.score,
      locationAndMode: location.score,
      employmentType: employment.score,
    },
  };
}
