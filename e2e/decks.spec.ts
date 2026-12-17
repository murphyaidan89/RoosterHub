import { expect, test, type Page } from "@playwright/test";

import { signInAs } from "./helpers";

/** Fetched from the page so the sign-in cookie goes with it. */
const fetchDeck = (page: Page, kind: string) =>
  page.evaluate(async (url) => {
    const response = await fetch(url, { redirect: "manual" });
    return [response.status, response.headers.get("content-type") ?? ""] as const;
  }, `/api/projects/pr-kil-summer/slides/${kind}`);

test.describe("project decks", () => {
  test("both decks show on the Decks and Files & links tabs, with a PowerPoint export", async ({ page }) => {
    await signInAs(page, "employee");
    await page.goto("/projects/pr-kil-summer?tab=deck");
    const decks = page.getByTestId("project-decks");
    await expect(decks.getByRole("heading", { name: /Pre-production deck/ })).toBeVisible();
    await expect(decks.getByRole("heading", { name: /Shoot day deck/ })).toBeVisible();

    await page.goto("/projects/pr-kil-summer?tab=files");
    const files = page.getByTestId("files-decks");
    await expect(files.getByText("Pre-production deck", { exact: true }).last()).toBeVisible();
    await expect(files.getByRole("link", { name: /PowerPoint/ })).toHaveCount(2);

    const [status, type] = await fetchDeck(page, "shoot_day");
    expect(status).toBe(200);
    expect(type).toContain("presentationml");
  });

  test("freelancers can't download a deck", async ({ page }) => {
    await signInAs(page, "freelance");
    const [status] = await fetchDeck(page, "pre_production");
    expect(status).toBe(403);
  });
});
