import fetch from "node-fetch";

const API_URL = "https://www.arbeitnow.com/api/job-board-api";
const MAX_PAGES = Math.min(Math.max(Number(process.env.ARBEITNOW_MAX_PAGES) || 3, 1), 10);
const REQUEST_TIMEOUT_MS = 12_000;
const employmentTypeMap = new Map([
  ["full-time", "full-time"], ["full time", "full-time"], ["part-time", "part-time"], ["part time", "part-time"],
  ["contract", "contract"], ["internship", "internship"], ["temporary", "temporary"],
]);

const normalizeJob = (job) => {
  const externalId = String(job.slug || job.url || "").trim();
  const url = String(job.url || "").trim();
  const title = String(job.title || "").trim();
  const company = String(job.company_name || "").trim();
  if (!externalId || !title || !company || !/^https:\/\//i.test(url)) return null;

  const posted = job.created_at ? new Date(Number(job.created_at) < 10_000_000_000 ? Number(job.created_at) * 1000 : job.created_at) : null;
  const employmentType = Array.isArray(job.job_types)
    ? job.job_types.map((value) => employmentTypeMap.get(String(value).trim().toLowerCase())).find(Boolean) || "unspecified"
    : "unspecified";
  return {
    externalId,
    title: title.slice(0, 200),
    company: company.slice(0, 200),
    location: String(job.location || (job.remote ? "Remote" : "Location not specified")).trim().slice(0, 200),
    type: job.remote ? "remote" : "unspecified",
    employmentType,
    url,
    sourceUrl: "https://www.arbeitnow.com",
    source: "arbeitnow",
    description: String(job.description || "").slice(0, 30_000),
    tags: Array.isArray(job.tags) ? job.tags.filter((tag) => typeof tag === "string").map((tag) => tag.trim().slice(0, 100)).filter(Boolean).slice(0, 40) : [],
    postedAt: posted && Number.isFinite(posted.getTime()) ? posted : undefined,
  };
};

export async function fetchArbeitnowJobs() {
  const jobs = new Map();
  let url = API_URL;
  let pagesFetched = 0;
  try {
    while (url && pagesFetched < MAX_PAGES) {
      const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`Arbeitnow returned HTTP ${response.status}`);
      const payload = await response.json();
      if (!Array.isArray(payload.data)) throw new Error("Arbeitnow returned an unexpected response.");

      for (const rawJob of payload.data) {
        const job = normalizeJob(rawJob);
        if (job) jobs.set(job.externalId, job);
      }
      pagesFetched++;
      const next = payload.links?.next;
      url = typeof next === "string" && /^https:\/\/www\.arbeitnow\.com\/api\/job-board-api(?:\?|$)/.test(next) ? next : null;
    }
    return { jobs: [...jobs.values()], pagesFetched, truncated: Boolean(url) };
  } catch (error) {
    error.source = "arbeitnow";
    error.pagesFetched = pagesFetched;
    throw error;
  }
}
