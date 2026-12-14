import { OnboardingForm } from "@/components/onboarding/OnboardingForm";

export const metadata = {
  title: "Your Profile | Hirelo",
};

export default function OnboardingPage() {
  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#eef2ff,_#f8fafc_50%)] px-4 py-8 sm:px-6 sm:py-12">
      <OnboardingForm />
    </main>
  );
}