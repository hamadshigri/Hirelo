"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Bookmark, Briefcase, ExternalLink, MapPin, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { LoadingState } from "@/components/ui/LoadingState";

const statuses = [
  ["saved", "Saved"], ["applied", "Applied"], ["interview", "Interview"],
  ["offer", "Offer"], ["rejected", "Rejected"], ["withdrawn", "Withdrawn"],
];

export default function TrackerPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");
  const [notes, setNotes] = useState({});

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get("/api/tracker");
      const loaded = response.data.data.entries || [];
      setEntries(loaded);
      setNotes(Object.fromEntries(loaded.map((entry) => [entry._id, entry.notes || ""])));
    } catch (error) {
      setMessage(error.message || "Could not load your saved jobs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.replace("/login"); return; }
    loadEntries();
  }, [authLoading, user, router, loadEntries]);

  const visibleEntries = useMemo(() => entries.filter((entry) => {
    if (filter === "saved") return entry.isSaved;
    if (filter === "applications") return entry.status !== "saved";
    return true;
  }), [entries, filter]);

  const updateEntry = async (entry, updates) => {
    setBusyId(entry._id);
    setMessage("");
    try {
      const response = await api.patch(`/api/tracker/${entry._id}`, updates);
      setEntries((current) => current.map((item) => item._id === entry._id ? response.data.data.entry : item));
      setMessage("Application updated.");
    } catch (error) {
      setMessage(error.message || "Could not update this application.");
    } finally { setBusyId(""); }
  };

  const removeSaved = async (entry) => {
    setBusyId(entry._id);
    setMessage("");
    try {
      await api.delete(`/api/tracker/${entry._id}`);
      setEntries((current) => current.filter((item) => item._id !== entry._id || item.status !== "saved").map((item) => item._id === entry._id ? { ...item, isSaved: false } : item));
      setMessage("Removed from saved jobs.");
    } catch (error) {
      setMessage(error.message || "Could not remove this saved job.");
    } finally { setBusyId(""); }
  };

  if (authLoading || !user) return <main className="grid min-h-screen place-items-center bg-[#f7f8fc]"><LoadingState label="Loading your account…" /></main>;

  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-slate-900 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><Link href="/dashboard" className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-900"><ArrowLeft className="h-4 w-4" />Back to jobs</Link><h1 className="text-3xl font-bold tracking-tight">Saved jobs &amp; applications</h1><p className="mt-1 text-sm text-slate-500">Keep promising roles and track each application stage.</p></div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600"><Bookmark className="h-4 w-4 text-indigo-600" />{entries.length} tracked</div>
      </header>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter tracked jobs">
          {[["all", "All"], ["saved", "Saved jobs"], ["applications", "Applications"]].map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)} className={`rounded-xl px-4 py-2 text-sm font-medium ${filter === key ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{label}</button>)}
        </div>
        {message && <p role="status" className="rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-800">{message}</p>}
        {loading ? <LoadingState label="Loading saved jobs…" className="py-12" /> : visibleEntries.length === 0 ? <div className="rounded-xl border border-dashed border-slate-300 py-14 text-center"><Briefcase className="mx-auto mb-3 h-9 w-9 text-indigo-400" /><h2 className="font-semibold">Nothing here yet</h2><p className="mt-1 text-sm text-slate-500">Save a job from your dashboard to see it here.</p><Link href="/dashboard" className="mt-4 inline-block text-sm font-semibold text-indigo-700">Browse jobs</Link></div> : <div className="grid gap-4 md:grid-cols-2">
          {visibleEntries.map((entry) => <article key={entry._id} className="space-y-4 rounded-xl border border-slate-200 p-5">
            <div className="flex items-start justify-between gap-3"><div><span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold uppercase text-indigo-700">{entry.job.source}</span><h2 className="mt-2 text-lg font-semibold">{entry.job.title}</h2><p className="mt-1 font-medium text-indigo-700">{entry.job.company}</p></div>{typeof entry.job.matchScore === "number" && <span className="shrink-0 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-700">{entry.job.matchScore}% match</span>}</div>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500"><span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{entry.job.location || "Location not specified"}</span><span className="inline-flex items-center gap-1"><Briefcase className="h-3.5 w-3.5" />{entry.job.employmentType || entry.job.type || "Type not specified"}</span></div>
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4"><label className="flex flex-1 items-center gap-2 text-xs font-medium text-slate-500">Application status<select value={entry.status} disabled={busyId === entry._id} onChange={(event) => updateEntry(entry, { status: event.target.value })} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700">{statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>{entry.isSaved && <Button type="button" variant="ghost" size="sm" disabled={busyId === entry._id} onClick={() => removeSaved(entry)} aria-label={`Remove ${entry.job.title} from saved jobs`}><Trash2 className="h-4 w-4 text-slate-500" /></Button>}<a href={entry.job.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700">Open job <ExternalLink className="h-3.5 w-3.5" /></a></div>
            {entry.status !== "saved" && <div className="space-y-2"><label htmlFor={`notes-${entry._id}`} className="text-xs font-medium text-slate-600">Private notes</label><textarea id={`notes-${entry._id}`} value={notes[entry._id] || ""} onChange={(event) => setNotes((current) => ({ ...current, [entry._id]: event.target.value }))} maxLength={2000} rows={3} placeholder="Add interview details, follow-up dates, or other notes…" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20" /><div className="flex justify-end"><Button type="button" size="sm" variant="secondary" disabled={busyId === entry._id || (notes[entry._id] || "") === (entry.notes || "")} onClick={() => updateEntry(entry, { notes: notes[entry._id] || "" })}>Save notes</Button></div></div>}
            {entry.appliedAt && <p className="text-xs text-slate-400">Applied {new Date(entry.appliedAt).toLocaleDateString()}</p>}
          </article>)}
        </div>}
      </section>
    </div>
  </main>;
}
