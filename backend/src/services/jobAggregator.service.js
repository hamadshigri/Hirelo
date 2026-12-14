import { Job } from "../modules/jobs/job.model.js";
import { fetchArbeitnowJobs } from "./jobProviders/arbeitnow.provider.js";
import { fetchSkillzdunyaJobs } from "./jobProviders/skillzdunya.provider.js";
import { notifyActiveAlertsForJobs } from "../modules/alerts/services/alertMatching.service.js";

const providers = [
  { source: "arbeitnow", fetch: fetchArbeitnowJobs },
  { source: "skillzdunya", fetch: fetchSkillzdunyaJobs },
];
let activeSync = null;
let lastSync = null;

export function getJobSyncStatus() {
  return {
    running: Boolean(activeSync),
    lastSync,
    providers: providers.map(({ source }) => ({
      source,
      enabled: true,
      lastStatus: lastSync?.providers?.find((provider) => provider.source === source)?.status || "not_synced",
    })),
  };
}

export function aggregateJobs() {
  if (activeSync) return activeSync;

  activeSync = (async () => {
    const startedAt = new Date();
    const results = [];
    const failures = [];

    try {
      for (const provider of providers) {
        const { source, fetch: fetchProvider } = provider;
        try {
          const result = await fetchProvider();
          if (result.disabled) {
            results.push({ source, status: "disabled", jobsReceived: 0, pagesFetched: 0, truncated: true, deactivated: 0 });
            continue;
          }
          const fetchedAt = new Date();
          if (result.jobs.length) {
            const externalIds = result.jobs.map((job) => job.externalId);
            const existingIds = new Set(await Job.distinct("externalId", { source, externalId: { $in: externalIds } }));
            const newExternalIds = externalIds.filter((externalId) => !existingIds.has(externalId));
            await Job.bulkWrite(result.jobs.map((job) => ({
              updateOne: {
                filter: { source: job.source, externalId: job.externalId },
                update: { $set: { ...job, isActive: true, fetchedAt } },
                upsert: true,
              },
            })), { ordered: false });
            if (newExternalIds.length) {
              try {
                const newlyAddedJobs = await Job.find({ source, externalId: { $in: newExternalIds }, isActive: true }).lean();
                await notifyActiveAlertsForJobs(newlyAddedJobs);
              } catch (error) {
                console.error("Could not create job alert notifications:", error.message);
              }
            }
          }

          let deactivated = 0;
          if (!result.truncated) {
            const stale = await Job.updateMany({
              source,
              isActive: true,
              $or: [{ fetchedAt: { $lt: startedAt } }, { fetchedAt: { $exists: false } }],
            }, { $set: { isActive: false } });
            deactivated = stale.modifiedCount;
          }
          if (result.failures?.length) failures.push({ source, marketsFailed: result.failures.length });
          results.push({ source, status: result.failures?.length ? "partial" : "success", jobsReceived: result.jobs.length, pagesFetched: result.pagesFetched, truncated: result.truncated, deactivated, ...(result.failures?.length ? { marketsFailed: result.failures.length } : {}) });
        } catch (error) {
          failures.push({ source, message: error.message });
        }
      }

      if (!results.some((result) => result.status !== "disabled")) throw new Error(`All configured job feeds failed: ${failures.map(({ source }) => source).join(", ")}`);
      const activeJobs = await Job.countDocuments({ isActive: true });
      lastSync = {
        status: failures.length ? "partial" : "success",
        startedAt,
        completedAt: new Date(),
        providers: results,
        failedSources: failures.map(({ source }) => source),
        errors: failures,
        activeJobs,
      };
      return lastSync;
    } catch (error) {
      lastSync = { status: "failed", startedAt, completedAt: new Date(), message: error.message };
      throw error;
    } finally {
      activeSync = null;
    }
  })();

  return activeSync;
}
