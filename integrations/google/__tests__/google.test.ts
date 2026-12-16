import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

import { resolveView } from "@/integrations/google";
import {
  createLiveGoogleAdapter,
  decodeEntities,
  NEEDS_REPLY_QUERY,
  parseCalendarEvents,
  parseFromHeader,
  parseGmailMessage,
} from "@/integrations/google/live";
import { mockGoogleAdapter } from "@/integrations/google/mock";
import { buildAuthUrl, codeChallenge, GOOGLE_SCOPES, hasRequiredScopes } from "@/integrations/google/oauth";
import { openOAuth, openToken, sealOAuth, sealToken } from "@/integrations/google/token-store";

const KEY = "test-key-material";
const USER = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
const token = { userId: USER, refreshToken: "1//refresh", email: "me@example.com", connectedAt: "2026-12-07T10:00:00Z" };

describe("Google token cookie", () => {
  it("round-trips for the user who connected", async () => {
    const sealed = await sealToken(token, KEY);
    expect(sealed).not.toContain("refresh");
    expect(await openToken(sealed, USER, KEY)).toMatchObject(token);
  });

  it("is ignored for any other hub user (e.g. after switching role)", async () => {
    expect(await openToken(await sealToken(token, KEY), OTHER, KEY)).toBeNull();
  });

  it("rejects another key, tampering and junk", async () => {
    const sealed = await sealToken(token, KEY);
    expect(await openToken(sealed, USER, "other-key")).toBeNull();
    const [iv, cipher] = sealed.split(".");
    const flipped = cipher.slice(0, -2) + (cipher.endsWith("A") ? "B" : "A") + cipher.slice(-1);
    expect(await openToken(`${iv}.${flipped}`, USER, KEY)).toBeNull();
    expect(await openToken("nonsense", USER, KEY)).toBeNull();
    expect(await openToken(undefined, USER, KEY)).toBeNull();
  });

  it("round-trips the OAuth state", async () => {
    const sealed = await sealOAuth({ userId: USER, state: "s", verifier: "v" }, KEY);
    expect(await openOAuth(sealed, KEY)).toMatchObject({ state: "s", verifier: "v" });
    expect(await openOAuth(sealed, "other")).toBeNull();
  });
});

describe("Google OAuth", () => {
  it("asks for Gmail read and drafts, calendar events and the hub's own Drive files, nothing wider", () => {
    const url = new URL(
      buildAuthUrl({
        client: { clientId: "id", clientSecret: "secret" },
        redirectUri: "https://hub.example/api/integrations/google/callback",
        state: "state",
        codeChallenge: "challenge",
      }),
    );
    const scopes = url.searchParams.get("scope")!.split(" ");
    expect(scopes).toEqual([...GOOGLE_SCOPES]);
    expect(scopes).toEqual([
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/calendar.events",
      "https://www.googleapis.com/auth/gmail.compose",
      "https://www.googleapis.com/auth/drive.file",
    ]);
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.toString()).not.toContain("secret");
  });

  it("checks both scopes were granted", () => {
    expect(hasRequiredScopes(GOOGLE_SCOPES.join(" "))).toBe(true);
    expect(hasRequiredScopes(GOOGLE_SCOPES[0])).toBe(false);
    expect(hasRequiredScopes(undefined)).toBe(false);
  });

  it("makes an RFC 7636 S256 challenge", async () => {
    // Example from RFC 7636 appendix B.
    expect(await codeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });
});

describe("demo safety", () => {
  it("defaults to sample data in demo mode and to the real account otherwise", () => {
    expect(resolveView(undefined, true)).toBe("sample");
    expect(resolveView(undefined, false)).toBe("live");
    expect(resolveView("live", true)).toBe("live");
    expect(resolveView("sample", false)).toBe("sample");
    expect(resolveView("junk", true)).toBe("sample");
  });
});

describe("Gmail and Calendar parsing", () => {
  it("parses From headers", () => {
    expect(parseFromHeader('"Orla Brennan" <orla@example.com>')).toEqual({ name: "Orla Brennan", email: "orla@example.com" });
    expect(parseFromHeader("Declan <d@example.com>")).toEqual({ name: "Declan", email: "d@example.com" });
    expect(parseFromHeader("plain@example.com")).toEqual({ name: "plain@example.com", email: "plain@example.com" });
  });

  it("decodes snippet entities", () => {
    expect(decodeEntities("It&#39;s &quot;fine&quot; &amp; done")).toBe('It\'s "fine" & done');
  });

  it("parses a Gmail message", () => {
    const parsed = parseGmailMessage(
      {
        id: "m1",
        threadId: "t1",
        snippet: "Can you confirm?",
        internalDate: String(Date.parse("2026-12-07T09:00:00Z")),
        labelIds: ["INBOX", "UNREAD"],
        payload: {
          headers: [
            { name: "From", value: '"Orla" <orla@example.com>' },
            { name: "Subject", value: "Drone permissions" },
          ],
        },
      },
      "me@example.com",
    );
    expect(parsed).toMatchObject({
      fromName: "Orla",
      subject: "Drone permissions",
      unread: true,
      receivedAt: "2026-12-07T09:00:00.000Z",
    });
    expect(parsed.url).toContain("#all/t1");
  });

  it("drops cancelled and declined events and finds the Meet link", () => {
    const events = parseCalendarEvents({
      items: [
        {
          id: "a",
          summary: "Stand-up",
          start: { dateTime: "2026-12-07T09:00:00Z" },
          end: { dateTime: "2026-12-07T09:30:00Z" },
          hangoutLink: "https://meet.google.com/abc",
          attendees: [{ self: true, responseStatus: "accepted" }, {}],
        },
        { id: "b", status: "cancelled", start: { dateTime: "2026-12-07T10:00:00Z" }, end: { dateTime: "x" } },
        {
          id: "c",
          summary: "Declined",
          start: { dateTime: "2026-12-07T11:00:00Z" },
          end: { dateTime: "2026-12-07T12:00:00Z" },
          attendees: [{ self: true, responseStatus: "declined" }],
        },
        { id: "d", start: { date: "2026-12-08" }, end: { date: "2026-12-09" } },
      ],
    });
    expect(events.map((e) => e.id)).toEqual(["a", "d"]);
    expect(events[0]).toMatchObject({ meetingLink: "https://meet.google.com/abc", attendeeCount: 2, allDay: false });
    expect(events[1]).toMatchObject({ title: "(No title)", allDay: true });
  });
});

describe("live adapter", () => {
  it("only reads (GET) when building Home", async () => {
    const calls: { url: string; method: string }[] = [];
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET" });
      const body = url.includes("/profile")
        ? { emailAddress: "me@example.com" }
        : url.includes("/messages?")
          ? { messages: [{ id: "m1", threadId: "t1" }] }
          : url.includes("/messages/m1")
            ? { id: "m1", threadId: "t1", payload: { headers: [{ name: "From", value: "a@b.c" }] } }
            : url.includes("/labels/INBOX")
              ? { messagesUnread: 4 }
              : { items: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch;

    const adapter = createLiveGoogleAdapter("access", fakeFetch);
    expect(await adapter.inboxStats()).toEqual({ unread: 4 });
    const messages = await adapter.listMessagesNeedingReply(3);
    expect(messages).toHaveLength(1);
    expect(await adapter.listEvents({ from: new Date(), to: new Date() })).toEqual([]);
    expect(calls.every((c) => c.method === "GET")).toBe(true);
    expect(decodeURIComponent(calls.find((c) => c.url.includes("/messages?"))!.url.replace(/\+/g, " "))).toContain(
      NEEDS_REPLY_QUERY,
    );
  });

  it("throws on a Google error so Home can fall back", async () => {
    const failing = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
    await expect(createLiveGoogleAdapter("bad", failing).inboxStats()).rejects.toThrow("401");
  });
});

describe("mock adapter", () => {
  it("returns sample meetings and three messages with no keys", async () => {
    const now = new Date();
    const events = await mockGoogleAdapter.listEvents({ from: new Date(now.getTime() - 86400000), to: new Date(now.getTime() + 3 * 86400000) });
    expect(events.length).toBeGreaterThan(0);
    expect(await mockGoogleAdapter.listMessagesNeedingReply(3)).toHaveLength(3);
    expect(await mockGoogleAdapter.accountEmail()).toBeNull();
  });
});

describe("public origin", () => {
  it("prefers the forwarded host so the callback URL matches what Google expects", async () => {
    const { publicOrigin } = await import("@/integrations/google/oauth");
    const req = (headers: Record<string, string>) => ({
      headers: new Headers(headers),
      nextUrl: new URL("http://localhost:3000/api"),
    });
    expect(publicOrigin(req({ "x-forwarded-host": "hub.example", "x-forwarded-proto": "https", host: "x" }))).toBe(
      "https://hub.example",
    );
    expect(publicOrigin(req({ host: "127.0.0.1:3100" }))).toBe("http://127.0.0.1:3100");
    expect(publicOrigin(req({}))).toBe("http://localhost:3000");
  });
});

describe("digest lines from Google", () => {
  it("adds meetings and replies only for a live account", async () => {
    const { googleDigestLines } = await import("@/integrations/google/digest-lines");
    const { mockEvents, mockMessages } = await import("@/integrations/google/mock");
    const now = new Date("2026-12-10T08:00:00Z");
    const day = {
      connection: { configured: true, connected: true, accountEmail: null, view: "live" as const, problem: null, canEditCalendar: true },
      live: true,
      events: mockEvents(now),
      messages: mockMessages(now),
      unread: 7,
      failed: false,
    };
    const lines = googleDigestLines(day, now);
    expect(lines[0]).toContain("09:00 Production stand-up");
    expect(lines[1]).toContain("7 unread");
    expect(lines[1]).toContain('Orla Brennan: "Re: Albatross package, drone permissions"');
    expect(googleDigestLines({ ...day, live: false }, now)).toEqual([]);
    expect(googleDigestLines(null, now)).toEqual([]);
  });
});
