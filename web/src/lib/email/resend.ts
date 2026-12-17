import "server-only";

// Email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
// The key is a server-only runtime setting (RESEND_API_KEY): never NEXT_PUBLIC_, never in git.
// Without a key nothing is sent and callers get a plain "email is off" answer.

const DEFAULT_FROM = "PLAR at Thompson Rivers University <info@plar.airl.ca>";
const TIMEOUT_MS = 10_000;

export type EmailResult = { ok: true; id: string } | { ok: false; error: string };

export type EmailMessage = {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  /** Resend ignores a repeat with the same key for 24 hours, so a retried action can't send twice. */
  idempotencyKey?: string;
};

export function emailSettings() {
  return {
    enabled: Boolean(process.env.RESEND_API_KEY),
    from: process.env.EMAIL_FROM || DEFAULT_FROM,
    replyTo: process.env.EMAIL_REPLY_TO || undefined,
  };
}

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
export const isEmail = (s: string) => EMAIL.test(s) && s.length <= 254;

export async function sendEmail(m: EmailMessage): Promise<EmailResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "Email is off: no Resend key is set on this server." };
  const to = Array.isArray(m.to) ? m.to : [m.to];
  if (!to.length || to.length > 50 || !to.every(isEmail)) return { ok: false, error: "That isn't a valid email address." };

  const { from, replyTo } = emailSettings();
  const body = { from, to, subject: m.subject, text: m.text, ...(m.html ? { html: m.html } : {}), ...((m.replyTo ?? replyTo) ? { reply_to: m.replyTo ?? replyTo } : {}) };

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(m.idempotencyKey ? { "Idempotency-Key": m.idempotencyKey } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (res.ok && data.id) return { ok: true, id: data.id };
    // Log the provider's reason for the server log; show people a plain message.
    console.error(`[email] Resend refused (${res.status} ${data.name ?? ""}): ${data.message ?? "no message"}`);
    if (res.status === 429) return { ok: false, error: "Too many emails just now. Try again in a minute." };
    if (res.status === 401 || res.status === 403) return { ok: false, error: "The email service refused this server's key, or the sending domain isn't verified yet." };
    return { ok: false, error: "The email service didn't accept that message." };
  } catch (e) {
    console.error("[email] Resend unreachable:", e instanceof Error ? e.message : e);
    return { ok: false, error: "The email service couldn't be reached. Try again shortly." };
  }
}
