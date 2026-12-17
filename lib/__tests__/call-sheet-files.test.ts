import { readFileSync } from "node:fs";

import PizZip from "pizzip";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

import { demoUserForRole } from "@/lib/auth/demo-users";
import type { Role } from "@/lib/auth/roles";
import { createMemoryStore, resetMemoryStoreForTests } from "@/lib/db/memory-store";
import type { CallSheetInput } from "@/lib/production/call-sheet";
import { buildCallSheet } from "@/lib/production/call-sheet";
import { callSheetPdf, pdfSafe } from "@/lib/production/call-sheet-pdf";
import { fillTemplate, normaliseTag, templateData, templateTags, TemplateError, unknownTags } from "@/lib/production/call-sheet-template";
import { buildMimeMessage, encodeHeader } from "@/integrations/google/mime";
import { canConvertDocs, canDraftEmail, DRIVE_FILE_SCOPE, GMAIL_COMPOSE_SCOPE, GOOGLE_SCOPES, hasRequiredScopes } from "@/integrations/google/oauth";
import { createLiveOutbox } from "@/integrations/google/outbox";
import { gmailDraftEmail } from "@/integrations/email";

const starter = new Uint8Array(readFileSync("public/templates/rooster-call-sheet-template.docx"));

const input: CallSheetInput = {
  version: 2,
  project: { name: "Kilbrannagh Summer" },
  clientName: "Kilbrannagh G&CC",
  shoot: { date: "2027-01-12", location: "Kilbrannagh", callTime: "07:30", firstShot: "08:15", lunch: "13:00", wrapTime: "17:00", outdoor: true, runningOrder: [{ time: "08:15", item: "Drone: 1st hole" }, { time: "10:00", item: "Clubhouse interviews" }], dayNumber: 1 },
  location: { name: "Kilbrannagh G&CC", address: "Kilbrannagh, Co. Wicklow", lat: 53.1, lng: -6.2, parking: "Staff car park", reportTo: "Pro shop", rules: "No buggies on greens", what3words: "///alpha.beta.gamma", nearestAe: "St Vincent's", contactName: "Orla", contactPhone: "087 000 0000" },
  crew: [
    { booking: { role: "DOP" }, member: { name: "Gráinne Keogh", phone: "086 111 1111" } },
    { booking: { role: "Drone pilot" }, member: { name: "Tom Ashworth", phone: null } },
  ],
  producer: { fullName: "Cian Doyle", phone: "085 222 2222" },
  forecast: null,
  notes: "- Waterproofs\n(Notes drafted with AI and checked by the producer.)",
};

function docText(docx: Uint8Array): string {
  const xml = new PizZip(docx).file("word/document.xml")!.asText();
  return xml.replace(/<w:br\/>/g, "\n").replace(/<[^>]+>/g, "");
}

describe("call sheet template", () => {
  it("treats case, spaces and underscores as the same field", () => {
    expect(normaliseTag("Call time")).toBe(normaliseTag("call_time"));
    expect(normaliseTag("CallTime")).toBe("calltime");
    expect(normaliseTag("Nearest A&E")).toBe("nearestaande");
  });

  it("finds the starter template's placeholders and which ones the AI writes", () => {
    const tags = templateTags(starter);
    expect(tags).toEqual(expect.arrayContaining(["Call time", "Project", "#Crew table", "What to wear"]));
    expect(unknownTags(tags)).toEqual(["What to wear"]);
  });

  it("fills every field, repeats crew rows and keeps no braces", () => {
    const filled = fillTemplate(starter, templateData(input), { "What to wear": "Layers and boots" });
    const text = docText(filled);
    expect(text).not.toContain("{{");
    expect(text).toContain("Kilbrannagh Summer for Kilbrannagh G&amp;CC");
    expect(text).toContain("07:30");
    expect(text).toContain("12/01/2027");
    expect(text).toContain("Gráinne Keogh");
    expect(text).toContain("Tom Ashworth");
    expect(text).toContain("Clubhouse interviews");
    expect(text).toContain("Layers and boots");
    expect(text).toContain("drafted with AI");
    expect(text).toContain("St Vincent");
    expect(text).toContain("Staff car park");
  });

  it("never puts a rate or budget on the sheet, even if asked for one", () => {
    const filled = fillTemplate(starter, templateData(input), { "Day rate": "€650" });
    expect(docText(filled)).not.toContain("€650");
  });

  it("explains a file that isn't Word", () => {
    expect(() => templateTags(new Uint8Array([1, 2, 3]))).toThrow(TemplateError);
  });
});

describe("built-in call sheet PDF", () => {
  it("makes a valid multi-section PDF from the plain call sheet", async () => {
    const pdf = await callSheetPdf(buildCallSheet(input), { aiNote: true });
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
    expect(pdf.byteLength).toBeGreaterThan(1000);
  });

  it("drops characters standard PDF fonts can't draw", () => {
    expect(pdfSafe("Gráinne — ok ✅ ‘hi’\nNext")).toBe("Gráinne - ok  'hi'\nNext");
  });
});

describe("Gmail drafts", () => {
  it("asks for drafts and Drive on Connect but only requires inbox and calendar", () => {
    expect(GOOGLE_SCOPES).toContain(GMAIL_COMPOSE_SCOPE);
    expect(GOOGLE_SCOPES).toContain(DRIVE_FILE_SCOPE);
    const old = "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.events";
    expect(hasRequiredScopes(old)).toBe(true);
    expect(canDraftEmail(old)).toBe(false);
    expect(canDraftEmail(`${old} ${GMAIL_COMPOSE_SCOPE}`)).toBe(true);
    expect(canConvertDocs(`${old} ${DRIVE_FILE_SCOPE}`)).toBe(true);
  });

  it("builds an email with a PDF attachment and an encoded subject", () => {
    const mime = buildMimeMessage({ to: ["crew@mavericksocial.com"], subject: "Call sheet: Gráinne", body: "Hi", attachments: [{ fileName: "sheet.pdf", contentType: "application/pdf", bytes: new Uint8Array([37, 80, 68, 70]) }] }, "B");
    expect(mime).toContain("To: crew@mavericksocial.com");
    expect(mime).toContain(`Subject: ${encodeHeader("Call sheet: Gráinne")}`);
    expect(mime).toContain('Content-Type: multipart/mixed; boundary="B"');
    expect(mime).toContain('filename="sheet.pdf"');
    expect(mime).toContain(Buffer.from("%PDF").toString("base64"));
    expect(mime.endsWith("--B--\r\n")).toBe(true);
  });

  it("keeps header injection out", () => {
    const mime = buildMimeMessage({ to: ["a@b.ie\r\nBcc: x@y.ie"], subject: "Hi\r\nBcc: x@y.ie", body: "x" });
    expect(mime).not.toMatch(/^Bcc:/m);
  });

  it("saves a draft (never sends) through Gmail's upload endpoint", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ id: "r-1", message: { id: "m-1" } }), { status: 200 });
    }) as unknown as typeof fetch;
    const draft = await createLiveOutbox("token", fetchImpl).createDraft({ to: ["a@b.ie"], subject: "S", body: "B" });
    expect(draft).toEqual({ id: "r-1", url: "https://mail.google.com/mail/#drafts?compose=m-1" });
    expect(calls[0].url).toContain("/upload/gmail/v1/users/me/drafts");
    expect(calls.some((call) => call.url.includes("/send"))).toBe(false);
    expect((calls[0].init?.headers as Record<string, string>)["Content-Type"]).toBe("message/rfc822");
  });

  it("converts Word to PDF through Drive and deletes the temporary copy", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("/upload/drive")) return new Response(JSON.stringify({ id: "f1" }));
      if (url.includes("/export")) return new Response(new Uint8Array([37, 80, 68, 70]));
      return new Response(null, { status: 204 });
    }) as unknown as typeof fetch;
    const pdf = await createLiveOutbox("token", fetchImpl).docxToPdf(starter, "Sheet");
    expect(Buffer.from(pdf).toString()).toBe("%PDF");
    expect(calls.at(-1)).toBe("DELETE https://www.googleapis.com/drive/v3/files/f1");
  });

  it("leaves addresses that can't receive mail off the draft", async () => {
    const seen: string[][] = [];
    const adapter = gmailDraftEmail(async (email) => {
      seen.push(email.to);
      return { id: "d", url: "u" };
    }, false);
    const result = await adapter.send({ to: ["tom@crew.example", "real@mavericksocial.com"], subject: "s", body: "b", aiDrafted: true });
    expect(seen[0]).toEqual(["real@mavericksocial.com"]);
    expect(result).toMatchObject({ provider: "gmail", skipped: ["tom@crew.example"] });
  });
});

describe("files and templates are staff only", () => {
  const viewer = (role: Role) => ({ id: demoUserForRole(role).id, role });
  const actor = (role: Role) => ({ viewer: viewer(role), name: demoUserForRole(role).fullName, type: "person" as const });
  let store = createMemoryStore(() => new Date("2026-12-16T10:00:00Z"));
  beforeEach(() => {
    resetMemoryStoreForTests();
    store = createMemoryStore(() => new Date("2026-12-16T10:00:00Z"));
  });

  it("freelancers and clients can't see or add call sheet files or templates", async () => {
    const projects = await store.list(viewer("leadership"), "projects");
    await store.insert(actor("employee"), "callSheetTemplates", { name: "Ours", fileName: "a.docx", filePath: "templates/a.docx", fields: [], isDefault: true });
    await store.insert(actor("employee"), "projectFiles", { projectId: projects[0].id, label: "Call sheet", fileName: "a.pdf", filePath: "x/a.pdf", contentType: "application/pdf", sizeBytes: 10, kind: "call_sheet_pdf", callSheetId: null });
    for (const role of ["freelance", "client"] as const) {
      expect(await store.list(viewer(role), "projectFiles")).toEqual([]);
      expect(await store.list(viewer(role), "callSheetTemplates")).toEqual([]);
      await expect(store.insert(actor(role), "callSheetTemplates", { name: "x", fileName: "x", filePath: "x", fields: [], isDefault: false })).rejects.toThrow();
    }
    expect(await store.list(viewer("employee"), "projectFiles")).toHaveLength(1);
  });
});

describe("every documented placeholder has data", () => {
  it("maps each FIELD_GUIDE tag to a value key", async () => {
    const { FIELD_GUIDE } = await import("@/lib/production/call-sheet-template");
    const data = templateData(input);
    for (const field of FIELD_GUIDE) expect(data, field.tag).toHaveProperty(normaliseTag(field.tag));
  });
});

describe("Maverick template: props, kit, wardrobe and the map", () => {
  const maverick = new Uint8Array(readFileSync("public/templates/maverick-call-sheet-template.docx"));

  it("asks the AI only for the fields and the wardrobe rows the hub doesn't have", () => {
    expect(unknownTags(templateTags(maverick)).sort()).toEqual(["#Wardrobe table", "Client contacts on the day", "Talent"].sort());
  });

  it("fills props per shot, kit rows, wardrobe rows and swaps in the map picture", async () => {
    const { replaceImage, MAP_IMAGE_ALT } = await import("@/lib/production/call-sheet-template");
    const withProps: CallSheetInput = {
      ...input,
      shoot: { ...input.shoot, runningOrder: [{ time: "09:00", item: "Pro shop", props: "Branded umbrellas" }] },
      kit: [{ name: "DJI Inspire 3", category: "drone", broughtBy: "Tom Ashworth" }],
    };
    const map = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
    const filled = fillTemplate(maverick, templateData(withProps), { Talent: "Two members", "Client contacts on the day": "Pat", "Wardrobe table": [{ Who: "Crew", Wardrobe: "Dark, no logos" }] }, map);
    const text = docText(filled);
    expect(text).not.toContain("{{");
    for (const expected of ["Branded umbrellas", "DJI Inspire 3", "Drone", "Tom Ashworth", "Dark, no logos", "Two members"]) expect(text).toContain(expected);
    const zip = new PizZip(filled);
    const media = Object.keys(zip.files).filter((name) => name.startsWith("word/media/"));
    expect(media.some((name) => Buffer.from(zip.file(name)!.asUint8Array()).equals(Buffer.from(map)))).toBe(true);
    expect(replaceImage(new PizZip(starter), MAP_IMAGE_ALT, map)).toBe(false);
  });

  it("stitches OpenStreetMap tiles into one map with a pin when there's no Google key", async () => {
    const { PNG } = await import("pngjs");
    const { locationMap, MAP_WIDTH, MAP_HEIGHT } = await import("@/lib/production/static-map");
    const tile = new PNG({ width: 256, height: 256 });
    tile.data.fill(200);
    const tileBytes = PNG.sync.write(tile);
    const urls: string[] = [];
    const fetchImpl = (async (url: string) => {
      urls.push(url);
      return new Response(new Uint8Array(tileBytes));
    }) as unknown as typeof fetch;
    const map = await locationMap(53.1, -6.2, fetchImpl);
    expect(map?.source).toBe("osm");
    const png = PNG.sync.read(Buffer.from(map!.png));
    expect([png.width, png.height]).toEqual([MAP_WIDTH, MAP_HEIGHT]);
    expect(urls.every((url) => url.startsWith("https://tile.openstreetmap.org/15/"))).toBe(true);
    expect(await locationMap(null, null, fetchImpl)).toBeNull();
  });
});
