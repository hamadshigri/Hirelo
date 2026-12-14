const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]));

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
        personalizations: [{ to: [{ email: to }], subject: `New jobs for your Hirelo alert: ${alertName}` }],
        from: { email: from, name: "Hirelo" },
        content: [{
          type: "text/html",
          value: `<div style="font-family:Arial,sans-serif;color:#172033"><h2>New jobs match “${escapeHtml(alertName)}”</h2><ul style="padding-left:20px">${list}</ul><p>You received this because email notifications are enabled for this Hirelo alert.</p></div>`,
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
