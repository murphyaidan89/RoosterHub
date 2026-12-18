import { expect, test } from "@playwright/test";

import { SECTIONS } from "@/lib/nav/sections";
import { signInAs } from "./helpers";

test.describe("sign-in and role routing", () => {
  test("anyone signed out is sent to sign in", async ({ page }) => {
    for (const path of ["/", "/home", "/admin", "/portal/client", "/portal/crew"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
    }
  });

  test("each role lands where it belongs", async ({ page }) => {
    await signInAs(page, "leadership");
    await expect(page.getByTestId("greeting")).toContainText("Aidan");
    await page.context().clearCookies();

    await signInAs(page, "employee");
    await expect(page.getByTestId("greeting")).toContainText("Cian");
    await page.context().clearCookies();

    await signInAs(page, "freelance");
    await expect(page.getByRole("heading", { name: "My jobs" })).toBeVisible();
    await page.context().clearCookies();

    await signInAs(page, "client");
    await expect(page.getByRole("heading", { name: "My projects" })).toBeVisible();
    await expect(page.getByText("Kilbrannagh Golf & Country Club").first()).toBeVisible();
  });

  test("a forged session cookie is rejected", async ({ page, context }) => {
    await signInAs(page, "employee");
    const cookie = (await context.cookies()).find((c) => c.name === "rooster_demo_session")!;
    const forged = cookie.value.replace("000000000002", "000000000001");
    await context.addCookies([{ ...cookie, value: forged }]);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe("what each role can reach", () => {
  test("Leadership & Ops can open every section", async ({ page }) => {
    await signInAs(page, "leadership");
    const nav = page.getByRole("navigation", { name: "Main" });
    for (const section of SECTIONS.filter((row) => row.inNav !== false)) {
      await expect(nav.getByRole("link", { name: section.title, exact: true })).toBeVisible();
    }
    for (const section of SECTIONS) {
      await page.goto(section.href);
      // Client reviews sit under Post & reviews in the menu, so that page carries its heading.
      await expect(page.getByRole("heading", { level: 1, name: section.inNav === false ? "Post & reviews" : section.title })).toBeVisible();
      await expect(page.getByTestId("no-access")).toHaveCount(0);
      if (section.id === "home") await expect(page.getByTestId("leadership-dashboard")).toBeVisible();
    }
  });

  test("employees don't get Admin or the Business group", async ({ page }) => {
    await signInAs(page, "employee");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "Projects", exact: true })).toBeVisible();
    await expect(nav.getByText("Business", { exact: true })).toHaveCount(0);
    for (const title of ["Settings", "Clients & sales", "Finance", "Reports", "People"]) {
      await expect(nav.getByRole("link", { name: title, exact: true })).toHaveCount(0);
    }

    // Typing the address doesn't get round it: the server refuses.
    for (const path of ["/admin", "/sales", "/finance", "/reports", "/people"]) {
      await page.goto(path);
      await expect(page.getByTestId("no-access"), path).toBeVisible();
    }

    // ⌘K doesn't offer them either.
    await page.goto("/home");
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByPlaceholder(/jump to a section/).fill("finance");
    await expect(page.getByRole("option", { name: "Finance", exact: true })).toHaveCount(0);
  });

  test("freelancers stay in the crew portal", async ({ page }) => {
    await signInAs(page, "freelance");
    for (const path of ["/home", "/finance", "/admin", "/crew", "/portal/client", "/portal/client/invoices"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/portal\/crew$/);
    }
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  });

  test("clients stay in the client portal", async ({ page }) => {
    await signInAs(page, "client");
    for (const path of ["/home", "/finance", "/admin", "/projects", "/portal/crew"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/portal\/client$/);
    }
    // No build-plan or practice wording anywhere a client looks.
    await expect(page.getByText(/M\d+ ·|sample data|demo/i)).toHaveCount(0);
  });
});

test.describe("shell", () => {
  test("role switcher changes who you are", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.getByTestId("role-switcher").filter({ visible: true }).click();
    await page.getByTestId("switch-client").click();
    await expect(page).toHaveURL(/\/portal\/client$/);
    await page.getByTestId("role-switcher").filter({ visible: true }).click();
    await page.getByTestId("switch-employee").click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByTestId("greeting")).toContainText("Cian");
  });

  test("⌘K jumps to a section", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByPlaceholder(/jump to a section/).fill("crew");
    await page.getByRole("option", { name: "Crew & talent", exact: true }).click();
    await expect(page).toHaveURL(/\/crew$/);
  });

  test("sign out", async ({ page }) => {
    await signInAs(page, "employee");
    await page.getByTestId("user-menu").click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/home");
    await expect(page).toHaveURL(/\/login$/);
  });
});

test("@mobile producers can navigate on a phone", async ({ page }) => {
  await signInAs(page, "employee");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Production", exact: true }).click();
  await expect(page).toHaveURL(/\/production$/);
  await expect(page.getByRole("heading", { level: 1, name: "Production" })).toBeVisible();
});
