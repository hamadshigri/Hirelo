"use client";

import { useState } from "react";
import { Flag, X } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";

const reasons = [
  ["expired", "Job is expired or already filled"],
  ["broken_link", "Application link is broken"],
  ["duplicate", "Duplicate listing"],
  ["misleading", "Listing is misleading or inaccurate"],
];

export function JobReportButton({ jobId }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("expired");
  const [details, setDetails] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const submitReport = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    try {
      await api.post("/api/jobs/reports", {
        jobId,
        reason,
        ...(details.trim() ? { details: details.trim() } : {}),
      });
      setSubmitted(true);
      setOpen(false);
    } catch (error) {
      setMessage(error.message || "Could not submit your report.");
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return <span role="status" className="inline-flex items-center gap-1 text-xs text-emerald-700"><Flag className="h-3.5 w-3.5" />Reported</span>;
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => { setOpen((current) => !current); setMessage(""); }}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-indigo-700"
      >
        <Flag className="h-3.5 w-3.5" />Report issue
      </button>
      {open && <form onSubmit={submitReport} className="absolute bottom-full right-0 z-30 mb-2 w-72 space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xl">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-slate-900">Report this listing</p>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close report form" className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <label className="block text-xs font-medium text-slate-600">
          What is wrong?
          <select value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
            {reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="block text-xs font-medium text-slate-600">
          More details (optional)
          <textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={300} rows={2} className="mt-1.5 w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700" />
        </label>
        {message && <p role="alert" className="text-xs text-rose-700">{message}</p>}
        <Button type="submit" size="sm" loading={loading} className="w-full">Send report</Button>
      </form>}
    </div>
  );
}
