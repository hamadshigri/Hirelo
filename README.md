# Hirelo

Hirelo is an AI-assisted job discovery and recommendation platform. The frontend and Express API run as separate applications.

## Local setup

Requirements: Node.js 20.9 or newer and npm. Node.js 23 is installed on the current development machine.

1. Open one terminal in `backend` and run `npm install` once, then `npm run dev`.
2. Open another terminal in `frontend` and run `npm install` once, then `npm run dev`.
3. Visit <http://localhost:3000>. The home page shows whether the browser can reach the API.
4. Check the API directly at <http://localhost:5000/api/health>.

Run only one frontend dev server at a time. If Next.js reports that port 3000 is already in use, an earlier dev-server process is still running. Stop it with `Ctrl+C` in its terminal, or confirm the process is Hirelo's Node server before stopping it by PID.

To configure the backend, copy `backend/.env.example` to `backend/.env`, then set your Atlas `MONGODB_URI` and a random `JWT_SECRET` of at least 32 bytes. Generate a secret in PowerShell with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Keep `.env` private and never commit it. Restart the API after changing environment variables.

The backend requires a valid MongoDB URI and strong JWT secret at startup. Add `GEMINI_API_KEY` to enable resume analysis; Gemini is not required for job search. The dashboard's **Search worldwide** button uses JSearch only. It reads `RAPID_API_KEY` on the backend; the key is never sent to the browser. The current RapidAPI Basic plan lists 200 requests per month, hard-limited, and one request credit per page. Identical searches are cached for an hour. JSearch defaults to the US when no recognized country is given, so enter a country or supported city for targeted searches. Other collected Hirelo listings remain available through **Search Jobs**.

For production, set `NODE_ENV=production`, `MONGODB_URI`, a random `JWT_SECRET` of at least 32 bytes, and `FRONTEND_URL` to the exact HTTPS frontend origin(s). Set `COOKIE_SAME_SITE=none` for the separate Vercel and API domains; the cookie is then marked `Secure` and `HttpOnly`. Set `TRUST_PROXY_HOPS` to the exact number of trusted reverse proxies in front of Express (usually `1` on a single-proxy host); leave it at `0` for local development. Build the frontend with `NEXT_PUBLIC_API_URL` set to the HTTPS API URL. Production startup/build checks fail when these required database/origin/API URL settings are missing.

New accounts must verify their email before signing in; existing accounts remain verified by default. Verification links expire after 24 hours, and password-reset links expire after one hour. Configure `SENDGRID_API_KEY` and a verified `SENDGRID_FROM_EMAIL` in the backend deployment, and set `FRONTEND_URL` to the deployed frontend origin so account emails link to the correct pages. Users can request a password reset from the sign-in page.

Hirelo plans are a no-card 3-day trial, then recurring Stripe subscriptions at $5/week, $15/month, or $150/year (USD). New accounts start the trial at registration; existing accounts without billing history start a one-time trial on their first post-update billing check. After access expires, job search, listings, job alerts, and job notifications are gated while profiles and saved applications remain available. A canceled paid subscription remains active through its period. Users can switch to another plan immediately; Stripe prorates unused time, invoices the adjusted amount, and starts the new billing cycle without creating an overlapping subscription. Configure `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in `backend/.env` and the backend deployment environment. In Stripe, register `POST /api/billing/webhook` and subscribe to `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. Enable the Stripe Billing Portal so users can manage or cancel subscriptions.

The backend's `vercel.json` schedules feed refreshes at 00:00 and 12:00 Asia/Karachi time, followed by the daily job-alert email digest at 13:00. Deploy the `backend` directory as its own Vercel project (or configure it as the backend project's root directory), then add `CRON_SECRET` as a random secret in that project's Vercel environment settings. Scheduled requests are authenticated with this secret. Feed refreshes store new jobs and create matching in-app alerts; the digest sends opted-in email matches once a day. Vercel Hobby schedules have a delivery jitter window, so execution may be delayed by up to 15 minutes. On localhost, these Vercel schedules do not run; use the admin **Refresh feed** button to fetch jobs manually while developing.

Job recommendations use a local, explainable 0–100 fit score based on profile skills, target titles, experience, location/work mode, and employment type. Match details show the score breakdown, profile skills found in the listing, job tags to review, and mismatches. This is a profile-fit estimate, not a hiring probability; it does not make an LLM request for each job.

Users can save database and live-search listings and track applications at `/tracker`. Saved job snapshots remain available if a source listing disappears. Application stages (applied, interview, offer, rejected, and withdrawn) and private notes are stored per account.

The dashboard account menu links to `/settings`, where users can change their password, export their profile and Hirelo activity as JSON, or permanently delete their account. Deletion requires the current password and typing `DELETE`; any active Stripe subscription is canceled immediately before account data is removed. Account-related profile, tracker, alert, notification, and user records are removed in a MongoDB transaction. A Stripe cancellation failure prevents account deletion.

The dashboard shows profile completion and saved/application counts. Users can create up to three active job alerts by title, skills, location, remote preference, and employment type; paused alerts do not count toward the limit. Alerts match newly added listings during feed refreshes and create in-app notifications. Users can opt into one daily email digest per alert; configure `SENDGRID_API_KEY` and a verified `SENDGRID_FROM_EMAIL` in `backend/.env` to deliver them through SendGrid. Digest delivery is best-effort and does not interrupt job feed refresh. The bell opens the notification list, where unread items can be marked read or deleted.

Administrators can open `/admin` to review platform counts and recent activity, inspect the latest provider sync errors, manage user access and listings, and soft-deactivate duplicate or old jobs. The first administrator must be assigned `role: "admin"` directly in MongoDB. Account activation is checked on authenticated API requests, so deactivation takes effect for existing sessions too. Sync and cleanup tools are administrator-only; feed sync remains limited to once per hour.

The dashboard's manual **Refresh feed** remains admin-only and may be run once per hour. The production schedule runs independently every 12 hours. Arbeitnow supplies Europe-focused jobs and Hirelo links back to it as required by its [API terms](https://www.arbeitnow.com/terms/); its [API guide](https://www.arbeitnow.com/blog/job-board-api) asks commercial users to contact them, so confirm permission before commercial launch. SkillzDunya supplies Pakistan listings, including Islamabad; its [API documentation](https://skillzdunya.com/jobs-api) permits use with attribution and requires linking each listing to its canonical job page.

Remotive is not enabled while redistribution permission is unconfirmed. Completed feed passes upsert listings and deactivate missing ones; partial passes keep existing records active. JSearch serves live search results via RapidAPI; provider terms and quotas apply.
