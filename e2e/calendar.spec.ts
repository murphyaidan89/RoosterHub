import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("Calendar", () => {
  test("sits under Work below Inbox and shows the sample calendar with no keys", async ({ page }) => {
    await signInAs(page, "employee");
    const links = page.getByRole("navigation").getByRole("link");
    const names = await links.allInnerTexts();
    expect(names.indexOf("Calendar")).toBe(names.indexOf("Inbox") + 1);
    await page.getByRole("link", { name: "Calendar" }).first().click();
    await expect(page.getByTestId("calendar-source")).toHaveText("Sample calendar");
    await expect(page.getByTestId("calendar-event").first()).toBeVisible();
    await expect(page.getByTestId("join-meeting").first()).toBeVisible();
  });

  test("add, change and remove a meeting", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/calendar");
    await page.getByTestId("new-meeting").click();
    await page.getByLabel("Title", { exact: true }).fill("E2E planning call");
    await page.getByLabel("Start time").fill("11:00");
    await page.getByLabel("End time").fill("11:30");
    await page.getByLabel("Guests", { exact: true }).fill("someone@example.com");
    await page.getByRole("button", { name: "Add meeting" }).click();
    await expect(page.getByText("Meeting saved.")).toBeVisible();
    const card = page.getByTestId("calendar-event").filter({ hasText: "E2E planning call" });
    await expect(card).toBeVisible();

    await card.getByTestId("edit-meeting").click();
    await page.getByLabel("Title", { exact: true }).fill("E2E planning call (moved)");
    await page.getByRole("button", { name: "Save changes" }).click();
    const moved = page.getByTestId("calendar-event").filter({ hasText: "E2E planning call (moved)" });
    await expect(moved).toBeVisible();

    await moved.getByTestId("edit-meeting").click();
    await page.getByRole("button", { name: "Remove meeting" }).click();
    await page.getByTestId("confirm-remove").click();
    await expect(page.getByText("Meeting removed.")).toBeVisible();
    await expect(page.getByTestId("calendar-event").filter({ hasText: "E2E planning call" })).toHaveCount(0);
  });

  test("freelancers and clients can't open it", async ({ page }) => {
    await signInAs(page, "freelance");
    await page.goto("/calendar");
    await expect(page).toHaveURL(/\/portal\/crew/);
  });
});
