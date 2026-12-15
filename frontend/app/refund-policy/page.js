import { PolicyLayout } from "@/components/legal/PolicyLayout";

export const metadata = {
  title: "Cancellation and Refund Policy | Hirelo",
  description: "How Hirelo trials, subscription renewals, cancellations, plan changes, and refunds work.",
};

export default function RefundPolicyPage() {
  return (
    <PolicyLayout
      title="Cancellation and Refund Policy"
      description="This policy explains Hirelo's free trial, recurring plans, cancellation, immediate plan changes, and refund approach."
    >
      <section>
        <h2>1. Free trial</h2>
        <p>Eligible new accounts receive three days of access without entering a payment method. The trial does not automatically become a paid subscription. When the trial expires, paid job-search features are locked unless you choose and purchase a paid plan.</p>
      </section>
      <section>
        <h2>2. Paid plans and renewal</h2>
        <p>Paid subscriptions are billed in USD at $5 per week, $15 per month, or $150 per year. Each plan renews automatically for the same period until canceled. Payments are processed by Stripe.</p>
      </section>
      <section>
        <h2>3. Cancel a subscription</h2>
        <p>You can cancel through the Manage billing link on the pricing page. Cancellation stops future renewal; access remains available until the end of the current paid period. You can also choose another available plan while your subscription is active.</p>
      </section>
      <section>
        <h2>4. Switching plans</h2>
        <p>A plan change takes effect immediately. Stripe calculates a prorated credit for unused time on the previous plan, applies it to the new plan&apos;s invoice, and starts a new billing cycle. The final amount is calculated by Stripe and shown in the billing process.</p>
      </section>
      <section>
        <h2>5. Refunds</h2>
        <p>Except where applicable law requires otherwise, subscription payments are not refundable. We will review requests for duplicate or incorrect charges. If you believe a charge is wrong, contact us promptly at <a href="mailto:info@hirelo.com">info@hirelo.com</a> with the account email and relevant Stripe receipt or invoice details. Do not send full card numbers or security codes.</p>
      </section>
      <section>
        <h2>6. Contact</h2>
        <p>For cancellation or billing help, email <a href="mailto:info@hirelo.com">info@hirelo.com</a>. We may ask for information needed to locate the transaction and verify the account.</p>
      </section>
    </PolicyLayout>
  );
}
