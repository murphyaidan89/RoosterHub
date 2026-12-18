import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("project budget sheet", () => {
  test("Leadership starts a line budget, edits it in place and the totals follow", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/projects/pr-dunlewey?tab=budget");
    await expect(page.getByTestId("budget-empty")).toBeVisible();
    await page.getByRole("button", { name: "Start from the standard lines" }).click();
    await expect(page.getByTestId("budget-sheet")).toBeVisible({ timeout: 15_000 });
    // The fee is set so the total matches the agreed €14,200.
    await expect(page.getByTestId("budget-total")).toContainText("€14,200");

    // Type an actual against the first line: spend goes up and it saves.
    const actual = page.getByTestId("budget-line").first().locator('input[data-col="actual"]');
    await actual.click();
    await actual.fill("450");
    await actual.press("Enter");
    await expect(page.getByTestId("budget-spent")).toContainText("€459");
    await expect(page.getByText("All changes saved")).toBeVisible();

    // Change a rate: the line's estimate and the total move.
    const rate = page.getByTestId("budget-line").first().locator('input[data-col="rate"]');
    await rate.click();
    await rate.fill("400");
    await rate.press("Tab");
    await expect(page.getByTestId("budget-total")).not.toContainText("€14,200");
    await expect(page.getByText("All changes saved")).toBeVisible();

    // The rest of the hub reads the same figures.
    await page.goto("/finance?tab=budgets");
    await expect(page.locator("main")).toContainText("Dunlewey");
    await page.reload();
    await page.goto("/projects/pr-dunlewey?tab=budget");
    await expect(page.getByTestId("budget-spent")).toContainText("€459");
  });

  test("the team can't open the Budget tab", async ({ page }) => {
    await signInAs(page, "employee");
    await page.goto("/projects/pr-dunlewey?tab=budget");
    await expect(page.getByTestId("budget-sheet")).toHaveCount(0);
    await expect(page.getByTestId("budget-empty")).toHaveCount(0);
  });
});

/** Fetches from inside the page, so the signed-in cookie goes with it. */
async function fetchIn(page: import("@playwright/test").Page, url: string) {
  return page.evaluate(async (href) => {
    const response = await fetch(href, { redirect: "manual" });
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { status: response.status, type: response.headers.get("content-type") ?? "", head: String.fromCharCode(...bytes.slice(0, 4)), text: new TextDecoder().decode(bytes) };
  }, url);
}

test("Leadership downloads a budget as PDF and CSV", async ({ page, request }) => {
  await signInAs(page, "leadership");
  await page.goto("/finance?tab=budgets");
  await expect(page.getByTestId("budget-download-list")).toContainText("Rathcoole");
  const pdf = await fetchIn(page, "/api/projects/pr-rathcoole/budget/pdf");
  expect(pdf.status).toBe(200);
  expect(pdf.type).toBe("application/pdf");
  expect(pdf.head).toBe("%PDF");
  const csv = await fetchIn(page, "/api/projects/pr-rathcoole/budget/csv");
  expect(csv.text).toContain("Production crew total");
  // Signed out: sent to sign in, never a file.
  const outsider = await request.get("/api/projects/pr-rathcoole/budget/pdf", { maxRedirects: 0 });
  expect(outsider.status()).toBe(307);
});

test("the team can't download budgets", async ({ page }) => {
  await signInAs(page, "employee");
  const response = await fetchIn(page, "/api/projects/pr-rathcoole/budget/csv");
  expect(response.status).toBe(403);
});
