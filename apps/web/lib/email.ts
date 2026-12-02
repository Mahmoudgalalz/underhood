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
