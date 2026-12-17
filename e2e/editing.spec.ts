import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

/** Projects and tasks edit like a PM tool (Aidan, 10/12/2026). */
test.describe("editing like a PM tool", () => {
  test("add, change, add a subtask to, and delete a task right in the list", async ({ page }) => {
    const name = `E2E task ${Date.now()}`;
    await signInAs(page, "employee");
    await page.goto("/projects/pr-kil-summer?tab=tasks");

    // Quick add: type a name, press Enter.
    const add = page.getByRole("textbox", { name: "Add task" }).last();
    await add.fill(name);
    await add.press("Enter");
    const row = page.locator('[data-testid="grid-row"][data-depth="0"]').filter({ hasText: name });
    await expect(row).toHaveCount(1);

    // Change the status from its cell, and add a brand-new status from the same dropdown.
    await row.getByRole("button", { name: "Change status" }).click();
    await page.getByPlaceholder(/Search or add a status/).fill("Waiting on client");
    await page.getByTestId("combobox-create").click();
    await expect(row.getByText("Waiting on client")).toBeVisible();

    // Tick it off.
    await row.getByTestId("complete-toggle").click();
    await expect(row.getByText("Done")).toBeVisible();

    // A subtask under it.
    await row.hover();
    await row.getByRole("button", { name: "Add a subtask" }).click();
    const sub = page.getByRole("textbox", { name: "Add subtask" });
    await sub.fill(`${name} sub`);
    await sub.press("Enter");
    await expect(page.getByTestId("grid-row").filter({ hasText: `${name} sub` })).toHaveCount(1);
    await expect(row.getByText("0/1")).toBeVisible();

    // Delete it, subtask and all.
    await row.hover();
    await row.getByTestId("delete-row").click();
    await row.getByTestId("confirm-delete").click();
    await expect(page.getByTestId("grid-row").filter({ hasText: name })).toHaveCount(0);
  });

  test("tasks are listed closest date first", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/projects?tab=tasks");
    // One group per project, as on the Monday board. Within each group, open
    // top-level tasks run closest date first; the groups follow their first task.
    const groups = await page.getByTestId("grid-group").evaluateAll((sections) =>
      sections.map((section) =>
        [...section.querySelectorAll('[data-testid="grid-row"][data-depth="0"]')]
          .filter((row) => !row.querySelector('[aria-label="Mark as not done"]'))
          .map((row) => (row.textContent ?? "").match(/(\d{2})\/(\d{2})\/(\d{4})/))
          .filter((match): match is RegExpMatchArray => Boolean(match))
          .map((match) => `${match[3]}-${match[2]}-${match[1]}`),
      ),
    );
    expect(groups.length).toBeGreaterThan(1);
    for (const dues of groups) expect([...dues].sort()).toEqual(dues);
    const firsts = groups.filter((dues) => dues.length).map((dues) => dues[0]);
    expect([...firsts].sort()).toEqual(firsts);
  });

  test("project details edit in place; only Leadership can add a client from the dropdown", async ({ page }) => {
    await signInAs(page, "employee");
    await page.goto("/projects/pr-kil-summer");
    const details = page.getByTestId("record-fields-projects");
    await details.getByRole("button", { name: "Change client" }).click();
    await page.getByPlaceholder(/Search/).fill("Brand new club");
    await expect(page.getByTestId("combobox-create")).toHaveCount(0);
    await page.keyboard.press("Escape");

    await details.getByRole("button", { name: "Edit next milestone" }).click();
    const box = details.getByRole("textbox", { name: "Next milestone" });
    await box.fill("Edited from the e2e test");
    await box.press("Enter");
    await expect(details.getByText("Edited from the e2e test")).toBeVisible();
  });

  test("a project name in the list opens the project; it's renamed on the project page", async ({ page }) => {
    await signInAs(page, "employee");
    await page.goto("/projects");
    const link = page.getByTestId("open-row-link").first();
    const name = (await link.textContent())!.trim();
    await link.click();
    await expect(page).toHaveURL(/\/projects\/(?!new)[^/?]+$/);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

    await page.getByTestId("title-edit").click();
    const box = page.getByTestId("title-input");
    await box.fill(`${name} renamed`);
    await box.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: `${name} renamed` })).toBeVisible();
    await page.getByTestId("title-edit").click();
    await page.getByTestId("title-input").fill(name);
    await page.getByTestId("title-input").press("Enter");
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  });
});
