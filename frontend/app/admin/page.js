"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowLeft, Briefcase, Clock3, RefreshCw, Search, Shield, Users } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { LoadingState } from "@/components/ui/LoadingState";

const tabs = [["overview", "Overview"], ["users", "Users"], ["jobs", "Jobs & feeds"]];
const formatDate = (date) => date ? new Date(date).toLocaleString() : "Not available";
const reportReasonLabels = {
  expired: "Expired or filled",
  broken_link: "Broken application link",
  duplicate: "Duplicate listing",
  misleading: "Misleading or inaccurate",
};

export default function AdminPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState("overview");
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [userTotal, setUserTotal] = useState(0);
  const [jobs, setJobs] = useState([]);
  const [jobTotal, setJobTotal] = useState(0);
  const [jobStatus, setJobStatus] = useState("active");
  const [jobSearch, setJobSearch] = useState("");
  const [jobSearchDraft, setJobSearchDraft] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [userSearchDraft, setUserSearchDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [expiredDays, setExpiredDays] = useState("60");

  const loadOverview = useCallback(async () => {
    const response = await api.get("/api/admin/overview");
    setOverview(response.data.data);
  }, []);

  const loadUsers = useCallback(async () => {
    const response = await api.get("/api/admin/users", { params: { search: userSearch || undefined, limit: 50 } });
    setUsers(response.data.data.users || []);
    setUserTotal(response.data.data.total || 0);
  }, [userSearch]);

  const loadJobs = useCallback(async () => {
    const response = await api.get("/api/admin/jobs", { params: { status: jobStatus, search: jobSearch || undefined, limit: 50 } });
    setJobs(response.data.data.jobs || []);
    setJobTotal(response.data.data.total || 0);
  }, [jobStatus, jobSearch]);

  const refreshCurrentTab = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      await loadOverview();
      if (tab === "users") await loadUsers();
      if (tab === "jobs") await loadJobs();
    } catch (requestError) {
      setError(requestError.message || "Could not load admin data.");
    } finally { setLoading(false); }
  }, [loadJobs, loadOverview, loadUsers, tab]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.replace("/login"); return; }
    if (user.role !== "admin") { router.replace("/dashboard"); return; }
    refreshCurrentTab();
  }, [authLoading, user, router, refreshCurrentTab]);

  const runAction = async (key, action, successMessage) => {
    setWorking(key);
    setError("");
    setMessage("");
    try {
      const resultMessage = await action();
      setMessage(typeof resultMessage === "string" ? resultMessage : successMessage);
      await refreshCurrentTab();
    } catch (requestError) {
      setError(requestError.message || "The admin action could not be completed.");
    } finally { setWorking(""); }
  };

  const toggleUser = (target) => runAction(`user-${target._id}`, async () => {
    const next = !target.isActive;
    const response = await api.patch(`/api/admin/users/${target._id}/status`, { isActive: next });
    setUsers((current) => current.map((item) => item._id === target._id ? response.data.data.user : item));
  }, `Account ${target.isActive ? "deactivated" : "activated"}.`);

  const toggleJob = (target) => runAction(`job-${target._id}`, async () => {
    const response = await api.patch(`/api/admin/jobs/${target._id}/status`, { isActive: !target.isActive });
    setJobs((current) => current.map((item) => item._id === target._id ? response.data.data.job : item));
  }, `Listing ${target.isActive ? "deactivated" : "activated"}.`);

  const syncFeeds = () => runAction("sync", async () => {
    const response = await api.post("/api/jobs/admin/sync");
    const sync = response.data.data.sync;
    return `${sync.status === "partial" ? "Partially refreshed" : "Refresh completed"}. ${sync.activeJobs} active listings.`;
  }, "Feed refresh complete.");

  const cleanupDuplicates = () => {
    if (!window.confirm("Deactivate duplicate listings that share the same URL? The newest active listing in each group will be kept.")) return;
    runAction("duplicates", async () => {
      const response = await api.post("/api/admin/jobs/duplicates/cleanup");
      return response.data.message;
    }, "Duplicate cleanup complete.");
  };

  const cleanupExpired = () => {
    if (!window.confirm(`Deactivate active listings older than ${expiredDays} days?`)) return;
    runAction("expired", async () => {
      const response = await api.post("/api/admin/jobs/expired/cleanup", { days: Number(expiredDays) });
      return response.data.message;
    }, "Expired listing cleanup complete.");
  };

  if (authLoading || !user || user.role !== "admin") return <main className="grid min-h-screen place-items-center bg-[#f7f8fc]"><LoadingState label="Checking administrator access…" /></main>;

  const stats = overview?.statistics;
  const providers = overview?.providers;

  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-slate-900 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4"><div><Link href="/dashboard" className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-900"><ArrowLeft className="h-4 w-4" />Back to Hirelo</Link><h1 className="text-3xl font-bold tracking-tight">Admin panel</h1><p className="mt-1 text-sm text-slate-500">Manage accounts, listings, and connected job feeds.</p></div><Button type="button" variant="secondary" onClick={refreshCurrentTab} loading={loading}><RefreshCw className="h-4 w-4" />Refresh panel</Button></header>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}

      <nav aria-label="Admin sections" className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2">{tabs.map(([key, label]) => <button key={key} type="button" onClick={() => setTab(key)} aria-current={tab === key ? "page" : undefined} className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${tab === key ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{label}</button>)}</nav>

      {loading ? <div className="rounded-2xl border border-slate-200 bg-white py-20"><LoadingState label="Loading admin data…" /></div> : <>
        {tab === "overview" && <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[
            ["Users", stats?.users ?? 0, Users], ["Active listings", stats?.activeJobs ?? 0, Briefcase], ["Saved jobs", stats?.savedJobs ?? 0, Shield], ["Applications tracked", stats?.applications ?? 0, Activity],
          ].map(([label, value, Icon]) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><p className="text-sm font-medium text-slate-500">{label}</p><Icon className="h-5 w-5 text-indigo-600" /></div><p className="mt-3 text-3xl font-bold">{value}</p></article>)}</section>
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">Job providers</h2><Button type="button" onClick={syncFeeds} loading={working === "sync"} disabled={Boolean(working)} size="sm"><RefreshCw className="h-4 w-4" />Sync feeds</Button></div><div className="space-y-3">{(providers?.providers || []).map((provider) => <div key={provider.source} className="flex items-center justify-between rounded-xl bg-slate-50 p-3"><div><p className="text-sm font-semibold capitalize">{provider.source}</p><p className="mt-0.5 text-xs text-slate-500">{provider.enabled ? "Enabled" : "Disabled"} · last result: {provider.lastStatus.replaceAll("_", " ")}</p></div><span className={`h-2.5 w-2.5 rounded-full ${provider.lastStatus === "success" ? "bg-emerald-500" : provider.lastStatus === "partial" ? "bg-amber-500" : "bg-slate-300"}`} /></div>)}</div><div className="mt-4 border-t border-slate-100 pt-4"><p className="text-xs text-slate-500">Last sync: {formatDate(providers?.lastSync?.completedAt)}</p>{providers?.lastSync?.message && <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-800">{providers.lastSync.message}</p>}{providers?.lastSync?.errors?.length > 0 && <div className="mt-3 space-y-2">{providers.lastSync.errors.map((item) => <p key={`${item.source}-${item.message}`} className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{item.source}: {item.message}</p>)}</div>}{providers?.lastSync?.failedSources?.length > 0 && <p className="mt-2 text-xs text-amber-700">Feeds with errors: {providers.lastSync.failedSources.join(", ")}</p>}</div></section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><Clock3 className="h-5 w-5 text-indigo-600" />Recent platform activity</h2>{overview?.activity?.length ? <ul className="space-y-3">{overview.activity.map((item, index) => <li key={`${item.type}-${item.at}-${index}`} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"><div><p className="text-sm text-slate-800">{item.label}</p><p className="mt-0.5 text-xs capitalize text-slate-400">{item.type.replaceAll("_", " ")}</p></div><time className="shrink-0 text-xs text-slate-400">{new Date(item.at).toLocaleDateString()}</time></li>)}</ul> : <p className="text-sm text-slate-500">No activity to show yet.</p>}</section>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">{[["Inactive listings", stats?.inactiveJobs ?? 0], ["Possible duplicate URL groups", stats?.duplicateUrlGroups ?? 0], ["Active users", stats?.activeUsers ?? 0]].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white px-4 py-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>)}</div>
        </div>}

        {tab === "users" && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">User management</h2><p className="text-sm text-slate-500">{userTotal} accounts · Deactivated users lose access immediately.</p></div><form onSubmit={(event) => { event.preventDefault(); setUserSearch(userSearchDraft.trim()); }} className="flex gap-2"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={userSearchDraft} onChange={(event) => setUserSearchDraft(event.target.value)} placeholder="Search name or email" className="rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm" /></div><Button size="sm" variant="secondary" type="submit">Search</Button></form></div><div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-3 pr-4">User</th><th className="py-3 pr-4">Role</th><th className="py-3 pr-4">Joined</th><th className="py-3 pr-4">Status</th><th className="py-3 text-right">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{users.map((item) => <tr key={item._id}><td className="py-3 pr-4"><p className="font-medium">{item.profile?.fullName || "Name not provided"}</p><p className="text-xs text-slate-500">{item.email}</p></td><td className="py-3 pr-4 capitalize">{item.role}</td><td className="py-3 pr-4 text-slate-500">{new Date(item.createdAt).toLocaleDateString()}</td><td className="py-3 pr-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{item.isActive ? "Active" : "Disabled"}</span></td><td className="py-3 text-right"><Button size="sm" variant={item.isActive ? "destructive" : "secondary"} disabled={Boolean(working) || item._id === user._id} loading={working === `user-${item._id}`} onClick={() => toggleUser(item)}>{item.isActive ? "Deactivate" : "Activate"}</Button></td></tr>)}</tbody></table>{users.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No users found.</p>}</div></section>}

        {tab === "jobs" && <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl font-semibold">Job and provider management</h2><p className="text-sm text-slate-500">Review listings, user reports, duplicates, and older jobs.</p></div><div className="flex flex-wrap gap-2"><Button type="button" variant="secondary" size="sm" disabled={Boolean(working)} loading={working === "duplicates"} onClick={cleanupDuplicates}>Clean duplicates</Button><div className="flex gap-2"><select value={expiredDays} onChange={(event) => setExpiredDays(event.target.value)} aria-label="Expire listings older than" className="rounded-lg border border-slate-200 px-2 text-sm"><option value="30">30 days</option><option value="60">60 days</option><option value="90">90 days</option><option value="180">180 days</option></select><Button type="button" variant="secondary" size="sm" disabled={Boolean(working)} loading={working === "expired"} onClick={cleanupExpired}>Expire old</Button></div></div></div>
            <form onSubmit={(event) => { event.preventDefault(); setJobSearch(jobSearchDraft.trim()); }} className="mt-5 flex flex-wrap gap-2"><select value={jobStatus} onChange={(event) => setJobStatus(event.target.value)} aria-label="Filter job status" className="rounded-lg border border-slate-200 px-3 py-2 text-sm"><option value="active">Active</option><option value="reported">Reported</option><option value="inactive">Inactive</option><option value="all">All listings</option></select><input value={jobSearchDraft} onChange={(event) => setJobSearchDraft(event.target.value)} placeholder="Search listings" className="min-w-48 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" /><Button type="submit" variant="secondary" size="sm"><Search className="h-4 w-4" />Search</Button><span className="self-center text-xs text-slate-500">{jobTotal} results</span></form>
          </section>
          <section className="space-y-3">{jobs.map((job) => <article key={job._id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{job.title}</h3><span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">{job.source}</span>{job.reportCount > 0 && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">{job.reportCount} pending report{job.reportCount === 1 ? "" : "s"}</span>}</div><p className="mt-1 text-sm text-slate-600">{job.company} · {job.location}</p><p className="mt-1 truncate text-xs text-slate-400">{job.url}</p>{job.reportReasons?.length > 0 && <div className="mt-2 space-y-1 text-xs text-amber-800">{job.reportReasons.map(({ reason, count, details }) => <div key={reason}><p>{reportReasonLabels[reason] || reason}: {count}</p>{details?.map((detail, index) => <p key={`${reason}-${index}`} className="mt-0.5 pl-2 text-slate-600">“{detail}”</p>)}</div>)}</div>}</div><div className="flex items-center gap-3"><span className={`text-xs font-medium ${job.isActive ? "text-emerald-700" : "text-slate-400"}`}>{job.isActive ? "Active" : "Inactive"}</span><Button size="sm" variant={job.isActive ? "secondary" : "primary"} disabled={Boolean(working)} loading={working === `job-${job._id}`} onClick={() => toggleJob(job)}>{job.isActive ? "Deactivate" : "Reactivate"}</Button></div></article>)}{jobs.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">No listings match this filter.</div>}</section>
        </div>}
      </>}
    </div>
  </main>;
}
