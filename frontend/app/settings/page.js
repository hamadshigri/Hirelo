"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, KeyRound, ShieldAlert, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { LoadingState } from "@/components/ui/LoadingState";
import { api } from "@/lib/api";

export default function AccountSettingsPage() {
  const router = useRouter();
  const { user, loading: authLoading, updateUser } = useAuth();
  const { addToast } = useToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) router.replace("/login");
  }, [authLoading, user, router]);

  const changePassword = async (event) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      addToast("error", "The new passwords do not match.");
      return;
    }

    setChangingPassword(true);
    try {
      await api.post("/api/auth/change-password", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      addToast("success", "Your password has been updated.");
    } catch (error) {
      addToast("error", error.message || "Could not update your password.");
    } finally {
      setChangingPassword(false);
    }
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const response = await api.get("/api/users/data-export", { responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `hirelo-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      addToast("success", "Your Hirelo data download is ready.");
    } catch (error) {
      addToast("error", error.message || "Could not export your account data.");
    } finally {
      setExporting(false);
    }
  };

  const deleteAccount = async (event) => {
    event.preventDefault();
    if (deleteConfirmation !== "DELETE") {
      addToast("error", "Type DELETE exactly to confirm account deletion.");
      return;
    }

    setDeleting(true);
    try {
      await api.delete("/api/users/account", {
        data: { currentPassword: deletePassword, confirmation: deleteConfirmation },
      });
      updateUser(null);
      addToast("success", "Your account and Hirelo data have been deleted.");
      router.replace("/");
    } catch (error) {
      addToast("error", error.message || "Could not delete your account.");
      setDeleting(false);
    }
  };

  if (authLoading || !user) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f7f8fc] px-6">
        <LoadingState label="Loading account settings…" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f8fc] px-5 py-8 text-slate-950 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-900">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to dashboard
        </Link>
        <header className="mt-7">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600">Account &amp; privacy</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Your settings</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">Manage sign-in security and take a copy of your Hirelo data.</p>
        </header>

        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold">Sign-in details</h2>
              <p className="mt-1 text-sm text-slate-600">{user.email}</p>
              <p className="mt-1 text-xs text-slate-500">{user.emailVerified === false ? "Email not verified" : "Email verified"}</p>
            </div>
          </div>
          <form onSubmit={changePassword} className="mt-6 grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2 sm:col-span-2">
              <span className="text-sm font-semibold text-slate-700">Current password</span>
              <Input type="password" autoComplete="current-password" minLength={8} maxLength={72} required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-semibold text-slate-700">New password</span>
              <Input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-semibold text-slate-700">Confirm new password</span>
              <Input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" loading={changingPassword}>Update password</Button>
            </div>
          </form>
        </section>

        <section className="mt-5 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
              <Download className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-semibold">Download your data</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">Get a JSON copy of your profile, saved jobs, applications, alerts, notifications, and subscription summary.</p>
            </div>
          </div>
          <Button type="button" variant="secondary" onClick={exportData} loading={exporting} className="shrink-0">
            Download JSON
          </Button>
        </section>

        <section className="mt-5 rounded-2xl border border-rose-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-semibold text-rose-900">Delete your account</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">This permanently deletes your profile, saved jobs, applications, alerts, and notifications. Any active Stripe subscription will be canceled immediately. You will lose paid access right away; no automatic refund is issued.</p>
            </div>
          </div>
          <form onSubmit={deleteAccount} className="mt-6 space-y-4">
            <label className="block space-y-2">
              <span className="text-sm font-semibold text-slate-700">Current password</span>
              <Input type="password" autoComplete="current-password" minLength={8} maxLength={72} required value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-semibold text-slate-700">Type DELETE to confirm</span>
              <Input autoComplete="off" required value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} />
            </label>
            <Button type="submit" variant="destructive" loading={deleting} disabled={deleteConfirmation !== "DELETE"}>
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Permanently delete account
            </Button>
          </form>
        </section>
      </div>
    </main>
  );
}
