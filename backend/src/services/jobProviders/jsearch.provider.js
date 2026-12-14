import fetch from "node-fetch";

const ENDPOINT = "https://jsearch.p.rapidapi.com/search-v2";
const CACHE_MS = 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;
const cache = new Map();

const COUNTRY_CODES = {
  pakistan: "pk", india: "in", bangladesh: "bd", nepal: "np", "sri lanka": "lk", indonesia: "id", malaysia: "my", singapore: "sg", japan: "jp", china: "cn", philippines: "ph", thailand: "th", vietnam: "vn", australia: "au", "new zealand": "nz", "south korea": "kr",
  "united states": "us", "united states of america": "us", usa: "us", us: "us", canada: "ca", "united kingdom": "gb", uk: "gb", britain: "gb", england: "gb", scotland: "gb", wales: "gb", ireland: "ie",
  germany: "de", france: "fr", netherlands: "nl", spain: "es", italy: "it", portugal: "pt", poland: "pl", sweden: "se", norway: "no", denmark: "dk", finland: "fi", switzerland: "ch", austria: "at", belgium: "be", greece: "gr", czechia: "cz", turkey: "tr", israel: "il", "united arab emirates": "ae", uae: "ae", "saudi arabia": "sa", qatar: "qa", "south africa": "za",
  brazil: "br", mexico: "mx", argentina: "ar", chile: "cl", colombia: "co", peru: "pe", nigeria: "ng", kenya: "ke", egypt: "eg", morocco: "ma",
};
const CITY_COUNTRIES = {
  islamabad: "pk", karachi: "pk", lahore: "pk", delhi: "in", mumbai: "in", bengaluru: "in", bangalore: "in", dhaka: "bd", kathmandu: "np", colombo: "lk", jakarta: "id", tokyo: "jp", seoul: "kr", sydney: "au", melbourne: "au", auckland: "nz", singapore: "sg", "hong kong": "hk", dubai: "ae",
  "new york": "us", "los angeles": "us", chicago: "us", austin: "us", seattle: "us", boston: "us", toronto: "ca", vancouver: "ca", montreal: "ca", london: "gb", manchester: "gb", berlin: "de", munich: "de", paris: "fr", amsterdam: "nl", dublin: "ie", madrid: "es", rome: "it", warsaw: "pl", zurich: "ch", "sao paulo": "br", "mexico city": "mx",
};

function resolveCountry(location) {
  const normalized = String(location || "").trim().toLowerCase();
  if (!normalized || /^(remote|worldwide|global|anywhere)$/i.test(normalized)) return "";
  const city = Object.entries(CITY_COUNTRIES).find(([name]) => normalized.includes(name));
  if (city) return city[1];
  const parts = normalized.split(/[,;]/).map((part) => part.trim()).reverse();
  for (const part of parts) {
    if (COUNTRY_CODES[part]) return COUNTRY_CODES[part];
    if (/^[a-z]{2}$/.test(part)) return part;
  }
  const match = Object.entries(COUNTRY_CODES).find(([name]) => normalized === name || normalized.includes(name));
  return match?.[1] || "";
}

function safeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function mapEmploymentType(value) {
  const type = String(value || "").toUpperCase();
  if (type.includes("FULLTIME")) return "full-time";
  if (type.includes("PARTTIME")) return "part-time";
  if (type.includes("CONTRACT")) return "contract";
  if (type.includes("INTERN")) return "internship";
  return "Not specified";
}

function normalizeJob(job) {
  const applyUrl = safeHttpsUrl(job.job_apply_link || job.apply_options?.find((option) => option.is_direct)?.apply_link || job.apply_options?.[0]?.apply_link);
  if (!applyUrl || !job.job_title) return null;
  const location = job.job_location || [job.job_city, job.job_state, job.job_country].filter(Boolean).join(", ") || (job.job_is_remote ? "Remote" : "Location not specified");
  const highlights = Object.values(job.job_highlights || {}).flat().filter((value) => typeof value === "string");
  const tags = [...new Set([...(Array.isArray(job.job_required_skills) ? job.job_required_skills : []), ...highlights])]
    .map((value) => String(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean).slice(0, 20);
  return {
    title: String(job.job_title).slice(0, 200),
    company: String(job.employer_name || "Employer not listed").slice(0, 200),
    location: String(location).slice(0, 250),
    employmentType: mapEmploymentType(job.job_employment_type),
    summary: String(job.job_description || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 1200),
    applyUrl,
    sourceUrl: safeHttpsUrl(job.job_google_link) || applyUrl,
    source: "JSearch",
    publisher: String(job.job_publisher || "Job search index").slice(0, 100),
    postedAt: job.job_posted_at_datetime_utc || null,
    searchable: [job.job_title, job.employer_name, location, job.job_description, tags].flat().join(" "),
    tags,
    remote: Boolean(job.job_is_remote),
  };
}

export async function searchJSearch(query, location = "") {
  const apiKey = process.env.RAPID_API_KEY?.trim();
  if (!apiKey) throw new Error("JSearch is not configured. Add RAPID_API_KEY to backend/.env.");
  const normalizedQuery = query.trim();
  const normalizedLocation = location.trim();
  const key = `${normalizedQuery.toLowerCase()}|${normalizedLocation.toLowerCase()}`;
  const cached = cache.get(key);
  if (cached?.expiresAt > Date.now()) return cached.promise;

  const url = new URL(ENDPOINT);
  url.searchParams.set("query", normalizedLocation && !/^(remote|worldwide|global|anywhere)$/i.test(normalizedLocation)
    ? `${normalizedQuery} jobs in ${normalizedLocation}`
    : normalizedQuery);
  url.searchParams.set("num_pages", "1");
  url.searchParams.set("date_posted", "all");
  const country = resolveCountry(normalizedLocation);
  if (country) url.searchParams.set("country", country);
  if (normalizedLocation && !/^(worldwide|global|anywhere)$/i.test(normalizedLocation) && !/^[a-z]{2}$/i.test(normalizedLocation)) {
    if (/remote/i.test(normalizedLocation)) url.searchParams.set("work_from_home", "true");
    else url.searchParams.set("location", normalizedLocation);
  }

  const promise = (async () => {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "X-RapidAPI-Key": apiKey,
        "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.status === "ERROR") {
      const details = payload.error?.message || payload.message || `HTTP ${response.status}`;
      throw new Error(`JSearch request failed: ${details}`);
    }
    const rawJobs = Array.isArray(payload.data?.jobs) ? payload.data.jobs : Array.isArray(payload.data) ? payload.data : [];
    return rawJobs.map(normalizeJob).filter(Boolean);
  })();
  cache.set(key, { expiresAt: Date.now() + CACHE_MS, promise });
  try {
    return await promise;
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}
