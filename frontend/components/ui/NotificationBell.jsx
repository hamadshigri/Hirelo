"use client";

import { useState } from "react";
import { Bell, Check, ExternalLink, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { LoadingState } from "@/components/ui/LoadingState";

export function NotificationBell({ unreadCount = 0, onUnreadCountChange }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notifications, setNotifications] = useState([]);

  const loadNotifications = async () => {
    setOpen((current) => !current);
    if (open) return;
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/api/notifications");
      const items = response.data.data || [];
      setNotifications(items);
      onUnreadCountChange?.(items.filter((item) => !item.read).length);
    } catch (requestError) {
      setError(requestError.message || "Could not load notifications.");
    } finally { setLoading(false); }
  };

  const markRead = async (notification) => {
    try {
      await api.patch(`/api/notifications/${notification._id}/read`);
      setNotifications((items) => items.map((item) => item._id === notification._id ? { ...item, read: true } : item));
      if (!notification.read) onUnreadCountChange?.(Math.max(0, unreadCount - 1));
    } catch (requestError) { setError(requestError.message || "Could not update notification."); }
  };

  const remove = async (notification) => {
    try {
      await api.delete(`/api/notifications/${notification._id}`);
      setNotifications((items) => items.filter((item) => item._id !== notification._id));
      if (!notification.read) onUnreadCountChange?.(Math.max(0, unreadCount - 1));
    } catch (requestError) { setError(requestError.message || "Could not delete notification."); }
  };

  return <div className="relative">
    <button type="button" onClick={loadNotifications} aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`} aria-haspopup="dialog" aria-expanded={open} className="relative rounded-xl p-2.5 text-slate-600 transition hover:bg-slate-100 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
      <Bell className="h-5 w-5" />{unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-indigo-600 px-1 text-center text-[10px] font-bold leading-4 text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}
    </button>
    {open && <section role="dialog" aria-label="Notifications" className="absolute right-0 top-full z-50 mt-2 max-h-[min(75vh,34rem)] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 shadow-xl shadow-slate-900/10">
      <div className="flex items-center justify-between px-1 pb-2"><h2 className="font-semibold text-slate-900">Notifications</h2><button type="button" onClick={() => setOpen(false)} className="text-xs font-medium text-slate-500 hover:text-slate-900">Close</button></div>
      {error && <p role="alert" className="mb-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{error}</p>}
      {loading ? <LoadingState label="Loading notifications…" className="p-5" /> : notifications.length === 0 ? <p className="p-5 text-center text-sm text-slate-500">You’re all caught up.</p> : <ul className="space-y-2">{notifications.map((item) => <li key={item._id} className={`rounded-xl border p-3 ${item.read ? "border-slate-100 bg-white" : "border-indigo-100 bg-indigo-50/50"}`}>
        <div className="flex items-start justify-between gap-2"><p className="text-sm font-semibold text-slate-800">{item.title}</p>{!item.read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-600" aria-label="Unread" />}</div>
        <p className="mt-1 text-xs leading-5 text-slate-600">{item.message}</p>
        <div className="mt-2 flex items-center gap-3">{item.actionUrl && <a href={item.actionUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700">Open listing <ExternalLink className="h-3 w-3" /></a>}{!item.read && <button type="button" onClick={() => markRead(item)} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"><Check className="h-3 w-3" />Mark read</button>}<button type="button" onClick={() => remove(item)} aria-label="Delete notification" className="ml-auto rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></div>
      </li>)}</ul>}
    </section>}
  </div>;
}
