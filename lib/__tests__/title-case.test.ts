import { describe, expect, it } from "vitest";

import { titleCaseFields, toTitleCase } from "@/lib/text/title-case";

describe("title case", () => {
  it("capitalises words, keeping small words low mid-name", () => {
    expect(toTitleCase("Kilbrannagh · Summer membership film")).toBe("Kilbrannagh · Summer Membership Film");
    expect(toTitleCase("confirm interview with head professional")).toBe("Confirm Interview with Head Professional");
    expect(toTitleCase("the K Club · a day on the course")).toBe("The K Club · A Day on the Course");
    expect(toTitleCase("Ashgrove Park · pro-am")).toBe("Ashgrove Park · Pro-Am");
  });

  it("leaves codes, formats and odd capitals alone", () => {
    expect(toTitleCase("Summer social cut-downs · 9:16 (x8)")).toBe("Summer Social Cut-Downs · 9:16 (x8)");
    expect(toTitleCase("upload to Frame.io for McCann")).toBe("Upload to Frame.io for McCann");
    expect(toTitleCase("M26-4821 brief")).toBe("M26-4821 Brief");
    expect(toTitleCase("Sinéad Walsh")).toBe("Sinéad Walsh");
    expect(toTitleCase("órla ní bhriain")).toBe("Órla Ní Bhriain");
  });

  it("only touches the listed fields", () => {
    expect(titleCaseFields("tasks", { title: "lock kit list", notes: "lower case stays" })).toEqual({ title: "Lock Kit List", notes: "lower case stays" });
    expect(titleCaseFields("invoices", { number: "mav-1" })).toEqual({ number: "mav-1" });
  });
});
