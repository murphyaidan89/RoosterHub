import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("Call sheet templates, PDFs and Gmail drafts", () => {
  test("upload a Word template, draft a call sheet, get the PDF on the project, approve it to Gmail drafts", async ({ page }) => {
    test.setTimeout(90_000);
    await signInAs(page, "leadership");

    await page.goto("/production?tab=callsheets");
    const templates = page.getByTestId("call-sheet-templates");
    await templates.getByLabel("Word file (.docx)").setInputFiles("public/templates/rooster-call-sheet-template.docx");
    await templates.getByLabel("Name").fill("Maverick e2e");
    await templates.getByRole("button", { name: "Upload template" }).click();
    await expect(templates.getByRole("status")).toContainText('Template "Maverick e2e" uploaded');
    await expect(templates.getByRole("status")).toContainText("What to wear");

    await page.goto("/production/sd-dunlewey");
    await page.getByRole("button", { name: /Draft call sheet/ }).click();
    // No Google keys in this run: the template is filled as Word and the PDF uses the hub's layout.
    await expect(page.getByText(/Your template was filled/)).toBeVisible({ timeout: 30_000 });
    const files = page.getByTestId("project-files");
    await expect(files.getByRole("link", { name: /Call sheet v1: Dunlewey/ }).first()).toBeVisible();

    const pdfHref = await files.locator("a[href^='/api/files/']").first().getAttribute("href");
    const pdf = await page.evaluate(async (href) => {
      const response = await fetch(href);
      const bytes = new Uint8Array(await response.arrayBuffer());
      return { type: response.headers.get("content-type"), head: String.fromCharCode(...bytes.slice(0, 5)) };
    }, pdfHref!);
    expect(pdf).toEqual({ type: "application/pdf", head: "%PDF-" });

    await page.goto("/projects/pr-dunlewey?tab=files");
    await expect(page.getByTestId("project-files").getByText(/Call sheet v1: Dunlewey/).first()).toBeVisible();

    await page.goto("/approvals?tab=all");
    const card = page.getByTestId("approval-card").filter({ hasText: /Send call sheet v1: Dunlewey/ }).first();
    await card.getByTestId("approve-gmail-draft").click();
    await expect(card.getByText(/Saved as a Gmail draft/)).toBeVisible();
    await page.goto("/production/sd-dunlewey");
    await expect(page.getByText(/sent \d\d\/\d\d\/\d{4}/).first()).toBeVisible();
  });

  test("a freelancer can't open the hub's files", async ({ page }) => {
    await signInAs(page, "freelance");
    const response = await page.request.get("/api/files/anything", { maxRedirects: 0 });
    expect([307, 308, 404]).toContain(response.status());
    await page.goto("/production?tab=callsheets");
    await expect(page.getByTestId("call-sheet-templates")).toHaveCount(0);
  });
});
