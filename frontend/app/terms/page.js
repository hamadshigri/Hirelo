import Link from "next/link";
import { PolicyLayout } from "@/components/legal/PolicyLayout";

export const metadata = {
  title: "Terms of Service | Hirelo",
  description: "Terms for using Hirelo job discovery, matching, and application tracking.",
};

export default function TermsPage() {
  return (
    <PolicyLayout
      title="Terms of Service"
      description="These terms explain the rules for using Hirelo's job discovery, profile matching, alerts, and application-tracking services."
    >
      <section>
        <h2>1. Who can use Hirelo</h2>
        <p>You must be at least 18 years old and able to enter into a binding agreement to create an account or use paid features. By using Hirelo, you confirm that the information you provide is accurate and that you will keep it reasonably up to date.</p>
      </section>
      <section>
        <h2>2. The service</h2>
        <p>Hirelo helps you organize your career profile, discover job listings, compare listings with your stated preferences, receive job alerts, save opportunities, and track applications. Recommendations are estimates based on the information available to Hirelo and the details in your profile. They are not hiring decisions, guarantees of eligibility, or promises of employment.</p>
        <p className="mt-3">Job listings may come from third-party sources and can change, expire, or contain errors. You are responsible for reviewing the original listing and applying through the employer or source site. Hirelo does not control employers, make hiring decisions, or guarantee that a listing remains available.</p>
      </section>
      <section>
        <h2>3. Accounts and acceptable use</h2>
        <ul>
          <li>Keep your login credentials secure and notify us if you suspect unauthorized account access.</li>
          <li>Only upload resumes and submit information that you have the right to use and share.</li>
          <li>Do not use Hirelo to break the law, interfere with the service, access another user&apos;s account, or submit malicious or misleading content.</li>
          <li>Do not attempt to scrape, disrupt, reverse engineer, or overload the service or its providers.</li>
        </ul>
        <p className="mt-3">We may restrict or suspend access if necessary to protect a user&apos;s account, the service, or comply with law. Where reasonably possible, we will provide notice and an explanation.</p>
      </section>
      <section>
        <h2>4. Free trial and subscriptions</h2>
        <p>Eligible new accounts receive a three-day free trial without a payment method. The trial does not automatically convert into a paid subscription. To continue paid access, you must choose a paid plan and complete payment through Stripe Checkout.</p>
        <p className="mt-3">Paid plans are recurring subscriptions priced in USD: $5 per week, $15 per month, or $150 per year. A paid plan renews automatically at the end of each billing period until you cancel it. You can manage or cancel through the billing portal linked from the pricing page. Cancellation stops future renewal; access normally remains available until the end of the current paid period.</p>
        <p className="mt-3">If you switch plans during a paid period, the new plan can take effect immediately. Stripe calculates a credit for unused time on the previous plan and invoices the adjusted amount; the billing cycle then restarts. The amount due is determined by Stripe at the time of the change.</p>
      </section>
      <section>
        <h2>5. Payments and refunds</h2>
        <p>Payments are processed by Stripe. Hirelo does not receive or store your full card number. Refunds are handled under the <Link href="/refund-policy">Refund Policy</Link> and any rights that cannot be waived under applicable law.</p>
      </section>
      <section>
        <h2>6. Your content and privacy</h2>
        <p>You keep ownership of the profile information, resume content, notes, and other material you submit. You allow Hirelo to process that content as needed to provide the features you request, such as profile matching, resume extraction, job alerts, and application tracking. Our handling of personal information is described in the <Link href="/privacy">Privacy Policy</Link>.</p>
      </section>
      <section>
        <h2>7. Third-party services and links</h2>
        <p>Hirelo may rely on third-party providers for hosting, storage, payments, email, resume analysis, and job listings. External sites and providers have their own terms and privacy practices. Hirelo is not responsible for third-party content or services outside its control.</p>
      </section>
      <section>
        <h2>8. Service availability and liability</h2>
        <p>We work to keep Hirelo available and accurate, but the service and job data are provided on an as-available basis. To the extent allowed by applicable law, Hirelo disclaims implied warranties and is not liable for indirect or consequential losses, lost employment opportunities, or decisions made based on a listing or recommendation. Nothing in these terms limits liability that cannot legally be excluded.</p>
      </section>
      <section>
        <h2>9. Changes and governing law</h2>
        <p>We may update these terms as Hirelo changes. We will update the date above when we publish a revision. These terms are governed by the laws of Pakistan, subject to any mandatory consumer protections that apply to you.</p>
      </section>
    </PolicyLayout>
  );
}
