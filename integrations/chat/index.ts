import "server-only";

/**
 * Team chat behind an adapter. Posts short heads-ups (new items in Approvals,
 * weather over limits) to a Slack channel or a Google Chat space through an
 * incoming webhook. No webhook set: nothing is posted, and the hub's own
 * notifications still work. Internal team only: never clients or crew.
 */
export interface ChatAdapter {
  readonly live: boolean;
  readonly provider: "none" | "slack" | "google-chat";
  post(text: string): Promise<void>;
}

export const noChat: ChatAdapter = { live: false, provider: "none", async post() {} };

function webhook(provider: "slack" | "google-chat", url: string): ChatAdapter {
  return {
    live: true,
    provider,
    async post(text) {
      try {
        await fetch(url, { method: "POST", headers: { "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(5000) });
      } catch (error) {
        console.error(`Couldn't post to ${provider}`, error);
      }
    },
  };
}

export function getChatAdapter(): ChatAdapter {
  const slack = process.env.SLACK_WEBHOOK_URL?.trim();
  if (slack?.startsWith("https://hooks.slack.com/")) return webhook("slack", slack);
  const google = process.env.GOOGLE_CHAT_WEBHOOK_URL?.trim();
  if (google?.startsWith("https://chat.googleapis.com/")) return webhook("google-chat", google);
  return noChat;
}

/** The hub's public address, for links in chat messages. */
export function hubUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")).replace(/\/$/, "");
  return base ? `${base}${path}` : path;
}
