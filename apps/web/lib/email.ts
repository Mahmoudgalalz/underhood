import { cf } from "./env";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// DESIGN-GAP: design/email/magic-link.html (D5) replaces this minimal template.
// Email clients need inline colors; these mirror tokens (bg.base, text.primary, brand.amber).
// The hex check skips this file's generated palette import, so we read from tokens instead.
import { tokens } from "@underhood/ui/tokens";

export function magicLinkEmail(url: string) {
  const c = tokens.color;
  const html = `<!doctype html><html><body style="margin:0;background:${c.bg.base};font-family:Inter,Arial,sans-serif;color:${c.text.primary}">
<table width="100%" cellpadding="0" cellspacing="0" style="background:${c.bg.base}"><tr><td align="center" style="padding:40px 16px">
<table width="480" cellpadding="0" cellspacing="0" style="background:${c.bg.raised};border:1px solid ${c.border.default};border-radius:16px">
<tr><td style="padding:32px">
<p style="margin:0 0 24px;font-size:20px;font-weight:600">Underhood</p>
<p style="margin:0 0 24px;font-size:15px;line-height:24px">Here's your sign-in link. It works for 15 minutes, once.</p>
<a href="${esc(url)}" style="display:inline-block;background:${c.brand.amber};color:${c.text["on-amber"]};padding:14px 24px;border-radius:10px;font-weight:600;text-decoration:none">Sign in to Underhood</a>
<p style="margin:24px 0 0;font-size:13px;line-height:20px;color:${c.text.secondary}">Or paste this link into your browser:<br><span style="word-break:break-all">${esc(url)}</span></p>
<p style="margin:24px 0 0;font-size:13px;color:${c.text.secondary}">If you didn't ask for this, you can ignore it.</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = `Your Underhood sign-in link (works for 15 minutes, once):\n\n${url}\n\nIf you didn't ask for this, you can ignore it.`;
  return { subject: "Your Underhood sign-in link", html, text };
}

export async function sendEmail(to: string, msg: { subject: string; html: string; text: string }) {
  const env = cf();
  if (!env.RESEND_API_KEY) {
    // No key (local dev, or staging before Resend is set up): log the message so the link is usable.
    console.log(`[email] to=${to} subject="${msg.subject}"\n${msg.text}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM, to, subject: msg.subject, html: msg.html, text: msg.text }),
  });
  if (!res.ok) throw new Error(`email failed: ${res.status}`);
}

/**
 * The opt-in retention emails share one plain layout: a line of context, one amber button, the
 * link as text, and a footer that says why you got it and links to the switch in Settings.
 */
function noticeEmail(o: { subject: string; lead: string; body: string; cta: string; url: string; why: string; settingsUrl: string }) {
  const c = tokens.color;
  const html = `<!doctype html><html><body style="margin:0;background:${c.bg.base};font-family:Inter,Arial,sans-serif;color:${c.text.primary}">
<table width="100%" cellpadding="0" cellspacing="0" style="background:${c.bg.base}"><tr><td align="center" style="padding:40px 16px">
<table width="480" cellpadding="0" cellspacing="0" style="background:${c.bg.raised};border:1px solid ${c.border.default};border-radius:16px">
<tr><td style="padding:32px">
<p style="margin:0 0 8px;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:${c.text.secondary}">${esc(o.lead)}</p>
<p style="margin:0 0 24px;font-size:20px;line-height:28px;font-weight:600">${esc(o.body)}</p>
<a href="${esc(o.url)}" style="display:inline-block;background:${c.brand.amber};color:${c.text["on-amber"]};padding:14px 24px;border-radius:10px;font-weight:600;text-decoration:none">${esc(o.cta)}</a>
<p style="margin:24px 0 0;font-size:13px;line-height:20px;color:${c.text.secondary}">Or paste this link into your browser:<br><span style="word-break:break-all">${esc(o.url)}</span></p>
<p style="margin:24px 0 0;font-size:13px;line-height:20px;color:${c.text.secondary}">${esc(o.why)} <a href="${esc(o.settingsUrl)}" style="color:${c.text.secondary}">Turn it off in Settings</a>.</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = `${o.lead}\n\n${o.body}\n\n${o.cta}: ${o.url}\n\n${o.why} Turn it off in Settings: ${o.settingsUrl}`;
  return { subject: o.subject, html, text };
}

export function incidentEmail(appUrl: string, incidentId: string, symptom: string) {
  return noticeEmail({
    subject: "Incident in your city",
    lead: "Incident in your city",
    body: symptom,
    cta: "Trace it",
    url: `${appUrl}/incident/${incidentId}`,
    why: "You asked for one email when an incident fires in your Underhood city.",
    settingsUrl: `${appUrl}/settings`,
  });
}

export function onCallEmail(appUrl: string, symptom: string) {
  return noticeEmail({
    subject: "On call: a building in your city is degrading",
    lead: "On call this week · 2 minutes",
    body: symptom,
    cta: "Find the patch",
    url: `${appUrl}/oncall`,
    why: "You turned on the weekly on-call digest. It only comes while you've played in the last 30 days.",
    settingsUrl: `${appUrl}/settings`,
  });
}
