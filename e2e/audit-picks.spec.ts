import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("audit picks (18/12/2026)", () => {
  test("a signer can sign from the link without an account", async ({ page }) => {
    await page.goto("/sign/not-a-real-token-at-all");
    await expect(page.getByTestId("sign-invalid")).toBeVisible();

    await page.goto("/sign/seed-sent-dunlewey-sow");
    await expect(page.getByTestId("sign-page")).toContainText("Statement of work · Winter golf breaks");
    await expect(page.getByTestId("sign-page")).not.toContainText("€");
    await page.getByRole("button", { name: "Sign", exact: true }).click();
    await expect(page.getByText("Type your full name to sign.").last()).toBeVisible();
    await page.getByLabel("Type your full name to sign").fill("Club Secretary");
    await page.getByLabel("I agree").check();
    await page.getByRole("button", { name: "Sign", exact: true }).click();
    await expect(page.getByTestId("sign-result")).toContainText("Signed");
  });

  test("sending for signature goes through Approvals first", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/projects/pr-glenmara?tab=files");
    const panel = page.getByTestId("signatures-panel");
    await panel.getByTestId("request-signature").click();
    await panel.getByLabel("Their name").fill("Test Signer");
    await panel.getByLabel("Their email").fill("signer@glenmara.example");
    await panel.getByRole("button", { name: "Put it in Approvals" }).click();
    await expect(panel.getByTestId("signature-list")).toContainText("Waiting for approval");
    await expect(panel.getByRole("button", { name: "Copy signing link" })).toHaveCount(0);
    await page.goto("/approvals");
    await expect(page.getByText("Send for signature: Statement of work").first()).toBeVisible();
  });

  test("project shows the journey strip and the wrap report", async ({ page }) => {
    await signInAs(page, "employee");
    await page.goto("/projects/pr-kil-summer");
    await expect(page.getByTestId("journey-strip")).toBeVisible();
    await expect(page.getByTestId("journey-strip")).not.toContainText("Deposit invoiced");
    await page.goto("/projects/pr-kil-summer?tab=wrap");
    await expect(page.getByTestId("wrap-report")).toBeVisible();
    await expect(page.getByTestId("wrap-report")).not.toContainText("Margin");
  });

  test("employees have their own time and leave page", async ({ page }) => {
    await signInAs(page, "employee");
    await page.getByRole("link", { name: "My time & leave" }).click();
    await expect(page).toHaveURL(/\/me/);
    await expect(page.getByRole("heading", { name: "My time & leave" })).toBeVisible();
  });
});
