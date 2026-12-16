import assert from "node:assert/strict";
import { after, test } from "node:test";
import { Job } from "../src/modules/jobs/job.model.js";
import { JobReport } from "../src/modules/jobs/jobReport.model.js";
import { listAdminJobs, setAdminJobStatus } from "../src/modules/admin/admin.controller.js";

const jobId = "607f1f77bcf86cd799439012";
const originalReportDistinct = JobReport.distinct;
const originalReportAggregate = JobReport.aggregate;
const originalReportUpdateMany = JobReport.updateMany;
const originalJobFind = Job.find;
const originalJobCountDocuments = Job.countDocuments;
const originalJobFindByIdAndUpdate = Job.findByIdAndUpdate;

after(() => {
  JobReport.distinct = originalReportDistinct;
  JobReport.aggregate = originalReportAggregate;
  JobReport.updateMany = originalReportUpdateMany;
  Job.find = originalJobFind;
  Job.countDocuments = originalJobCountDocuments;
  Job.findByIdAndUpdate = originalJobFindByIdAndUpdate;
});

function invoke(handler, req) {
  return new Promise((resolve, reject) => {
    const res = {
      status(statusCode) {
        this.statusCode = statusCode;
        return this;
      },
      json(body) {
        resolve({ statusCode: this.statusCode, body });
      },
    };
    handler(req, res, reject);
  });
}

test("admin reported-listings filter includes pending report counts and reasons", async () => {
  let jobQuery;
  JobReport.distinct = async (field, filter) => {
    assert.equal(field, "job");
    assert.deepEqual(filter, { status: "pending" });
    return [jobId];
  };
  Job.find = (query) => {
    jobQuery = query;
    return {
      sort() { return this; },
      skip() { return this; },
      limit() { return this; },
      lean: async () => [{ _id: jobId, title: "Frontend Engineer", isActive: true }],
    };
  };
  Job.countDocuments = async () => 1;
  JobReport.aggregate = async () => [
    { _id: { job: jobId, reason: "expired" }, count: 2, details: ["Filled", "Closed"] },
    { _id: { job: jobId, reason: "broken_link" }, count: 1, details: [] },
  ];

  const { statusCode, body } = await invoke(listAdminJobs, {
    query: { status: "reported", page: 1, limit: 20 },
  });

  assert.equal(statusCode, 200);
  assert.deepEqual(jobQuery._id.$in, [jobId]);
  assert.equal(body.data.jobs[0].reportCount, 3);
  assert.deepEqual(body.data.jobs[0].reportReasons, [
    { reason: "expired", count: 2, details: ["Filled", "Closed"] },
    { reason: "broken_link", count: 1, details: [] },
  ]);
});

test("deactivating a reported listing resolves its pending reports", async () => {
  let update;
  let reportFilter;
  Job.findByIdAndUpdate = () => ({
    lean: async () => ({ _id: jobId, isActive: false }),
  });
  JobReport.updateMany = async (filter, nextUpdate) => {
    reportFilter = filter;
    update = nextUpdate;
  };

  const { statusCode, body } = await invoke(setAdminJobStatus, {
    params: { id: jobId },
    body: { isActive: false },
  });

  assert.equal(statusCode, 200);
  assert.deepEqual(reportFilter, { job: jobId, status: "pending" });
  assert.equal(update.$set.status, "reviewed");
  assert.ok(update.$set.reviewedAt instanceof Date);
  assert.equal(body.data.job.isActive, false);
});
