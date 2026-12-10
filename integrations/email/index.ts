import "server-only";

/**
 * Outbound email behind an adapter (CLAUDE.md rule 4). Nothing reaches this
 * without a person approving it in the approval queue (rule 2). With no mail
 * provider configured, the mock records the message as sent inside the hub
 * so every flow works with zero keys. The Gmail adapter plugs in here.
 */
export type OutboundEmail = { to: string[]; subject: string; body: string; aiDrafted: boolean };
export type SendResult = { id: string; provider: "mock" | "gmail" };

export interface EmailAdapter {
  send(email: OutboundEmail): Promise<SendResult>;
}

/** The label every agent-drafted message carries (EU AI Act Article 50). */
export const AI_FOOTER = "\n\n—\nDrafted with AI assistance and reviewed by the Maverick Social team.";

export const mockEmail: EmailAdapter = {
  async send(email) {
    return { id: `mock-${Date.now().toString(36)}-${email.to.length}`, provider: "mock" };
  },
};

export function getEmailAdapter(): EmailAdapter {
  // The Gmail adapter is added with the Google integration; until then the mock is used.
  return mockEmail;
}

export function withAiFooter(email: OutboundEmail): OutboundEmail {
  return email.aiDrafted && !email.body.includes(AI_FOOTER.trim()) ? { ...email, body: `${email.body}${AI_FOOTER}` } : email;
}
