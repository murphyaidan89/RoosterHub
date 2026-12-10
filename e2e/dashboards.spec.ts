import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("role dashboards", () => {
  test("Leadership sees money, margins, happiness, pipeline and AI spend", async ({ page }) => {
    await signInAs(page, "leadership");
    await expect(page.getByTestId("leadership-dashboard")).toBeVisible();
    for (const id of ["kpi-invoiced", "kpi-overdue", "kpi-margin", "kpi-happiness", "panel-budgets", "panel-pipeline", "panel-agents"]) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    await expect(page.getByTestId("budget-row").filter({ hasText: "Over budget" })).toHaveCount(1);
  });

  test("Employee sees projects and tasks, and not a single money figure", async ({ page }) => {
    await signInAs(page, "employee");
    await expect(page.getByTestId("employee-dashboard")).toBeVisible();
    await expect(page.getByTestId("my-task").first()).toBeVisible();
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(/[€£$]/);
    expect(text).not.toMatch(/margin|budget/i);
  });

  test("Client sees only their own projects and invoices, never costs", async ({ page }) => {
    await signInAs(page, "client");
    await expect(page.getByTestId("client-dashboard")).toBeVisible();
    await expect(page.getByTestId("client-invoice").filter({ hasText: "Overdue" })).toHaveCount(1);
    const text = await page.locator("main").innerText();
    for (const other of ["Ballyfane", "Rathcoole", "Glenmara", "Harbour House", "Leinster"]) expect(text).not.toContain(other);
    expect(text).not.toMatch(/margin|budget|forecast cost|at risk|off track/i);
    expect(text).not.toContain("MAV-1059"); // a draft invoice
  });

  test("Freelancer sees their own bookings and invoices, no rates", async ({ page }) => {
    await signInAs(page, "freelance");
    await expect(page.getByTestId("freelancer-dashboard")).toBeVisible();
    await expect(page.getByTestId("booking")).toHaveCount(4);
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(/day rate|budget|margin/i);
    expect(text).not.toContain("GK-112"); // another crew member's invoice
  });
});
