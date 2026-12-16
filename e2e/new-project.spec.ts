import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("New Project", () => {
  test("budget, client contact, chosen deliverables and links all land on the project", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/projects/new");
    await page.getByPlaceholder("e.g. Spring membership film").fill("Members' night film");
    await page.getByRole("button", { name: "Client" }).click();
    await page.getByRole("option", { name: /Ballyfane/ }).first().click();

    await page.getByLabel("Client contact name").fill("Niamh Test");
    await page.getByLabel("Client contact email").fill("niamh@ballyfane.example");
    await page.getByLabel("Client contact phone").fill("+353 87 000 0000");
    await page.getByTestId("project-budget").fill("12500");

    // Untick the first package deliverable and add an extra one.
    const picker = page.getByTestId("deliverables-picker");
    const boxes = picker.getByRole("checkbox");
    const total = await boxes.count();
    expect(total).toBeGreaterThan(1);
    await boxes.first().uncheck();
    await picker.getByLabel("Add a deliverable").fill("Behind-the-scenes reel");
    await picker.getByRole("button", { name: "Add" }).click();
    await expect(picker.getByText(`${total} ticked`)).toBeVisible();

    const links = page.getByTestId("project-links");
    await links.getByLabel("Name", { exact: true }).fill("Client brief");
    await links.getByLabel("Link", { exact: true }).fill("https://drive.google.com/drive/folders/test-brief");

    await page.locator("input[type=date]").first().fill(new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10));
    await page.getByTestId("create-project").click();
    await expect(page).toHaveURL(/\/projects\/(?!new)[^/?]+$/, { timeout: 20_000 });
    const url = page.url();

    await page.goto(`${url}?tab=deliverables`);
    await expect(page.getByText("Behind-the-scenes reel").first()).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`Deliverables\\s*${total}`) })).toBeVisible();

    await page.goto(`${url}?tab=files`);
    await expect(page.getByText("Client brief").first()).toBeVisible();

    await page.goto(`${url}?tab=budget`);
    await expect(page.locator("main")).toContainText("€12,500");

    await page.goto("/crew?tab=contacts");
    await expect(page.getByText("Niamh Test").first()).toBeVisible();
  });
});
