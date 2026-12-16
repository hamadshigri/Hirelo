import { PolicyLayout } from "@/components/legal/PolicyLayout";

export const metadata = {
  title: "Privacy Policy | Hirelo",
  description: "How Hirelo collects, uses, and shares personal information.",
};

export default function PrivacyPage() {
  return (
    <PolicyLayout
      title="Privacy Policy"
      description="This policy describes how Hirelo handles personal information when you create an account, build a profile, search for jobs, use alerts, or manage subscriptions."
    >
      <section>
        <h2>1. Information we collect</h2>
        <ul>
          <li><strong>Account information:</strong> email address, password hash, email verification status, account role, and account status.</li>
          <li><strong>Career profile:</strong> information you choose to add, such as your name, location, skills, experience, education, work preferences, career summary, and resume-derived details.</li>
          <li><strong>Activity and preferences:</strong> job searches, saved listings, application stages and notes, alert criteria, and notification settings.</li>
          <li><strong>Subscription information:</strong> plan, subscription status, billing dates, and Stripe customer or subscription identifiers. Stripe processes payment-card details; Hirelo does not store your full card number.</li>
        </ul>
      </section>
      <section>
        <h2>2. How we use information</h2>
        <p>We use information to operate accounts, personalize and explain job matches, provide search and alerts, store saved opportunities and application progress, process subscriptions, protect the service, and meet legal obligations.</p>
      </section>
      <section>
        <h2>3. Resume analysis</h2>
        <p>If you choose resume analysis, the PDF is sent to Google&apos;s Gemini service to extract career information you can review and add to your profile. The current analysis flow processes the uploaded PDF in memory and does not save that raw file as a Hirelo resume upload. Information you choose to save in your profile is stored with your account. Google processes the submitted file under its own service terms and privacy practices.</p>
      </section>
      <section>
        <h2>4. Service providers and job sources</h2>
        <p>We share only the information needed with providers that help deliver Hirelo:</p>
        <ul>
          <li>MongoDB Atlas stores account, profile, tracker, alert, and related service data.</li>
          <li>Vercel hosts the website and backend API.</li>
          <li>Stripe processes Checkout, subscription billing, and the customer billing portal.</li>
          <li>Google Gemini processes a resume PDF when you request resume analysis.</li>
          <li>SendGrid may deliver job-alert emails when enabled, and account verification or password-reset emails.</li>
          <li>JSearch through RapidAPI may receive search terms and location criteria used for worldwide job search.</li>
        </ul>
        <p className="mt-3">Job listings may also be supplied by external job sources. When you follow a listing, the destination site may collect information under its own privacy policy. Providers may process information in locations where they operate.</p>
      </section>
      <section>
        <h2>5. Cookies and security</h2>
        <p>Hirelo uses an essential HTTP-only authentication cookie to keep you signed in. We do not use that cookie to show advertising. We use reasonable safeguards to protect information, but no online service can guarantee absolute security.</p>
      </section>
      <section>
        <h2>6. Sharing and retention</h2>
        <p>We do not sell personal information. We may share information with the service providers listed above, when required by law, or when necessary to protect users, the service, or our legal rights. We keep account information while your account is active and as needed for service, security, legal, accounting, or dispute-resolution purposes.</p>
      </section>
      <section>
        <h2>7. Your choices and requests</h2>
        <p>You can review and update your profile, download a copy of your account data, or permanently delete your account from Account &amp; Privacy settings. Deleting your account removes your profile, saved jobs, applications, alerts, and notifications, and immediately cancels any linked active subscription. Account deletion does not automatically refund a payment or erase billing records retained by Stripe under its own policies. We may retain limited records where required by law or needed to resolve a payment, security, accounting, or legal issue.</p>
      </section>
      <section>
        <h2>8. Children</h2>
        <p>Hirelo is intended for people aged 18 or older. Accounts identified as belonging to someone under 18 may be restricted or removed.</p>
      </section>
      <section>
        <h2>9. Changes to this policy</h2>
        <p>We may update this policy as the service or applicable requirements change. The latest version will appear on this page with an updated date.</p>
      </section>
    </PolicyLayout>
  );
}
