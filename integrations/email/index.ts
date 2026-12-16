import "server-only";

/**
 * Outbound email behind an adapter (CLAUDE.md rule 4). Nothing reaches this
 * without a person approving it in the approval queue (rule 2). With
 * RESEND_API_KEY and EMAIL_FROM set, mail goes out through Resend (free up to
 * 3,000 emails a month). Without them, the mock records the message as sent
 * inside the hub so every flow works with zero keys.
 */
export type Attachment = { fileName: string; contentType: string; bytes: Uint8Array };
export type OutboundEmail = { to: string[]; subject: string; body: string; aiDrafted: boolean; replyTo?: string | null; attachments?: Attachment[] };
export type SendResult = { id: string; provider: "mock" | "resend" | "gmail"; skipped?: string[]; mock?: boolean; url?: string };

export interface EmailAdapter {
  readonly live: boolean;
  readonly provider?: SendResult["provider"];
  send(email: OutboundEmail): Promise<SendResult>;
}

/** The label every agent-drafted message carries (EU AI Act Article 50). */
export const AI_FOOTER = "\n\n—\nDrafted with AI assistance and reviewed by the Maverick Social team.";

export const mockEmail: EmailAdapter = {
  live: false,
  provider: "mock",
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
    provider: "resend",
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
          ...(email.attachments?.length ? { attachments: email.attachments.map((file) => ({ filename: file.fileName, content: Buffer.from(file.bytes).toString("base64") })) } : {}),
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

/**
 * Saves the approved email as a draft in the approver's own Gmail instead of
 * sending it. They check it, and send it, from Gmail. Addresses that can't
 * receive mail (the starting records' example.com ones) are left off.
 */
export function gmailDraftEmail(createDraft: (email: { to: string[]; subject: string; body: string; replyTo?: string | null; attachments?: Attachment[] }) => Promise<{ id: string; url: string }>, mock: boolean): EmailAdapter {
  return {
    live: !mock,
    provider: "gmail",
    async send(email) {
      const { send, skipped } = deliverable(email.to);
      try {
        const draft = await createDraft({ to: send, subject: email.subject, body: email.body, replyTo: email.replyTo ?? null, attachments: email.attachments });
        return { id: draft.id, provider: "gmail", skipped, mock, url: draft.url };
      } catch (error) {
        throw new Error(`${error instanceof Error ? error.message : "Gmail didn't save the draft."} Nothing was changed.`);
      }
    },
  };
}
