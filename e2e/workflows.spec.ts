import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("day-to-day work", () => {
  test("a producer opens a project and its tabs", async ({ page }) => {
    await signInAs(page, "employee");
    await page.goto("/projects");
    await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
    await page.goto("/projects/pr-kil-summer");
    const tabs = page.getByRole("navigation", { name: "Sections" });
    for (const tab of ["Tasks", "Deck", "Shoot days", "Deliverables"]) {
      await expect(tabs.getByRole("link", { name: new RegExp(`^${tab}`) })).toBeVisible();
    }
    // Budgets are for Leadership & Ops only.
    await expect(tabs.getByRole("link", { name: /^Budget/ })).toHaveCount(0);
  });

  test("Ask the Hub answers from what you can see", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.getByTestId("ask-the-hub").filter({ visible: true }).click();
    await page.getByPlaceholder(/Ask anything/).fill("Which invoices are overdue?");
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("hub-answer").last()).toBeVisible();
  });

  test("Leadership sees the approval queue and admin", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/approvals");
    await expect(page.getByRole("heading", { level: 1, name: "Approvals" })).toBeVisible();
    await page.goto("/admin?tab=workspace");
    await expect(page.getByRole("heading", { level: 1, name: "Admin" })).toBeVisible();
    await expect(page.getByText("Restore starting records")).toBeVisible();
  });

  test("Leadership syncs from the built-in Monday boards and the project shows its Monday item", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/admin?tab=integrations");
    const panel = page.getByTestId("monday-panel");
    await expect(panel.getByText("Rooster · Projects")).toBeVisible();
    await panel.getByRole("button", { name: "Sync from Monday" }).click();
    await expect(panel.getByText(/Synced from the built-in Monday boards/)).toBeVisible();
    await page.goto("/projects/pr-leinster");
    await expect(page.getByTestId("project-monday")).toContainText("Shoot week");
    await page.goto("/projects/pr-leinster?tab=tasks");
    await expect(page.getByText("Confirm finish-line camera position with the organisers").first()).toBeVisible();
  });

  test("a freelancer sees their shoot-day deck without rates", async ({ page }) => {
    await signInAs(page, "freelance");
    await page.goto("/portal/crew/deck");
    await expect(page.getByRole("heading", { level: 2, name: "Crew on the day" })).toBeVisible();
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(/day rate|budget|margin|€/i);
  });
});
