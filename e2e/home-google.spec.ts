import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("Home: meetings and inbox summary", () => {
  test("shows sample data, not a real inbox, when no Google account is connected", async ({ page }) => {
    await signInAs(page, "leadership");
    const summary = page.getByTestId("google-summary");
    await expect(summary).toBeVisible();
    await expect(page.getByTestId("google-source")).toHaveText("Google not connected");
    await expect(page.getByTestId("google-not-configured")).toBeVisible();
    await expect(page.getByTestId("google-meetings").locator("li").first()).toBeVisible();
    await expect(page.getByTestId("google-messages").locator("li")).toHaveCount(3);
  });

  test("the connect route refuses anyone not signed in as staff", async ({ page }) => {
    await page.goto("/api/integrations/google/connect");
    await expect(page).toHaveURL(/\/login$/);
    await signInAs(page, "client");
    await page.goto("/api/integrations/google/connect");
    await expect(page).toHaveURL(/\/portal\/client$/);
  });

  test("Leadership connects Google from Settings → Integrations, which says what isn't set up", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/admin?tab=integrations");
    await expect(page.getByTestId("google-connection")).toContainText("Add GOOGLE_CLIENT_ID");
    await page.goto("/api/integrations/google/connect");
    await expect(page).toHaveURL(/\/admin\?tab=integrations&google=not-configured$/);
    await expect(page.getByTestId("google-connection")).toContainText("Google keys aren't set up");
  });
});
