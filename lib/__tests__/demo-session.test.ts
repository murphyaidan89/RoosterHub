import { describe, expect, it } from "vitest";

import { DEMO_SESSION_MAX_AGE, signDemoSession, verifyDemoSession } from "@/lib/auth/demo-session";

const USER = "00000000-0000-4000-8000-000000000002";
const KEY = "test-secret";

describe("demo session cookie", () => {
  it("round-trips a signed user id", async () => {
    const now = Date.now();
    const cookie = await signDemoSession(USER, now, KEY);
    expect(await verifyDemoSession(cookie, now, KEY)).toBe(USER);
  });

  it("rejects a cookie edited to another user", async () => {
    const now = Date.now();
    const cookie = await signDemoSession(USER, now, KEY);
    const forged = cookie.replace(USER, "00000000-0000-4000-8000-000000000001");
    expect(await verifyDemoSession(forged, now, KEY)).toBeNull();
  });

  it("rejects a cookie signed with another secret", async () => {
    const now = Date.now();
    const cookie = await signDemoSession(USER, now, "someone-elses-secret");
    expect(await verifyDemoSession(cookie, now, KEY)).toBeNull();
  });

  it("expires after the maximum age", async () => {
    const issued = Date.now();
    const cookie = await signDemoSession(USER, issued, KEY);
    expect(await verifyDemoSession(cookie, issued + DEMO_SESSION_MAX_AGE * 1000 + 1, KEY)).toBeNull();
  });

  it("ignores junk", async () => {
    expect(await verifyDemoSession(undefined, Date.now(), KEY)).toBeNull();
    expect(await verifyDemoSession("nonsense", Date.now(), KEY)).toBeNull();
    expect(await verifyDemoSession("a.b.c", Date.now(), KEY)).toBeNull();
  });
});
