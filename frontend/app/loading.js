import { LoadingState } from "@/components/ui/LoadingState";

export default function Loading() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f8fc] px-6">
      <LoadingState label="Loading Hirelo…" />
    </main>
  );
}
