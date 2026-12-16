import { expect, test } from "@playwright/test";

import { signInAs } from "./helpers";

test.describe("Crew map", () => {
  test("shows a pin per crew member and who's near a chosen location, with no rates", async ({ page }) => {
    await signInAs(page, "employee");
    await page.goto("/crew?tab=map");
    const map = page.getByTestId("crew-map");
    await expect(map.locator(".leaflet-marker-icon").first()).toBeVisible();
    const pins = await map.locator(".leaflet-marker-icon").count();
    expect(pins).toBeGreaterThan(5);

    // Pick the first location: it's ringed and the nearest crew are listed in miles.
    const location = map.getByRole("combobox", { name: "Location" });
    const first = await location.locator("option").nth(1).getAttribute("value");
    await location.selectOption(first!);
    await map.getByRole("combobox", { name: "Within" }).selectOption("150");
    await expect(page.getByTestId("crew-near")).toContainText("within 150 miles");
    await expect(page.getByTestId("crew-near").locator("li").first()).toContainText("mi");

    // Dragging moves the map.
    const before = await map.locator(".leaflet-map-pane").getAttribute("style");
    const box = (await map.locator(".leaflet-container").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 150, box.y + box.height / 2 - 80, { steps: 8 });
    await page.mouse.up();
    await expect.poll(() => map.locator(".leaflet-map-pane").getAttribute("style")).not.toBe(before);

    await expect(map).not.toContainText("€");
  });
});
