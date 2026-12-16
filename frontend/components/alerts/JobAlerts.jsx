"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, Mail, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { LoadingState } from "@/components/ui/LoadingState";

const initialForm = { name: "", title: "", skills: "", location: "", remoteOnly: false, employmentType: "", emailEnabled: false };

export function JobAlerts({ canCreate = true }) {
  const [alerts, setAlerts] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [maxActiveAlerts, setMaxActiveAlerts] = useState(3);

  useEffect(() => {
    let active = true;
    api.get("/api/alerts")
      .then((response) => {
        if (active) {
          setAlerts(response.data.data.alerts || []);
          setMaxActiveAlerts(response.data.data.maxActiveAlerts || 3);
        }
      })
      .catch((error) => {
        if (active) setMessage(error.message || "Could not load your job alerts.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const createAlert = async (event) => {
    event.preventDefault();
    if (alerts.filter((alert) => alert.isActive).length >= maxActiveAlerts) {
      setMessage(`You can have up to ${maxActiveAlerts} active alerts. Pause or delete one before adding another.`);
      return;
    }
    const criteria = {
      ...(form.title.trim() ? { title: form.title.trim() } : {}),
      ...(form.skills.trim() ? { skills: form.skills.split(",").map((skill) => skill.trim()).filter(Boolean).slice(0, 10) } : {}),
      ...(form.location.trim() ? { location: form.location.trim() } : {}),
      ...(form.remoteOnly ? { remoteOnly: true } : {}),
      ...(form.employmentType ? { employmentType: form.employmentType } : {}),
    };
    if (!Object.keys(criteria).length) { setMessage("Choose at least one alert filter."); return; }
    setSaving(true);
    setMessage("");
    try {
      const response = await api.post("/api/alerts", { name: form.name.trim() || form.title.trim() || "My job alert", criteria, emailEnabled: form.emailEnabled });
      setAlerts((current) => [response.data.data.alert, ...current]);
      setForm(initialForm);
      setMessage(form.emailEnabled ? "Alert created. Matching jobs will appear in-app, with one daily digest for this alert." : "Alert created. You’ll get an in-app notification when a new synced job matches.");
    } catch (error) { setMessage(error.message || "Could not create this alert."); }
    finally { setSaving(false); }
  };

  const toggleAlert = async (alert) => {
    try {
      const response = await api.patch(`/api/alerts/${alert._id}`, { isActive: !alert.isActive });
      setAlerts((current) => current.map((item) => item._id === alert._id ? response.data.data.alert : item));
    } catch (error) { setMessage(error.message || "Could not update this alert."); }
  };

  const toggleEmail = async (alert) => {
    try {
      const response = await api.patch(`/api/alerts/${alert._id}`, { emailEnabled: !alert.emailEnabled });
      setAlerts((current) => current.map((item) => item._id === alert._id ? response.data.data.alert : item));
    } catch (error) { setMessage(error.message || "Could not update email notifications."); }
  };

  const deleteAlert = async (alert) => {
    try {
      await api.delete(`/api/alerts/${alert._id}`);
      setAlerts((current) => current.filter((item) => item._id !== alert._id));
    } catch (error) { setMessage(error.message || "Could not delete this alert."); }
  };

  const setField = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.type === "checkbox" ? event.target.checked : event.target.value }));
  const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15";
  const activeAlertCount = alerts.filter((alert) => alert.isActive).length;
  const reachedAlertLimit = activeAlertCount >= maxActiveAlerts;

  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
    <div className="flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 text-lg font-semibold"><BellRing className="h-5 w-5 text-indigo-600" />Job alerts</h2><p className="mt-1 text-sm text-slate-500">Get in-app alerts when newly synced jobs match your filters.</p></div><span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{activeAlertCount}/{maxActiveAlerts} active</span></div>
    {message && <p role="status" className="rounded-lg bg-indigo-50 px-3 py-2 text-xs leading-5 text-indigo-800">{message}</p>}
    {canCreate ? <form onSubmit={createAlert} className="grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-2">
      <input value={form.name} onChange={setField("name")} maxLength={100} placeholder="Alert name (optional)" aria-label="Alert name" className={inputClass} />
      <input value={form.title} onChange={setField("title")} maxLength={120} placeholder="Job title keyword" aria-label="Job title keyword" className={inputClass} />
      <input value={form.skills} onChange={setField("skills")} placeholder="Skills, comma separated" aria-label="Skills" className={inputClass} />
      <input value={form.location} onChange={setField("location")} maxLength={120} placeholder="City or country" aria-label="Location" className={inputClass} />
      <select value={form.employmentType} onChange={setField("employmentType")} aria-label="Employment type" className={inputClass}><option value="">Any employment type</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="internship">Internship</option><option value="temporary">Temporary</option></select>
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-4"><label className="inline-flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={form.remoteOnly} onChange={setField("remoteOnly")} className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />Remote jobs only</label><label className="inline-flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={form.emailEnabled} onChange={setField("emailEnabled")} className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />Email me a daily digest</label></div><Button type="submit" size="sm" loading={saving} disabled={reachedAlertLimit}><Plus className="h-4 w-4" />Create alert</Button></div>
      {reachedAlertLimit && <p className="text-xs text-amber-700 md:col-span-2">You’ve reached the limit of {maxActiveAlerts} active alerts. Pause or delete one to create another.</p>}
    </form> : <p className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-sm text-indigo-900">A subscription is required to create alerts and receive job matches. <Link href="/pricing" className="font-semibold underline underline-offset-2">View plans</Link></p>}
    {loading ? <LoadingState label="Loading alerts…" className="py-2" /> : alerts.length === 0 ? <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">No alerts yet. Add a title, skill, location, or another filter above.</p> : <ul className="divide-y divide-slate-100">{alerts.map((alert) => <li key={alert._id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{alert.name}</p><p className="mt-0.5 truncate text-xs text-slate-500">{[alert.criteria.title, ...(alert.criteria.skills || []), alert.criteria.location, alert.criteria.remoteOnly ? "Remote" : "", alert.criteria.employmentType].filter(Boolean).join(" · ")}</p></div><div className="flex shrink-0 items-center gap-2"><button type="button" onClick={() => toggleEmail(alert)} aria-label={`${alert.emailEnabled ? "Disable" : "Enable"} daily digest for ${alert.name}`} aria-pressed={Boolean(alert.emailEnabled)} title={alert.emailEnabled ? "Daily digest enabled" : "Daily digest disabled"} className={`rounded-full p-2 ${alert.emailEnabled ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-400"}`}><Mail className="h-4 w-4" /></button><button type="button" onClick={() => toggleAlert(alert)} aria-label={`${alert.isActive ? "Pause" : "Activate"} ${alert.name}`} aria-pressed={alert.isActive} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${alert.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{alert.isActive ? "Active" : "Paused"}</button><button type="button" onClick={() => deleteAlert(alert)} aria-label={`Delete ${alert.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></div></li>)}</ul>}
    <p className="text-[11px] leading-4 text-slate-400">Matching jobs are checked when connected feeds refresh. Each email-enabled alert gets one daily digest after the 12:00 Pakistan-time feed refresh. Email delivery requires SendGrid configuration.</p>
  </section>;
}
