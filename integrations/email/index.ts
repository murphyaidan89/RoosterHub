import "server-only";

/**
 * Outbound email behind an adapter (CLAUDE.md rule 4). Nothing reaches this
 * without a person approving it in the approval queue (rule 2). With
 * RESEND_API_KEY and EMAIL_FROM set, mail goes out through Resend (free up to
 * 3,000 emails a month). Without them, the mock records the message as sent
 * inside the hub so every flow works with zero keys.
 */
export type OutboundEmail = { to: string[]; subject: string; body: string; aiDrafted: boolean; replyTo?: string | null };
export type SendResult = { id: string; provider: "mock" | "resend"; skipped?: string[] };

export interface EmailAdapter {
  readonly live: boolean;
  send(email: OutboundEmail): Promise<SendResult>;
}

/** The label every agent-drafted message carries (EU AI Act Article 50). */
export const AI_FOOTER = "\n\n—\nDrafted with AI assistance and reviewed by the Maverick Social team.";

export const mockEmail: EmailAdapter = {
  live: false,
  async send(email) {
    return { id: `mock-${Date.now().toString(36)}-${email.to.length}`, provider: "mock" };
  },
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Reserved test domains (RFC 2606) used by the starting records: never sent anywhere. */
const RESERVED = /\.(example|test|invalid|localhost)$|@example\.(com|org|net)$/i;

export function deliverable(addresses: string[]): { send: string[]; skipped: string[] } {
  const send: string[] = [];
  const skipped: string[] = [];
  for (const raw of addresses) {
    const address = raw.trim();
    if (EMAIL.test(address) && !RESERVED.test(address)) send.push(address);
    else skipped.push(address);
  }
  return { send: [...new Set(send)], skipped };
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function resendEmail(apiKey: string, from: string): EmailAdapter {
  return {
    live: true,
    async send(email) {
      const { send, skipped } = deliverable(email.to);
      if (!send.length) return { id: `skipped-${Date.now().toString(36)}`, provider: "resend", skipped };
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to: send,
          subject: email.subject,
          text: email.body,
          html: `<div style="font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;white-space:pre-wrap">${escapeHtml(email.body)}</div>`,
          ...(email.replyTo || process.env.EMAIL_REPLY_TO ? { reply_to: email.replyTo ?? process.env.EMAIL_REPLY_TO } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`The email didn't send (Resend said ${response.status}${detail ? `: ${detail.slice(0, 160)}` : ""}). Nothing was changed.`);
      }
      const data = (await response.json()) as { id?: string };
      return { id: data.id ?? "resend", provider: "resend", skipped };
    },
  };
}

export function getEmailAdapter(): EmailAdapter {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (key && from) return resendEmail(key, from);
  return mockEmail;
}

export function withAiFooter(email: OutboundEmail): OutboundEmail {
  return email.aiDrafted && !email.body.includes(AI_FOOTER.trim()) ? { ...email, body: `${email.body}${AI_FOOTER}` } : email;
}
