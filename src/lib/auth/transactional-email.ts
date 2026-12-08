/**
 * Kida transactional email, server-side only. Never import into client components.
 * All links originate with Better Auth's one-time token URLs.
 */
type EmailKind = "verify" | "welcome" | "reset" | "password-changed" | "email-change-request" | "email-changed";

const subjects: Record<EmailKind,string> = {
  verify: "Verify your Kida email",
  welcome: "Welcome to Kida",
  reset: "Reset your Kida password",
  "password-changed": "Your Kida password was changed",
  "email-change-request": "Confirm your Kida email change",
  "email-changed": "Your Kida account email was updated",
};

function safeText(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[c] ?? c);
}

export function resendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.KIDA_RESET_EMAIL_FROM?.trim());
}

export async function sendKidaEmail(input: {
  to: string;
  kind: EmailKind;
  name?: string | null;
  link?: string;
  newEmail?: string;
}): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.KIDA_RESET_EMAIL_FROM?.trim();
  if (!key || !from) throw new Error("Kida email delivery is not configured.");
  const name = (input.name ?? "").trim().slice(0,80);
  const greeting = name ? `Hello ${name},` : "Hello,";
  const action: Record<EmailKind,{heading:string;body:string;button?:string}> = {
    verify: { heading:"Verify your email",body:"Confirm that this email belongs to you before using your Kida account.",button:"Verify email" },
    welcome: {heading:"Welcome to Kida",body:"Your email address has been verified. Your Kida account is ready."},
    reset: {heading:"Reset your password",body:"We received a request to reset the password on your Kida account. If this wasn't you, ignore this message.",button:"Reset password"},
    "password-changed": {heading:"Password updated",body:"Your Kida account password was changed. If you didn't do this, use Forgot password immediately and contact Kida support."},
    "email-change-request": {heading:"Approve email address change",body:`Someone requested to change your Kida email to ${input.newEmail ?? "a new address"}. Only approve if it was you.`,button:"Approve email change"},
    "email-changed": {heading:"Email changed",body:"Your Kida account email address was updated. If you didn't request this, contact Kida support immediately."},
  };
  const event = action[input.kind];
  if (input.link) {
    const u = new URL(input.link);
    if (u.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && u.hostname === "localhost")) {
      throw new Error("Email action link must be HTTPS.");
    }
  }
  const url = input.link;
  const text = [greeting,"",event.heading,event.body,url ?? "",
    "","Kida will never ask for your password or OTP by email.","Kida · Account security"].filter(Boolean).join("\n");
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f7f7f4;font-family:Arial,sans-serif;color:#1a1a1a"><div style="max-width:520px;margin:30px auto;background:white;border-radius:18px;overflow:hidden;border:1px solid #eee"><div style="padding:22px 28px;background:#ffcd28;font-weight:900;font-size:28px;letter-spacing:2px">KIDA</div><div style="padding:28px"><p>${safeText(greeting)}</p><h1 style="font-size:25px">${safeText(event.heading)}</h1><p style="line-height:1.7">${safeText(event.body)}</p>${url ? `<p><a href="${safeText(url)}" style="background:#171717;color:white;padding:14px 18px;border-radius:9px;display:inline-block;text-decoration:none;font-weight:bold">${safeText(event.button ?? "Open secure link")}</a></p><p style="overflow-wrap:anywhere;font-size:12px;color:#666">${safeText(url)}</p>` : ""}<p style="margin-top:26px;font-size:12px;color:#666">Kida will never ask for your password or OTP by email.</p></div></div></body></html>`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch("https://api.resend.com/emails",{
      method:"POST",signal:controller.signal,
      headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
      body:JSON.stringify({from,to:[input.to],subject:subjects[input.kind],html,text}),
    });
    if (!response.ok) {
      // Never log API keys, reset links, or email addresses.
      throw new Error(`Kida email provider rejected request (HTTP ${response.status}).`);
    }
  } finally {
    clearTimeout(timeout);
  }
}
