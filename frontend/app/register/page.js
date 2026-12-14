import { AuthCard } from "@/components/ui/AuthCard";

export const metadata = { title: "Create your account — Hirelo" };

export default function RegisterPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f7f8fc] px-5 py-10 sm:px-8">
      <div className="pointer-events-none absolute -left-28 top-10 h-80 w-80 rounded-full bg-indigo-200/50 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-emerald-100/60 blur-3xl" />
      <AuthCard mode="register" />
    </main>
  );
}
