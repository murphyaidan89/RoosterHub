import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }) }));

import { deliverable, withAiFooter } from "@/integrations/email";
import { fileIdFromUrl, mockFrameio } from "@/integrations/frameio";
import { fromOpenMeteo, getWeatherAdapter, mockWeather } from "@/integrations/weather";
import { extractJson } from "@/lib/ai/router";
import { buildCallSheet } from "@/lib/production/call-sheet";

describe("Open-Meteo weather", () => {
  const daily = {
    time: ["2026-12-12"],
    weather_code: [63],
    temperature_2m_max: [8.4],
    precipitation_probability_max: [72],
    wind_speed_10m_max: [21.6],
    sunrise: ["2026-12-12T08:31"],
    sunset: ["2026-12-12T16:07"],
  };

  it("turns a forecast day into the hub's shape", () => {
    expect(fromOpenMeteo(daily, "2026-12-12", "forecast")).toEqual({
      date: "2026-12-12",
      kind: "forecast",
      summary: "Rain",
      icon: "rain",
      tempC: 8,
      rainPct: 72,
      windMph: 22,
      sunrise: "08:31",
      sunset: "16:07",
      goldenHour: "15:07–16:07",
    });
  });

  it("labels last year's weather as typical and estimates rain from rainfall", () => {
    const past = { ...daily, precipitation_probability_max: undefined, precipitation_sum: [6.2], weather_code: [2], wind_speed_10m_max: [8] };
    const day = fromOpenMeteo(past, "2026-12-12", "typical");
    expect(day?.summary).toMatch(/^Typically: sunny spells/);
    expect(day?.rainPct).toBe(80);
  });

  it("returns null for a date it wasn't given, and uses the mock under test", () => {
    expect(fromOpenMeteo(daily, "2026-12-13", "forecast")).toBeNull();
    expect(getWeatherAdapter()).toBe(mockWeather);
  });
});

describe("Frame.io links", () => {
  it("reads the file id from a Frame.io link", () => {
    expect(fileIdFromUrl("https://next.frame.io/project/0f1e2d3c-1111-2222-3333-444455556666/view/a1b2c3d4-aaaa-bbbb-cccc-ddddeeeeffff")).toBe("a1b2c3d4-aaaa-bbbb-cccc-ddddeeeeffff");
    expect(fileIdFromUrl("https://drive.google.com/file/d/abc")).toBeNull();
    expect(fileIdFromUrl(null)).toBeNull();
  });

  it("uses a pasted link as the review link when there is one", async () => {
    const url = "https://next.frame.io/project/0f1e2d3c-1111-2222-3333-444455556666/view/a1b2c3d4-aaaa-bbbb-cccc-ddddeeeeffff";
    await expect(mockFrameio.createReviewLink({ title: "Hero film", fileUrl: url })).resolves.toEqual({ id: "a1b2c3d4-aaaa-bbbb-cccc-ddddeeeeffff", url });
  });
});

describe("email", () => {
  it("never sends to the starting records' example addresses", () => {
    expect(deliverable(["crew@rooster.example", "a@example.com", "not an email", "studio@mavericksocial.com", "studio@mavericksocial.com"])).toEqual({
      send: ["studio@mavericksocial.com"],
      skipped: ["crew@rooster.example", "a@example.com", "not an email"],
    });
  });

  it("labels AI-drafted email once", () => {
    const once = withAiFooter({ to: [], subject: "s", body: "Hi", aiDrafted: true });
    expect(withAiFooter(once).body.match(/Drafted with AI/g)).toHaveLength(1);
  });
});

describe("model replies", () => {
  it("pulls JSON out of fences and prose", () => {
    expect(extractJson('Here you go:\n```json\n[{"name":"A"}]\n```')).toEqual([{ name: "A" }]);
    expect(extractJson('Sure. {"notes": "- Bring layers"} Hope that helps')).toEqual({ notes: "- Bring layers" });
    expect(extractJson("no json here")).toBeNull();
  });
});

describe("call sheet", () => {
  it("has the essentials and nothing about money", () => {
    const text = buildCallSheet({
      version: 2,
      project: { name: "Spring at Kilbrannagh" },
      clientName: "Kilbrannagh Golf Club",
      shoot: { date: "2026-12-12", location: "Kilbrannagh", callTime: "07:30", firstShot: "08:15", lunch: "13:00", wrapTime: "16:30", outdoor: true, dayNumber: 1, runningOrder: [{ time: "08:15", item: "1st tee wides" }] },
      location: { name: "Kilbrannagh Golf Club", address: "Co. Wicklow", lat: 53, lng: -6.2, parking: "Staff car park", reportTo: "Pro shop", rules: null, what3words: null, nearestAe: null, contactName: "Ann", contactPhone: "+353 1 000 0000" },
      crew: [{ booking: { role: "Drone pilot" }, member: { name: "Sam Byrne", phone: "+353 87 000 0000" } }],
      producer: { fullName: "Aidan Murphy", phone: null },
      forecast: null,
      notes: "- Bring layers",
      nearestAe: "St Columcille's Hospital, Loughlinstown",
    });
    expect(text).toMatch(/^CALL SHEET v2: Spring at Kilbrannagh/);
    expect(text).toContain("Crew call: 07:30");
    expect(text).toContain("Drone pilot: Sam Byrne, +353 87 000 0000");
    expect(text).toContain("Nearest A&E: St Columcille's Hospital");
    expect(text).not.toMatch(/€|£|rate|budget|margin/i);
  });
});
