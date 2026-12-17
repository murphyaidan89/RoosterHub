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

    // Attach a brief: it's renamed with the project code.
    await page.getByTestId("attach-files").first().setInputFiles({ name: "Ballyfane brief.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test brief") });
    await expect(page.getByTestId("project-attachments").getByText("Ballyfane brief.pdf")).toBeVisible();
    await expect(page.getByLabel("Type of Ballyfane brief.pdf")).toHaveValue("brief");
    await expect(page.getByTestId("drive-folder-option").getByRole("checkbox")).toBeChecked();

    await page.locator("input[type=date]").first().fill(new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10));
    await page.getByTestId("create-project").click();
    await expect(page).toHaveURL(/\/projects\/(?!new)[^/?]+$/, { timeout: 20_000 });
    const url = page.url();

    await page.goto(`${url}?tab=deliverables`);
    await expect(page.getByText("Behind-the-scenes reel").first()).toBeVisible();
    await expect(page.getByRole("link", { name: new RegExp(`Deliverables\\s*${total}`) })).toBeVisible();

    // The project code is on the page, and on the attached file's name.
    const code = (await page.getByTestId("project-code").innerText()).trim().split(/\s/)[0];
    expect(code).toMatch(/^M\d{2}-\d{4}$/);
    await expect(page.getByTestId("drive-folder-link")).toHaveAttribute("href", /drive\.google\.com\/drive\/folders\//);

    await page.goto(`${url}?tab=files`);
    await expect(page.getByText("Client brief").first()).toBeVisible();
    const attached = page.getByTestId("attached-files");
    await expect(attached.getByRole("link", { name: `${code} · Brief · Ballyfane brief` })).toBeVisible();
    const href = (await attached.getByRole("link", { name: `${code} · Brief · Ballyfane brief` }).getAttribute("href"))!;
    expect(await page.evaluate(async (url) => (await fetch(url)).text(), href)).toContain("test brief");

    // Attach another from the project page.
    await attached.getByLabel("Type of file").selectOption("reference");
    await attached.getByTestId("attach-files").setInputFiles({ name: "moodboard.png", mimeType: "image/png", buffer: Buffer.from("png") });
    await expect(attached.getByRole("link", { name: `${code} · Reference · moodboard` })).toBeVisible({ timeout: 15_000 });

    // Codes are searchable and show in project lists.
    await page.goto("/projects");
    await expect(page.getByText(code).first()).toBeVisible();

    await page.goto(`${url}?tab=budget`);
    await expect(page.locator("main")).toContainText("€12,500");

    await page.goto("/crew?tab=contacts");
    await expect(page.getByText("Niamh Test").first()).toBeVisible();
  });
});

test.describe("Drive folder template", () => {
  test("Leadership changes the layout and the preview follows", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/admin?tab=workspace");
    const panel = page.getByTestId("drive-template");
    await expect(panel.getByTestId("drive-template-preview")).toContainText("01 Brief & Docs");
    await panel.getByRole("button", { name: "Add a folder" }).click();
    await panel.getByRole("textbox").last().fill("07 Social cut-downs");
    await expect(panel.getByTestId("drive-template-preview")).toContainText("07 Social cut-downs");
    await panel.getByTestId("save-drive-template").click();
    await expect(panel.getByRole("status")).toContainText("Folder template saved");
    await page.reload();
    await expect(page.getByTestId("drive-template-preview")).toContainText("07 Social cut-downs");
    // Put it back for other tests.
    await page.getByRole("button", { name: "Back to the standard layout" }).click();
    await page.getByTestId("save-drive-template").click();
    await expect(page.getByTestId("drive-template").getByRole("status")).toContainText("Folder template saved");
  });
});
