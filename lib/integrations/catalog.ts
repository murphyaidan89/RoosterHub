import "server-only";

import { googleClientFromEnv } from "@/integrations/google/oauth";
import { readConnection } from "@/lib/oauth/connections";
import { OAUTH_PROVIDERS, oauthClient, type OAuthProviderKey } from "@/lib/oauth/providers";

/**
 * Every outside service the hub uses, for Settings → Integrations: what it does,
 * whether it's live, how to connect it, and the click-by-click setup. Keys
 * are only ever entered in Vercel → Settings → Environment Variables, never
 * in the hub or in chat.
 */
export type IntegrationState = "live" | "ready" | "off" | "planned";

export type IntegrationEntry = {
  key: string;
  name: string;
  purpose: string;
  /** What it costs, in a few words. */
  cost: string;
  state: IntegrationState;
  /** One line under the name: who's connected, or what's missing. */
  detail: string;
  /** Vercel settings this needs (names only). */
  envKeys: string[];
  /** A "Connect" button (OAuth), shown when ready or live. */
  connectHref?: string;
  /** A "Disconnect" button for OAuth connections in this browser. */
  canDisconnect?: OAuthProviderKey;
  /** Where to sign up or manage the service. */
  signupUrl?: string;
  steps: string[];
};

const SITE = "https://rooster-hub.vercel.app";
const has = (...keys: string[]) => keys.every((key) => Boolean(process.env[key]?.trim()));
const VERCEL_STEP = "In Vercel: open the rooster-hub project → Settings → Environment Variables. Add each name below with its value, tick Production, and Save. Then Deployments → the top one → ⋯ → Redeploy.";

async function oauthEntry(key: OAuthProviderKey, base: Omit<IntegrationEntry, "state" | "detail" | "connectHref" | "canDisconnect">): Promise<IntegrationEntry> {
  const provider = OAUTH_PROVIDERS[key];
  if (!oauthClient(provider)) return { ...base, state: "off", detail: `Not set up yet: add ${base.envKeys.slice(0, 2).join(" and ")} in Vercel, then press Connect here.` };
  const connection = await readConnection(key).catch(() => null);
  if (!connection) return { ...base, state: "ready", detail: "Set up. Press Connect and sign in to finish.", connectHref: `/api/integrations/${key}/connect` };
  return {
    ...base,
    state: "live",
    detail: `Connected${connection.label ? ` to ${connection.label}` : ""} in this browser since ${connection.connectedAt.slice(8, 10)}/${connection.connectedAt.slice(5, 7)}/${connection.connectedAt.slice(0, 4)}.`,
    connectHref: `/api/integrations/${key}/connect`,
    canDisconnect: key,
  };
}

export async function integrationCatalog(): Promise<IntegrationEntry[]> {
  const weatherOff = (process.env.WEATHER_PROVIDER ?? "").trim().toLowerCase() === "mock";
  const mapsOff = (process.env.MAPS_PROVIDER ?? "").trim().toLowerCase() === "mock";
  const chat = process.env.SLACK_WEBHOOK_URL?.trim() ? "Slack" : process.env.GOOGLE_CHAT_WEBHOOK_URL?.trim() ? "Google Chat" : null;

  return [
    {
      key: "xai",
      name: "AI (xAI Grok)",
      purpose: "Writes every agent draft: crew web search, call sheets, Ask the Hub, the daily digest, decks, review tasks, emails and invoice reminders.",
      cost: "Pay as you go; each agent has a monthly budget in Settings → Agents",
      state: has("XAI_API_KEY") ? "live" : "off",
      detail: has("XAI_API_KEY") ? `Live${process.env.AI_DEFAULT_MODEL ? ` on ${process.env.AI_DEFAULT_MODEL}` : ""}. Agents write real drafts and the crew finder searches the web.` : "Not set up: agents use built-in example drafts.",
      envKeys: ["XAI_API_KEY"],
      signupUrl: "https://console.x.ai",
      steps: ["Go to console.x.ai and sign in.", "Billing: add a card or credits.", "API Keys → Create API key. Copy it.", VERCEL_STEP, "Name: XAI_API_KEY. Value: the key you copied."],
    },
    {
      key: "weather",
      name: "Weather (Open-Meteo)",
      purpose: "Forecasts on shoot days, the 72 and 24 hour weather checks, sunrise, sunset and golden hour on call sheets. Beyond 16 days it shows the same date last year.",
      cost: "Free, no account needed",
      state: weatherOff ? "off" : "live",
      detail: weatherOff ? "Turned off (WEATHER_PROVIDER is set to mock)." : "Live. Nothing to set up.",
      envKeys: [],
      signupUrl: "https://open-meteo.com",
      steps: ["Nothing to do: it's already on."],
    },
    {
      key: "maps",
      name: "Maps and place search",
      purpose: "Finding golf clubs and venues when adding a location, and placing crew found on the web so distances in miles are right.",
      cost: has("GOOGLE_MAPS_API_KEY") ? "Google Maps: free monthly allowance, then paid" : "OpenStreetMap: free",
      state: mapsOff ? "off" : "live",
      detail: mapsOff ? "Turned off (MAPS_PROVIDER is set to mock)." : has("GOOGLE_MAPS_API_KEY") ? "Live on Google Places." : "Live on OpenStreetMap. Optional: add a Google Maps key for better venue search.",
      envKeys: ["GOOGLE_MAPS_API_KEY (optional)"],
      signupUrl: "https://console.cloud.google.com/google/maps-apis",
      steps: [
        "Optional. OpenStreetMap already works with no setup.",
        "For Google: console.cloud.google.com → pick or create a project → APIs & Services → Library → enable \"Places API (New)\".",
        "APIs & Services → Credentials → Create credentials → API key. Restrict it to Places API (New).",
        VERCEL_STEP,
        "Name: GOOGLE_MAPS_API_KEY. Value: the key.",
      ],
    },
    await oauthEntry("frameio", {
      key: "frameio",
      name: "Frame.io",
      purpose: "Signing off a cut makes a Frame.io review link for the client, and \"Pull comments\" on Reviews brings their Frame.io comments into the hub.",
      cost: "Free to connect; uses your Frame.io plan",
      envKeys: ["FRAMEIO_CLIENT_ID", "FRAMEIO_CLIENT_SECRET"],
      signupUrl: "https://developer.adobe.com/console",
      steps: [
        "Frame.io now signs in through Adobe. Go to developer.adobe.com/console and sign in with the Adobe ID you use for Frame.io.",
        "Create new project → Add API → choose Frame.io API → Next.",
        "Choose \"User Authentication\" → \"OAuth Web App\".",
        `Default redirect URI: ${SITE}/api/integrations/frameio/callback`,
        "Redirect URI pattern: https://rooster-hub\\.vercel\\.app/api/integrations/frameio/callback",
        "Save. Open the credential and copy the Client ID and the Client secret (Retrieve client secret).",
        VERCEL_STEP,
        "Names: FRAMEIO_CLIENT_ID and FRAMEIO_CLIENT_SECRET.",
        "Come back here and press Connect. On each deliverable, paste the Frame.io link to the cut before you sign it off.",
      ],
    }),
    await oauthEntry("xero", {
      key: "xero",
      name: "Xero",
      purpose: "Raising a milestone invoice creates it in Xero as a draft, so nothing reaches the client until it's approved in Xero.",
      cost: "Free to connect; uses your Xero plan",
      envKeys: ["XERO_CLIENT_ID", "XERO_CLIENT_SECRET", "XERO_SALES_ACCOUNT_CODE (optional, default 200)"],
      signupUrl: "https://developer.xero.com/app/manage",
      steps: [
        "Go to developer.xero.com/app/manage and sign in with your Xero login.",
        "New app → name it \"Rooster Hub\" → Integration type: Web app.",
        `Company or application URL: ${SITE}`,
        `Redirect URI: ${SITE}/api/integrations/xero/callback`,
        "Create app. Then Configuration → copy the Client id, and Generate a secret → copy it.",
        VERCEL_STEP,
        "Names: XERO_CLIENT_ID and XERO_CLIENT_SECRET. If your sales account code isn't 200, add XERO_SALES_ACCOUNT_CODE too.",
        "Come back here, press Connect and pick the Maverick Social organisation.",
      ],
    }),
    {
      key: "email",
      name: "Email sending (Resend)",
      purpose: "Sends what you approve in Approvals: call sheets to crew, shoot moves, crew availability emails, estimates, invoice reminders and email replies.",
      cost: "Free up to 3,000 emails a month",
      state: has("RESEND_API_KEY", "EMAIL_FROM") ? "live" : "off",
      detail: has("RESEND_API_KEY", "EMAIL_FROM") ? `Live, sending as ${process.env.EMAIL_FROM}.` : "Not set up: approved emails are logged in the hub but not sent.",
      envKeys: ["RESEND_API_KEY", "EMAIL_FROM", "EMAIL_REPLY_TO (optional)"],
      signupUrl: "https://resend.com/signup",
      steps: [
        "Sign up at resend.com.",
        "Domains → Add domain → mavericksocial.com. Resend shows a few DNS records: whoever manages the website's domain adds them. Wait for \"Verified\".",
        "API Keys → Create API key (Sending access). Copy it.",
        VERCEL_STEP,
        "RESEND_API_KEY: the key. EMAIL_FROM: the sender, e.g. Maverick Social <studio@mavericksocial.com>. Optional EMAIL_REPLY_TO: where replies should go.",
      ],
    },
    {
      key: "chat",
      name: "Team chat alerts (Slack or Google Chat)",
      purpose: "Posts a heads-up to a team channel when something lands in Approvals or a shoot's weather goes over its limits.",
      cost: "Free",
      state: chat ? "live" : "off",
      detail: chat ? `Live, posting to ${chat}.` : "Not set up: alerts stay in the hub's notifications.",
      envKeys: ["SLACK_WEBHOOK_URL or GOOGLE_CHAT_WEBHOOK_URL"],
      signupUrl: "https://api.slack.com/apps",
      steps: [
        "Slack: api.slack.com/apps → Create New App → From scratch → name \"Rooster Hub\", pick your workspace.",
        "Incoming Webhooks → switch On → Add New Webhook to Workspace → pick the channel → Allow. Copy the webhook URL.",
        "Or Google Chat: open the space → space name → Apps & integrations → Webhooks → Add webhook. Copy the URL.",
        VERCEL_STEP,
        "Name: SLACK_WEBHOOK_URL (or GOOGLE_CHAT_WEBHOOK_URL). Value: the URL.",
      ],
    },
    {
      key: "cron",
      name: "Scheduled jobs",
      purpose: "Runs every morning at 06:00: weather checks 72 and 24 hours before shoots, lapsed holds, task reminders and Monday/Friday check-ins. Backups on Sunday.",
      cost: "Free on Vercel",
      state: has("CRON_SECRET") ? "live" : "off",
      detail: has("CRON_SECRET") ? "Live. Vercel runs them on schedule." : "Not set up: the morning jobs don't run.",
      envKeys: ["CRON_SECRET"],
      signupUrl: "https://vercel.com/docs/cron-jobs",
      steps: [VERCEL_STEP, "Name: CRON_SECRET. Value: any long random password (e.g. from a password manager). You never need to type it anywhere else."],
    },
    {
      key: "google",
      name: "Google Workspace",
      purpose: "Gmail and Calendar on Home and the Calendar page; approved emails as Gmail drafts; project decks in Google Slides; call sheet templates to PDF.",
      cost: "Free",
      state: googleClientFromEnv() ? "ready" : "off",
      detail: googleClientFromEnv() ? "Set up. Each person connects their own account, in their own browser." : "Not set up. Steps are in the Google guide.",
      envKeys: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
      signupUrl: "https://console.cloud.google.com",
      steps: [
        "Follow docs/setup-google.md (also in the project files as guides/setup-google.md), then press Connect Google here.",
        "For Gmail drafts and call sheet PDFs, follow docs/setup-call-sheets.md (guides/setup-call-sheets.md), then press Reconnect Google here.",
      ],
    },
    {
      key: "esign",
      name: "E-signature",
      purpose: "Signing statements of work, estimates, freelancer agreements and releases.",
      cost: "Free (built in)",
      state: "live",
      detail: "Built in: project → Files & links → Send for signature. The signing link goes out after approval; the signer types their name on the hub's signing page, and the hub records who, when and from where. A paid service (Dropbox Sign) can be added later if a client insists on one.",
      envKeys: [],
      steps: ["Nothing to set up. Without email (Resend) set up, use “Copy signing link” on the project after approving."],
    },
  ];
}
