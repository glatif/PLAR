"use server";

import { getViewer } from "@/lib/auth";
import { isEmail, sendEmail } from "@/lib/email/resend";
import type { StepState } from "@/app/workspace/flow-actions";

// Admin → Testing → Email: sends one short test message, so an admin can check the sending setup.

export async function sendTestEmail(_p: StepState, f: FormData): Promise<StepState> {
  const viewer = await getViewer();
  if (!viewer?.roles.includes("admin")) return { error: "Only an admin can send a test email." };
  const to = String(f.get("to") ?? "").trim();
  if (!isEmail(to)) return { error: "Enter a valid email address." };

  const sent = new Date().toLocaleString("en-CA", { timeZone: "America/Vancouver", dateStyle: "medium", timeStyle: "short" });
  const text = `This is a test email from the PLAR platform, sent by ${viewer.name} on ${sent} (Pacific time).\n\nIf you can read this, the platform can send email. There's nothing you need to do.`;
  const html = `<div style="font-family:Geist,Arial,sans-serif;font-size:15px;line-height:22px;color:#1c1917"><p style="margin:0 0 12px">This is a test email from the PLAR platform, sent by ${escape(viewer.name)} on ${escape(sent)} (Pacific time).</p><p style="margin:0">If you can read this, the platform can send email. There&rsquo;s nothing you need to do.</p></div>`;

  const r = await sendEmail({ to, subject: "PLAR test email", text, html });
  return r.ok ? { ok: true, message: `Sent to ${to}. Resend message ${r.id}.` } : { error: r.error };
}

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
