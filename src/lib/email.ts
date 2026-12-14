// Minimal Resend client over fetch (no SDK dependency).
// https://resend.com/docs/api-reference

const RESEND_API = "https://api.resend.com";

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

async function resend(path: string, body: unknown): Promise<void> {
  const res = await fetch(`${RESEND_API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Resend ${path} failed: ${res.status} ${await res.text()}`);
  }
}

export async function sendEmail(msg: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  await resend("/emails", {
    from: process.env.EMAIL_FROM,
    to: [msg.to],
    reply_to: process.env.EMAIL_REPLY_TO || undefined,
    subject: msg.subject,
    html: msg.html,
    text: msg.text,
  });
}

export function audienceConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_AUDIENCE_ID);
}

export async function addContact(email: string): Promise<void> {
  await resend(`/audiences/${process.env.RESEND_AUDIENCE_ID}/contacts`, {
    email,
    unsubscribed: false,
  });
}
