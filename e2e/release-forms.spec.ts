import { expect, test, type Page } from "@playwright/test";

import { signInAs } from "./helpers";

/** Fetches a link as the signed-in person: status, type and whether the body is a zip (Word) or PDF. */
async function fetchLink(page: Page, href: string) {
  return page.evaluate(async (url) => {
    const response = await fetch(url);
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { status: response.status, type: response.headers.get("content-type"), disposition: response.headers.get("content-disposition"), head: String.fromCharCode(...bytes.slice(0, 4)) };
  }, href);
}

test.describe("Talent and location release forms", () => {
  test("blank forms on Knowledge & templates, filled-in forms on a project and a shoot day", async ({ page }) => {
    await signInAs(page, "employee");

    await page.goto("/knowledge");
    const blank = page.getByTestId("release-downloads");
    await expect(blank.getByRole("link", { name: "Talent release" })).toBeVisible();
    await expect(blank.getByRole("link", { name: "Location release" })).toBeVisible();
    const word = await fetchLink(page, (await blank.getByRole("link", { name: "Talent release" }).getAttribute("href"))!);
    expect(word).toMatchObject({ status: 200, head: "PK\u0003\u0004" });
    expect(word.disposition).toContain("talent-release.docx");
    const pdf = await fetchLink(page, (await blank.getByRole("link", { name: "PDF to print" }).first().getAttribute("href"))!);
    expect(pdf).toMatchObject({ status: 200, head: "%PDF" });

    await page.goto("/production/sd-dunlewey");
    const day = page.getByTestId("release-downloads");
    const href = (await day.getByRole("link", { name: "Location release" }).getAttribute("href"))!;
    expect(href).toContain("shootDay=sd-dunlewey");
    const filled = await fetchLink(page, href);
    expect(filled).toMatchObject({ status: 200, head: "PK\u0003\u0004" });
    expect(filled.disposition).toContain("location-release-");

    await page.goto("/projects/pr-dunlewey?tab=shoots");
    await expect(page.getByTestId("release-downloads").getByRole("link", { name: "Talent release" })).toHaveAttribute("href", /project=pr-dunlewey/);
  });

  for (const role of ["freelance", "client"] as const) {
    test(`a ${role === "freelance" ? "freelancer" : "client"} can't download them`, async ({ page }) => {
      await signInAs(page, role);
      expect((await fetchLink(page, "/api/templates/release/talent?project=pr-dunlewey")).status).toBe(403);
    });
  }
});
