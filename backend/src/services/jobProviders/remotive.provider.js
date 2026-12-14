import fetch from "node-fetch";

export async function fetchRemotiveJobs() {
  try {
    const response = await fetch("https://remotive.com/api/remote-jobs");
    const data = await response.json();

    return data.jobs.map((job) => ({
      externalId: job.id.toString(),
      title: job.title,
      company: job.company_name,
      location: job.candidate_required_location || "Remote",
      type: "remote",
      url: job.url,
      source: "remotive",
      description: job.description,
      tags: job.tags || [],
    }));
  } catch (error) {
    console.error("Remotive Fetch Error:", error);
    return [];
  }
}
