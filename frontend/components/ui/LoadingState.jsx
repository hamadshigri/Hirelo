import { LoaderCircle } from "lucide-react";

export function LoadingState({ label = "Loading…", className = "" }) {
  return (
    <div role="status" aria-live="polite" className={`flex items-center justify-center gap-3 text-sm text-slate-500 ${className}`}>
      <LoaderCircle aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin text-indigo-600" />
      <span>{label}</span>
    </div>
  );
}
