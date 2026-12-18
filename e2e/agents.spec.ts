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

test.describe("sidebar", () => {
  test("groups read Personal, Work, Library, Admin; My work shows only yours", async ({ page }) => {
    await signInAs(page, "employee");
    const nav = page.getByRole("navigation", { name: "Main" });
    for (const heading of ["Personal", "Work", "Library"]) await expect(nav.locator("div").filter({ hasText: new RegExp(`^${heading}$`) }).first()).toBeVisible();
    await expect(nav.getByText("Business", { exact: true })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "My work" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Post & reviews" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Reviews", exact: true })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Projects", exact: true })).toBeVisible();

    await page.goto("/projects");
    const all = Number(await page.getByRole("link", { name: /^Projects\s*\d+$/ }).textContent().then((t) => t?.replace(/\D/g, "")));
    await page.goto("/my-projects?tab=projects");
    await expect(page.getByRole("heading", { level: 1, name: "My work" })).toBeVisible();
    const mine = Number(await page.getByRole("link", { name: /^My projects\s*\d+$/ }).textContent().then((t) => t?.replace(/\D/g, "")));
    expect(mine).toBeGreaterThan(0);
    expect(mine).toBeLessThan(all);
  });

  test("Leadership sees Settings under Admin", async ({ page }) => {
    await signInAs(page, "leadership");
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  });
});
