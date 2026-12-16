import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("integrations and live features", () => {
  test("Settings → Integrations lists every service with its setup steps", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/admin?tab=integrations");
    for (const key of ["xai", "weather", "maps", "frameio", "xero", "email", "chat", "cron", "google"]) {
      await expect(page.getByTestId(`integration-${key}`)).toBeVisible();
    }
    const frameio = page.getByTestId("integration-frameio");
    await expect(frameio.getByText("Not set up", { exact: true })).toBeVisible();
    await frameio.getByText("How to set it up").click();
    await expect(frameio.getByText("/api/integrations/frameio/callback").first()).toBeVisible();
    await expect(page.getByTestId("monday-panel")).toBeVisible();
  });

  test("connecting a service that isn't set up comes back with a clear message", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/api/integrations/xero/connect");
    await expect(page.getByTestId("integration-result")).toContainText("Xero isn't set up yet");
  });

  test("the call sheet builder writes a full call sheet", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/production/sd-kil-2");
    await page.getByRole("button", { name: /Draft call sheet/ }).click();
    await expect(page.getByText(/CALL SHEET v1/)).toBeVisible();
    await expect(page.getByText("Crew call: 07:30")).toBeVisible();
  });
});
