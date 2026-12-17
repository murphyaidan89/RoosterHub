import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("Calendar", () => {
  test("sits under Work below Inbox, shows the placeholder calendar and switches views", async ({ page }) => {
    await signInAs(page, "employee");
    const names = await page.getByRole("navigation").getByRole("link").allInnerTexts();
    expect(names.indexOf("Calendar")).toBe(names.indexOf("Inbox") + 1);
    await page.getByRole("link", { name: "Calendar" }).first().click();
    await expect(page.getByTestId("calendar-source")).toHaveText("Google not connected");
    await expect(page.getByTestId("calendar-time-grid")).toBeVisible();
    await expect(page.getByTestId("calendar-day-column")).toHaveCount(7);

    await page.getByTestId("view-day").click();
    await expect(page.getByTestId("calendar-day-column")).toHaveCount(1);
    await page.getByTestId("view-month").click();
    await expect(page.getByTestId("calendar-month")).toBeVisible();
    await page.getByTestId("view-year").click();
    await expect(page.getByTestId("calendar-year").getByRole("region")).toHaveCount(12);

    await page.goto("/calendar?view=month&date=2027-02-10");
    await expect(page.getByTestId("calendar-label")).toHaveText("February 2027");
    await page.getByRole("link", { name: "Next month" }).click();
    await expect(page.getByTestId("calendar-label")).toHaveText("March 2027");
  });

  test("add, change, join and remove a meeting", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/calendar?view=day&date=2030-01-15");
    await expect(page.getByTestId("calendar-label")).toHaveText("Tuesday 15/01/2030");
    await page.getByTestId("new-meeting").click();
    await page.getByLabel("Title", { exact: true }).fill("E2E planning call");
    await page.getByLabel("Start time").fill("11:00");
    await page.getByLabel("End time").fill("12:00");
    await page.getByLabel("Guests", { exact: true }).fill("someone@example.com");
    await page.getByRole("button", { name: "Add meeting" }).click();
    await expect(page.getByText("Meeting saved.")).toBeVisible();
    await expect(page.getByTestId("calendar-label")).toHaveText("Tuesday 15/01/2030");
    const card = page.getByTestId("calendar-event").filter({ hasText: "E2E planning call" });
    await expect(card).toBeVisible();
    await expect(card.getByTestId("join-meeting")).toBeVisible();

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

  test("freelancers can't open it", async ({ page }) => {
    await signInAs(page, "freelance");
    await page.goto("/calendar");
    await expect(page).toHaveURL(/\/portal\/crew/);
  });
});
