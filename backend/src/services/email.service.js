import { ApiError } from "../utils/ApiError.js";

const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]));

export async function sendTransactionalEmail({ to, subject, text, html }) {
  const apiKey = process.env.SENDGRID_API_KEY;
  const from = process.env.SENDGRID_FROM_EMAIL;
  if (!apiKey || !from) {
    throw new ApiError(503, "Email delivery is not configured.");
  }

  let response;
  try {
    response = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: { email: from, name: "Hirelo" },
        personalizations: [{ to: [{ email: to }], subject }],
        content: [
          { type: "text/plain", value: text },
          { type: "text/html", value: html },
        ],
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    console.error("Transactional email could not be delivered:", error.name || "Error");
    throw new ApiError(503, "Email delivery is temporarily unavailable.");
  }

  if (!response.ok) {
    console.error("Transactional email provider rejected a message:", response.status);
    throw new ApiError(503, "Email delivery is temporarily unavailable.");
  }
}

function safeJobUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

export async function sendJobAlertEmail({ to, alertName, jobs }) {
  const apiKey = process.env.SENDGRID_API_KEY;
  const from = process.env.SENDGRID_FROM_EMAIL;
  if (!apiKey || !from || !to || !jobs?.length) return { sent: false, reason: "not_configured" };

  const list = jobs.slice(0, 10).map((job) => {
    const link = safeJobUrl(job.url);
    const title = escapeHtml(job.title);
    const company = escapeHtml(job.company);
    const location = escapeHtml(job.location || "Location not specified");
    return `<li style="margin:0 0 18px"><strong>${title}</strong><br>${company} · ${location}${link ? `<br><a href="${escapeHtml(link)}">View job</a>` : ""}</li>`;
  }).join("");

  try {
    const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        personalizations: [{ to: [{ email: to }], subject: `Your daily Hirelo job alert: ${alertName}` }],
        from: { email: from, name: "Hirelo" },
        content: [{
          type: "text/html",
          value: `<div style="font-family:Arial,sans-serif;color:#172033"><h2>Your daily job digest for “${escapeHtml(alertName)}”</h2><ul style="padding-left:20px">${list}</ul><p>You received this because daily email digests are enabled for this Hirelo alert.</p></div>`,
        }],
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.error("Job alert email provider rejected a message:", response.status);
      return { sent: false, reason: "provider_error" };
    }
    return { sent: true };
  } catch (error) {
    console.error("Job alert email could not be delivered:", error.name || "Error");
    return { sent: false, reason: "delivery_error" };
  }
}
