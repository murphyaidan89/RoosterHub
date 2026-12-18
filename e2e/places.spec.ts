import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("Location search, maps and weather", () => {
  test("a new project with a newly added client and a searched location", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/projects/new");
    await page.getByPlaceholder("e.g. Spring membership film").fill("Autumn open day");

    // Add a brand-new client from the dropdown.
    await page.getByRole("button", { name: "Client" }).click();
    await page.getByPlaceholder("Search or add a client").fill("Lough Erne Test Club");
    await page.getByTestId("combobox-create").click();
    await expect(page.getByRole("button", { name: "Client" })).toContainText("Lough Erne Test Club");

    // Type-ahead place search: results appear without pressing a button.
    const search = page.getByRole("combobox", { name: "Location" });
    await search.fill("Galw");
    await page.getByTestId("place-results").getByRole("button", { name: /^Galway/ }).first().click();
    await expect(page.getByTestId("place-picked")).toContainText("Galway");
    await expect(page.getByTestId("place-picked").getByTestId("map-preview").locator("iframe")).toHaveAttribute("src", /maps\.google\.com\/maps\?q=53\.27/);

    // Weather appears once a date is picked.
    const day = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    await page.locator("input[type=date]").first().fill(day);
    await expect(page.getByTestId("weather-preview")).toContainText("Weather at Galway");

    await page.getByTestId("create-project").click();
    await expect(page).toHaveURL(/\/projects\/(?!new)[^/]+$/, { timeout: 20_000 });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Autumn Open Day");
    await expect(page.getByTestId("map-preview").first()).toBeVisible();
  });

  test("Add location finds the place and fills its name and map", async ({ page }) => {
    await signInAs(page, "leadership");
    await page.goto("/production?tab=locations");
    await page.getByRole("button", { name: "Add location" }).click();
    const form = page.getByTestId("form-view");
    await form.getByRole("combobox", { name: "Address" }).fill("Kilkenny");
    await form.getByTestId("place-results").getByRole("button", { name: /Kilkenny/ }).first().click();
    await expect(form.getByTestId("map-preview")).toBeVisible();
    await expect(form.locator("#form-name")).toHaveValue("Kilkenny");
  });
});
