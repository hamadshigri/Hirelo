import fetch from "node-fetch";

const API_URL = "https://skillzdunya.com/api/v1/jobs";
const PER_PAGE = 100;
const MAX_PAGES = Math.min(Math.max(Number(process.env.SKILLZDUNYA_MAX_PAGES) || 10, 1), 10);
const REQUEST_TIMEOUT_MS = 12_000;
const employmentTypeMap = new Map([
  ["full-time", "full-time"], ["full time", "full-time"], ["permanent", "full-time"],
  ["part-time", "part-time"], ["part time", "part-time"], ["contract", "contract"],
  ["internship", "internship"], ["temporary", "temporary"],
]);

const asText = (value) => {
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  if (value && typeof value === "object") return String(value.title || value.name || value.label || "").trim();
  return "";
};

const secureUrl = (value, fallback) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : fallback;
  } catch {
    return fallback;
  }
};

function normalize(job) {
  const slug = asText(job.slug || job.id);
  const canonicalUrl = secureUrl(job.url, slug ? `https://skillzdunya.com/job/${encodeURIComponent(slug)}` : "");
  const title = asText(job.title);
  if (!slug || !title || !canonicalUrl) return null;

  const cityList = Array.isArray(job.cities)
    ? job.cities.map(asText).filter(Boolean)
    : typeof job.cities === "string" ? job.cities.split(/[,|]/).map((value) => value.trim()).filter(Boolean) : [];
  const city = asText(job.city);
  const province = asText(job.province);
  const location = [...new Set([...cityList, city, province].filter(Boolean))].join(", ") || "Pakistan";
  const organization = asText(job.organization || job.employer || job.company);
  const employmentType = employmentTypeMap.get(asText(job.job_type || job.employment_type).toLowerCase()) || "unspecified";
  const officialUrl = secureUrl(job.official_source_url || job.application_url || job.apply_url, canonicalUrl);
  const tags = [
    ...(Array.isArray(job.categories) ? job.categories.map(asText) : []),
    ...(Array.isArray(job.qualifications) ? job.qualifications.map(asText) : []),
    ...(Array.isArray(job.skills) ? job.skills.map(asText) : []),
  ].filter(Boolean).slice(0, 40);
  const description = [job.summary, job.description, job.details].map(asText).filter(Boolean).join("\n\n").slice(0, 30_000);
  const postedAt = job.published_at ? new Date(job.published_at) : undefined;
  const salaryMin = Number(job.salary_min ?? job.salary?.min);
  const salaryMax = Number(job.salary_max ?? job.salary?.max);

  return {
    externalId: slug,
    title: title.slice(0, 200),
    company: organization || "Employer not listed",
    location: location.slice(0, 250),
    type: "unspecified",
    employmentType,
    url: officialUrl,
    sourceUrl: canonicalUrl,
    source: "skillzdunya",
    description: description || title,
    tags,
    ...(postedAt && Number.isFinite(postedAt.getTime()) ? { postedAt } : {}),
    ...(Number.isFinite(salaryMin) || Number.isFinite(salaryMax) ? {
      salary: {
        ...(Number.isFinite(salaryMin) ? { min: salaryMin } : {}),
        ...(Number.isFinite(salaryMax) ? { max: salaryMax } : {}),
        currency: "PKR",
      },
    } : {}),
  };
}

export async function fetchSkillzdunyaJobs() {
  const jobs = new Map();
  let pagesFetched = 0;
  let truncated = false;

  try {
    for (let page = 1; page <= MAX_PAGES; page++) {
      const url = new URL(API_URL);
      url.searchParams.set("status", "open");
      url.searchParams.set("per_page", String(PER_PAGE));
      url.searchParams.set("page", String(page));

      const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`SkillzDunya returned HTTP ${response.status}`);
      const payload = await response.json();
      if (!Array.isArray(payload.data)) throw new Error("SkillzDunya returned an unexpected response.");
      for (const rawJob of payload.data) {
        const job = normalize(rawJob);
        if (job) jobs.set(job.externalId, job);
      }
      pagesFetched++;

      const currentPage = Number(payload.meta?.current_page ?? payload.pagination?.current_page ?? page);
      const lastPage = Number(payload.meta?.last_page ?? payload.pagination?.last_page);
      const hasNext = Boolean(payload.links?.next || payload.next_page_url) || (Number.isFinite(lastPage) && currentPage < lastPage);
      if (!hasNext && payload.data.length < PER_PAGE) break;
      if (page === MAX_PAGES) truncated = hasNext || payload.data.length === PER_PAGE;
      if (!hasNext && payload.data.length === PER_PAGE && page < MAX_PAGES) continue;
    }

    return { jobs: [...jobs.values()], pagesFetched, truncated };
  } catch (error) {
    error.source = "skillzdunya";
    error.pagesFetched = pagesFetched;
    throw error;
  }
}
