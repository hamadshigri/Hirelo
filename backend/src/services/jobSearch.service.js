import { searchJSearch } from "./jobProviders/jsearch.provider.js";

export async function searchWorldwideJobs({ query, location = "" }) {
  try {
    const jobs = await searchJSearch(query, location);
    return {
      jobs: jobs.map((job) => ({
        title: job.title,
        company: job.company,
        location: job.location || "Location not specified",
        type: job.remote ? "remote" : "unspecified",
        employmentType: job.employmentType || "Not specified",
        summary: job.summary || "",
        tags: Array.isArray(job.tags) ? job.tags : [],
        experienceLevel: job.experienceLevel,
        applyUrl: job.applyUrl,
        sourceUrl: job.sourceUrl || job.applyUrl,
        source: "JSearch",
        publisher: job.publisher || "Job search index",
        postedAt: job.postedAt || null,
      })),
      sources: [{ source: "JSearch", status: "available" }],
      total: jobs.length,
    };
  } catch (error) {
    return {
      jobs: [],
      sources: [{ source: "JSearch", status: "unavailable", reason: error.message || "JSearch is temporarily unavailable." }],
      total: 0,
    };
  }
}
