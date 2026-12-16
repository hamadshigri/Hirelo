"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNowStrict } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { Briefcase, MapPin, Building, Sparkles, Search, ExternalLink, User, LogOut, RefreshCw, ChevronDown, Bookmark, BookmarkCheck, CreditCard, Settings, Clock3, Flag, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { NotificationBell } from "@/components/ui/NotificationBell";
import { LoadingState } from "@/components/ui/LoadingState";
import { MatchInsights } from "@/components/jobs/MatchInsights";
import { JobReportButton } from "@/components/jobs/JobReportButton";
import { JobAlerts } from "@/components/alerts/JobAlerts";

const jobKey = (job) => `${job.source}:${job.externalId || job._id || job.url || job.applyUrl}`;
const relativeDate = (date) => {
  if (!date) return "";
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? "" : formatDistanceToNowStrict(parsed, { addSuffix: true });
};

export default function DashboardPage() {
  const router = useRouter();
  const { user, logout, loading: authLoading } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState("");
  const [experienceFilter, setExperienceFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [locationDraft, setLocationDraft] = useState("");
  const [daysFilter, setDaysFilter] = useState("");
  const [sortOrder, setSortOrder] = useState("match");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalJobs, setTotalJobs] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [syncMessage, setSyncMessage] = useState("");
  const [webJobs, setWebJobs] = useState([]);
  const [webSearchLoading, setWebSearchLoading] = useState(false);
  const [webSearchMessage, setWebSearchMessage] = useState("");
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [savedJobKeys, setSavedJobKeys] = useState(() => new Set());
  const [savingJobKey, setSavingJobKey] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [trackerStats, setTrackerStats] = useState({ saved: 0, applications: 0 });
  const [billingStatus, setBillingStatus] = useState(null);
  const [billingError, setBillingError] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }

    let cancelled = false;
    const loadDashboard = async () => {
      try {
        const billingResponse = await api.get("/api/billing/status");
        const currentBilling = billingResponse.data.data.billing;
        if (cancelled) return;
        setBillingStatus(currentBilling);
        setBillingError("");
        const [jobsResponse, notificationsResponse, trackerResponse] = await Promise.all([
          currentBilling.hasJobAccess
            ? api.get("/api/jobs/matched", { params: { page, limit: 10, sort: sortOrder, ...(appliedSearch ? { search: appliedSearch } : {}), ...(typeFilter ? { type: typeFilter } : {}), ...(employmentTypeFilter ? { employmentType: employmentTypeFilter } : {}), ...(experienceFilter ? { experienceLevel: experienceFilter } : {}), ...(sourceFilter ? { source: sourceFilter } : {}), ...(locationFilter ? { location: locationFilter } : {}), ...(daysFilter ? { days: daysFilter } : {}) } })
            : Promise.resolve({ data: { data: { jobs: [], total: 0, totalPages: 1 } } }),
          currentBilling.hasJobAccess
            ? api.get("/api/notifications/unread/count")
            : Promise.resolve({ data: { data: { unreadCount: 0 } } }),
          api.get("/api/tracker"),
        ]);
        if (cancelled) return;
        setJobs(jobsResponse.data.data.jobs || []);
        setTotalJobs(jobsResponse.data.data.total || 0);
        setTotalPages(jobsResponse.data.data.totalPages || 1);
        setUnreadNotifications(notificationsResponse.data.data.unreadCount || 0);
        const trackerEntries = trackerResponse.data.data.entries || [];
        setSavedJobKeys(new Set(trackerEntries.filter((entry) => entry.isSaved).map((entry) => entry.jobKey)));
        setTrackerStats({ saved: trackerEntries.filter((entry) => entry.isSaved).length, applications: trackerEntries.filter((entry) => entry.status !== "saved").length });
        if (!currentBilling.hasJobAccess) {
          setWebJobs([]);
          setWebSearchMessage("");
        }
      } catch (error) {
        if (!cancelled) {
          setBillingError(error.message || "Could not load subscription status.");
          console.error("Failed to load dashboard:", error);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadDashboard();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, router, typeFilter, employmentTypeFilter, experienceFilter, sourceFilter, locationFilter, daysFilter, sortOrder, appliedSearch, page, refreshKey]);

  useEffect(() => {
    if (authLoading || !user) return undefined;
    const timer = window.setInterval(async () => {
      try {
        const response = await api.get("/api/billing/status");
        const nextBilling = response.data.data.billing;
        setBillingStatus(nextBilling);
        if (!nextBilling.hasJobAccess) {
          setJobs([]);
          setWebJobs([]);
          setTotalJobs(0);
          setTotalPages(1);
        }
      } catch (error) {
        console.error("Could not refresh subscription status:", error);
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [authLoading, user]);

  useEffect(() => {
    const expiry = billingStatus?.isTrialing
      ? billingStatus.trialEndsAt
      : billingStatus?.cancelAtPeriodEnd
        ? billingStatus.currentPeriodEnd
        : null;
    if (!expiry) return undefined;

    const timeout = window.setTimeout(() => {
      setBillingStatus((current) => current ? {
        ...current,
        hasJobAccess: false,
        hasPaidSubscription: false,
        isTrialing: false,
        status: "expired",
        cancelAtPeriodEnd: false,
        currentPeriodEnd: null,
      } : current);
      setJobs([]);
      setWebJobs([]);
      setTotalJobs(0);
      setTotalPages(1);
    }, Math.max(0, new Date(expiry).getTime() - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [billingStatus?.cancelAtPeriodEnd, billingStatus?.currentPeriodEnd, billingStatus?.isTrialing, billingStatus?.trialEndsAt]);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setWebJobs([]);
    setWebSearchMessage("");
    setLoading(true);
    setPage(1);
    setAppliedSearch(search.trim());
    setLocationFilter(locationDraft.trim());
  };

  const searchWorldwide = async () => {
    if (!billingStatus?.hasJobAccess) {
      setWebSearchMessage("Choose a plan to access job listings.");
      return;
    }
    const query = search.trim();
    if (query.length < 2) {
      setWebSearchMessage("Enter a job title or skill first.");
      return;
    }
    setWebSearchLoading(true);
    setWebSearchMessage("");
    try {
      const response = await api.post("/api/jobs/search-worldwide", { query, location: locationDraft.trim() });
      setWebJobs(response.data.data.jobs || []);
      const unavailable = (response.data.data.sources || []).filter((source) => source.status !== "available").map((source) => source.reason ? `${source.source}: ${source.reason}` : source.source);
      if (unavailable.length) setWebSearchMessage(`Some job feeds are unavailable: ${unavailable.join("; ")}. Showing results from the feeds that responded.`);
      if (!response.data.data.jobs?.length && !unavailable.length) setWebSearchMessage("JSearch returned no matching vacancies. Try broader keywords or a different location.");
    } catch (error) {
      setWebSearchMessage(error.message || "Web search is unavailable right now.");
      setWebJobs([]);
    } finally {
      setWebSearchLoading(false);
    }
  };

  const handleTypeFilterChange = (event) => {
    setLoading(true);
    setPage(1);
    setTypeFilter(event.target.value);
  };

  const handleFilterChange = (setter) => (event) => { setLoading(true); setPage(1); setter(event.target.value); };

  const refreshJobs = async () => {
    setSyncing(true);
    setSyncMessage("");
    try {
      const response = await api.post("/api/jobs/admin/sync");
      const sync = response.data.data.sync;
      const jobsReceived = (sync.providers || []).reduce((total, provider) => total + provider.jobsReceived, 0);
      const sources = (sync.providers || []).filter((provider) => provider.status !== "disabled").map((provider) => provider.source).join(", ");
      setSyncMessage(`${sync.status === "partial" ? "Partially refreshed" : "Refreshed"} ${sources}: ${jobsReceived} listings loaded.${sync.failedSources?.length ? ` Unavailable: ${sync.failedSources.join(", ")}.` : ""}`);
      setLoading(true);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setSyncMessage(error.message || "Could not refresh jobs right now.");
    } finally { setSyncing(false); }
  };

  const hasProfile = user?.profile && user.profile.skills && user.profile.skills.length > 0;
  const profile = user?.profile || {};
  const profileFields = [profile.fullName, profile.country || profile.city, profile.title, profile.summary, profile.skills?.length, profile.desiredTitles?.length, profile.workExperience?.length, profile.educationHistory?.length, profile.preferredLocation];
  const profileCompletion = Math.round((profileFields.filter(Boolean).length / profileFields.length) * 100);

  const saveJob = async (job) => {
    const key = jobKey(job);
    setSaveMessage("");
    setSavingJobKey(key);
    try {
      const boundedJob = {
        ...job,
        ...(typeof job.description === "string" ? { description: job.description.slice(0, 12000) } : {}),
        ...(typeof job.summary === "string" ? { summary: job.summary.slice(0, 12000) } : {}),
      };

      const response = await api.post("/api/tracker/saved", { job: boundedJob });
      const savedKey = response.data.data.entry.jobKey;
      if (!savedJobKeys.has(savedKey)) setTrackerStats((current) => ({ ...current, saved: current.saved + 1 }));
      setSavedJobKeys((previous) => new Set([...previous, savedKey]));
    } catch (error) {
      setSaveMessage(error.message || "Could not save this job.");
    } finally {
      setSavingJobKey("");
    }
  };

  if (authLoading || !user) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f7f8fc] px-6">
        <LoadingState label="Checking your Hirelo session…" />
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f8fc] text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Image
              src="/hirelo-logo.png"
              alt="Hirelo — Find, Apply, Get Hired"
              width={2048}
              height={704}
              className="h-11 w-[138px] object-contain object-left"
            />
          </div>

          <div className="flex items-center space-x-4">
            {user.role === "admin" && <><Link href="/admin" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50 sm:inline-flex">Admin panel</Link><Button variant="secondary" size="sm" onClick={refreshJobs} loading={syncing}><RefreshCw className="mr-1 h-4 w-4" />Refresh feed</Button></>}
            <Link href="/tracker" className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-indigo-700"><Bookmark className="h-4 w-4" /><span className="hidden sm:inline">Saved &amp; applications</span></Link>
            <div className="relative">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                aria-label="Open account menu"
                onClick={() => setAccountMenuOpen((open) => !open)}
                className="gap-2 text-slate-600 hover:text-slate-900"
              >
                <span className="hidden max-w-44 truncate sm:inline">{user?.email}</span>
                <User className="h-4 w-4 text-indigo-600 sm:hidden" />
                <ChevronDown className={`h-4 w-4 transition-transform ${accountMenuOpen ? "rotate-180" : ""}`} />
              </Button>
              {accountMenuOpen && <div role="menu" aria-label="Account menu" className="absolute right-0 top-full z-50 mt-2 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg shadow-slate-900/10">
                <Link role="menuitem" href="/onboarding" onClick={() => setAccountMenuOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50 hover:text-indigo-700">
                  <User className="h-4 w-4" /> Edit Profile
                </Link>
                <Link role="menuitem" href="/pricing" onClick={() => setAccountMenuOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50 hover:text-indigo-700">
                  <CreditCard className="h-4 w-4" /> Plans &amp; billing
                </Link>
                <Link role="menuitem" href="/settings" onClick={() => setAccountMenuOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50 hover:text-indigo-700">
                  <Settings className="h-4 w-4" /> Account &amp; privacy
                </Link>
                <div className="my-1 border-t border-slate-100" />
                <button role="menuitem" type="button" onClick={() => { setAccountMenuOpen(false); logout(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 transition hover:bg-red-50 hover:text-red-700">
                  <LogOut className="h-4 w-4" /> Logout
                </button>
              </div>}
            </div>
            {billingStatus?.hasJobAccess && <NotificationBell unreadCount={unreadNotifications} onUnreadCountChange={setUnreadNotifications} />}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 p-6 text-white shadow-lg shadow-indigo-900/10 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-5"><div><p className="text-sm font-medium text-indigo-100">Your career workspace</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">Welcome{profile.fullName ? `, ${profile.fullName.split(" ")[0]}` : " back"}</h1><p className="mt-2 max-w-xl text-sm leading-6 text-indigo-100">Discover roles that fit your profile, save opportunities, and keep your applications organized.</p></div><Link href="/onboarding" className="rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/20">{profileCompletion < 100 ? "Complete your profile" : "Edit profile"}</Link></div>
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">{[["Profile complete", `${profileCompletion}%`], ["Recommended jobs", billingStatus?.hasJobAccess ? totalJobs : billingStatus ? "Locked" : "…"], ["Saved jobs", trackerStats.saved], ["Applications", trackerStats.applications]].map(([label, value]) => <div key={label} className="rounded-xl border border-white/15 bg-white/10 p-4"><p className="text-xs font-medium text-indigo-100">{label}</p><p className="mt-1 text-2xl font-bold">{value}</p></div>)}</div>
        </section>
        {billingStatus?.isTrialing && (
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
            <span>Your 3-day free trial ends {new Date(billingStatus.trialEndsAt).toLocaleDateString()}. Choose a plan to keep job access after your trial.</span>
            <Link href="/pricing" className="font-semibold underline underline-offset-2">View plans</Link>
          </section>
        )}
        {/* Profile incomplete warning */}
        {!hasProfile && (
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-6 sm:flex-row">
            <div>
              <h2 className="text-lg font-semibold text-amber-950">Complete your profile for better matching</h2>
              <p className="text-sm text-amber-800">Add your skills, title, and experience to make your recommendations more relevant.</p>
            </div>
            <Link href="/onboarding">
              <Button className="bg-amber-600 hover:bg-amber-500 text-white">Complete Onboarding</Button>
            </Link>
          </div>
        )}

        {!billingStatus && billingError ? (
          <section role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
            <h2 className="text-lg font-semibold">Could not check your plan</h2>
            <p className="mt-1 text-sm">{billingError}</p>
            <Button type="button" className="mt-4" onClick={() => { setLoading(true); setRefreshKey((key) => key + 1); }}>Try again</Button>
          </section>
        ) : !billingStatus ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8">
            <LoadingState label="Checking your job access…" />
          </div>
        ) : !billingStatus.hasJobAccess ? (
          <section className="rounded-2xl border border-indigo-200 bg-white p-8 text-center shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">Hirelo membership</p>
            <h2 className="mt-2 text-2xl font-bold text-slate-950">Choose a plan to view job listings</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-600">Your profile and saved applications remain available. Subscribe to unlock profile-matched jobs and worldwide search.</p>
            <Link href="/pricing" className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700">See plans</Link>
          </section>
        ) : (
          <>
        {/* Search & Filters */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          {saveMessage && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{saveMessage}</p>}
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-indigo-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search job titles, keywords, companies..."
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <input value={locationDraft} onChange={(event) => setLocationDraft(event.target.value)} placeholder="City, country, or Remote" aria-label="Search by city, country, or remote eligibility" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 sm:w-48" />
            <div className="flex gap-2">
              <Button type="submit" className="bg-indigo-600 px-6 text-white shadow-sm hover:bg-indigo-700">Search Jobs</Button>
              <Button type="button" onClick={searchWorldwide} loading={webSearchLoading} variant="secondary" className="px-4"><Sparkles className="mr-1 h-4 w-4" />Search worldwide</Button>
            </div>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <select
              value={typeFilter}
              onChange={handleTypeFilterChange}
              aria-label="Filter by work mode"
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="">All Job Types</option>
              <option value="remote">Remote</option>
              <option value="on-site">On-site</option>
              <option value="hybrid">Hybrid</option>
            </select>
            <select value={employmentTypeFilter} onChange={handleFilterChange(setEmploymentTypeFilter)} aria-label="Filter by employment type" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"><option value="">Any employment</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="internship">Internship</option><option value="temporary">Temporary</option></select>
            <select value={experienceFilter} onChange={handleFilterChange(setExperienceFilter)} aria-label="Filter by experience level" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"><option value="">Any experience</option><option value="entry">Entry level</option><option value="mid">Mid level</option><option value="senior">Senior</option><option value="lead">Lead</option><option value="executive">Executive</option></select>
            <select value={sourceFilter} onChange={handleFilterChange(setSourceFilter)} aria-label="Filter by source" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"><option value="">All sources</option><option value="skillzdunya">SkillzDunya · Pakistan</option><option value="arbeitnow">Arbeitnow · Europe</option><option value="remotive">Remotive (existing listings)</option></select>
            <select value={daysFilter} onChange={handleFilterChange(setDaysFilter)} aria-label="Filter by posting date" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"><option value="">Any date</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select>
            <select value={sortOrder} onChange={handleFilterChange(setSortOrder)} aria-label="Sort jobs" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"><option value="match">Best match</option><option value="recent">Most recent</option></select>
            </div>
          </form>

          {/* Quick Stats / Tags */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Opportunities from connected job feeds</span>
            <span>{totalJobs} jobs available</span>
          </div>
          {syncMessage && <p role="status" className="border-t border-slate-100 pt-3 text-xs text-slate-500">{syncMessage}</p>}
          <p className="text-xs text-slate-500">Search Jobs filters Hirelo’s collected listings. Search worldwide uses JSearch only.</p>
        </div>

        {(webSearchMessage || webJobs.length > 0) && <section aria-live="polite" className="space-y-4">
            <div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-slate-950">JSearch results</h2><span className="text-xs text-slate-500">Live JSearch listings</span></div>
          {webSearchMessage && <p role="status" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">{webSearchMessage}</p>}
          {webJobs.length > 0 && <div className="grid grid-cols-1 gap-5 md:grid-cols-2">{webJobs.map((job, index) => <article key={`${job.applyUrl}-${index}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3"><div><span className="mb-2 inline-block rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-indigo-700">{job.source}</span>{job.publisher && <span className="mb-2 ml-2 inline-block text-xs text-slate-400">via {job.publisher}</span>}<h3 className="text-lg font-semibold text-slate-950">{job.title}</h3></div><span className="shrink-0 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-sm font-bold text-indigo-700"><Sparkles className="mr-1 inline h-4 w-4" />{job.matchScore}%</span></div>
            <p className="mt-1 text-sm font-medium text-indigo-700">{job.company}</p>
            <p className="mt-2 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-4 w-4" />{job.location || "Location not specified"} · {job.employmentType || "Employment type not specified"}</p>
            {job.postedAt && <p className="mt-2 text-xs text-slate-500">Posted: {job.postedAt}</p>}
            <p className="mt-3 text-sm leading-6 text-slate-600">{job.summary}</p>
            <div className="mt-3"><MatchInsights job={job} /></div>
            <div className="mt-4 flex justify-between border-t border-slate-100 pt-4">
              <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="self-center text-xs font-medium text-slate-500 underline underline-offset-2">Source: {job.source}</a>
              <div className="flex gap-2"><Button type="button" variant="secondary" size="sm" loading={savingJobKey === jobKey(job)} disabled={savedJobKeys.has(jobKey(job))} onClick={() => saveJob(job)}>{savedJobKeys.has(jobKey(job)) ? <><BookmarkCheck className="h-4 w-4" />Saved</> : <><Bookmark className="h-4 w-4" />Save</>}</Button><a href={job.applyUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">View &amp; apply <ExternalLink className="h-3.5 w-3.5" /></a></div>
            </div>
          </article>)}</div>}
        </section>}

        {/* Job Listings Grid */}
        {loading ? (
          <LoadingState label="Loading your job recommendations…" className="py-20" />
        ) : jobs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white py-20 text-center shadow-sm">
            <Briefcase className="mx-auto mb-4 h-12 w-12 text-indigo-500" />
            <h3 className="text-lg font-semibold text-slate-900">No jobs found</h3>
            <p className="mt-1 text-sm text-slate-500">Try adjusting your search terms or filters.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {jobs.map((job) => {
              const attributionUrl = job.sourceUrl || (job.source === "arbeitnow" ? "https://www.arbeitnow.com" : job.source === "skillzdunya" ? job.url : "");
              const attributionLabel = { skillzdunya: "SkillzDunya", arbeitnow: "Arbeitnow" }[job.source] || job.source;
              return (
                <div
                  key={job._id}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-lg hover:shadow-slate-900/5 sm:p-6"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <span className="mb-2 inline-block rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-indigo-700">
                          {{ arbeitnow: "Arbeitnow", skillzdunya: "SkillzDunya" }[job.source] || job.source}
                        </span>
                        <h3 className="text-lg font-semibold text-slate-950 transition-colors group-hover:text-indigo-700">
                          {job.title}
                        </h3>
                      </div>
                      {/* Match Score Badge */}
                      <div className="flex flex-col items-end">
                        <div className="flex items-center space-x-1.5 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-sm font-bold text-indigo-700">
                          <Sparkles className="h-4 w-4 text-indigo-600" />
                          <span>{job.matchScore}% Match</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <div className="flex items-center space-x-1">
                        <Building className="h-4 w-4 text-slate-400" />
                        <span>{job.company}</span>
                      </div>
                      <div className="flex items-center space-x-1">
                        <MapPin className="h-4 w-4 text-slate-400" />
                        <span>{job.location}</span>
                      </div>
                      <div className="flex items-center space-x-1">
                        <Briefcase className="h-4 w-4 text-slate-400" />
                        <span className="capitalize">{job.type === "unspecified" ? "Work mode not listed" : job.type}</span>
                      </div>
                      {job.employmentType && job.employmentType !== "unspecified" && <div className="flex items-center space-x-1"><Briefcase className="h-4 w-4 text-slate-400" /><span className="capitalize">{job.employmentType}</span></div>}
                      {(job.postedAt || job.createdAt) && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{job.postedAt ? "Posted" : "Added"} {relativeDate(job.postedAt || job.createdAt)}</span>}
                      {job.fetchedAt && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />Checked {relativeDate(job.fetchedAt)}</span>}
                    </div>

                    <p className="line-clamp-2 text-sm leading-6 text-slate-600">
                      {job.description ? job.description.replace(/<[^>]*>?/gm, "") : "No description provided."}
                    </p>

                    {job.tags && job.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-2">
                        {job.tags.slice(0, 4).map((tag, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-0.5 text-xs text-indigo-700"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                    <MatchInsights job={job} />
                  </div>

                  <div className="flex justify-end border-t border-slate-100 pt-4">
                    {attributionUrl && <a href={attributionUrl} target="_blank" rel="noopener noreferrer" className="mr-auto self-center text-xs font-medium text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-indigo-700">via {attributionLabel}</a>}
                    {job._id && <JobReportButton jobId={job._id} />}
                    <Button type="button" variant="secondary" size="sm" loading={savingJobKey === jobKey(job)} disabled={savedJobKeys.has(jobKey(job))} onClick={() => saveJob(job)} className="mr-2">{savedJobKeys.has(jobKey(job)) ? <><BookmarkCheck className="h-4 w-4" />Saved</> : <><Bookmark className="h-4 w-4" />Save</>}</Button>
                    <a
                      href={job.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center space-x-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 hover:shadow-md"
                    >
                      <span>Apply Now</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!loading && jobs.length > 0 && totalPages > 1 && <nav aria-label="Job results pages" className="flex items-center justify-center gap-4"><Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => { setLoading(true); setPage((current) => current - 1); }}>Previous</Button><span className="text-sm text-slate-600">Page {page} of {totalPages}</span><Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((current) => current + 1); }}>Next</Button></nav>}
          </>
        )}

        <JobAlerts canCreate={Boolean(billingStatus?.hasJobAccess)} />
      </main>
    </div>
  );
}
