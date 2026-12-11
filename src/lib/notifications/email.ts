import fs from "node:fs";
import path from "node:path";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export type EmailProvider = "resend" | "local_outbox" | "none";

export async function sendTransactionalEmail(msg: EmailMessage): Promise<{
  delivered: boolean;
  provider: EmailProvider;
}> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "Apex Ahmedabad <noreply@apexahmedabad.in>";

  if (apiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [msg.to],
          subject: msg.subject,
          text: msg.text,
        }),
      });
      if (res.ok) {
        return { delivered: true, provider: "resend" };
      }
    } catch {
      // Fallback to local outbox log
    }
  }

  if (process.env.NODE_ENV === "production") {
    return { delivered: false, provider: "none" };
  }

  try {
    const dir = path.join(process.cwd(), ".data");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const logPath = path.join(dir, "email-outbox.jsonl");
    fs.appendFileSync(
      logPath,
      JSON.stringify({ ...msg, sentAt: new Date().toISOString() }) + "\n",
      "utf8"
    );
  } catch {
    // Non-fatal in read-only environments
  }

  return { delivered: true, provider: "local_outbox" };
}
