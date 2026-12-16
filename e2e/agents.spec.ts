import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("AI agents admin", () => {
  test("Leadership adds an AI agent, runs it, and it sits with the others", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/admin?tab=agents");
    await expect(page.getByTestId("ai-status")).toContainText("AI isn't connected yet");
    await expect(page.getByTestId("agent-digest")).toBeVisible();

    await page.getByTestId("add-agent").click();
    const name = `Brief checker ${Date.now()}`;
    await page.getByLabel("Name").fill(name);
    await page.getByLabel("What it does, in one line").fill("Checks new briefs for missing details");
    await page.getByLabel("Instructions").fill("Look at each project brief and list anything missing: dates, locations, deliverables.");
    await page.getByRole("button", { name: "Add agent", exact: true }).click();

    const card = page.locator('[data-testid^="agent-custom-brief-checker"]').filter({ hasText: name });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Run now" }).click();
    await expect(card.locator('[data-testid^="run-result-"]')).toContainText("Built-in draft");

    await card.getByRole("button", { name: "Remove" }).click();
    await card.getByRole("button", { name: "Yes, remove it" }).click();
    await expect(page.getByText(name)).toHaveCount(0);
  });

  test("Task accuracy runs from its card", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/admin?tab=agents");
    const card = page.getByTestId("agent-task-accuracy");
    await card.getByRole("button", { name: "Run now" }).click();
    await expect(card.getByTestId("run-result-task-accuracy")).toBeVisible();
  });

  test("Projects has a clear New Project button", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/projects");
    const button = page.getByTestId("new-project");
    await expect(button).toHaveText("New Project");
    await button.click();
    await expect(page).toHaveURL(/\/projects\/new/);
    await expect(page.getByRole("heading", { name: "New Project" })).toBeVisible();
  });
});
