import { expect, type Page } from "@playwright/test";

import type { Role } from "@/lib/auth/roles";

export async function signInAs(page: Page, role: Role) {
  await page.goto("/login");
  await page.getByTestId(`demo-login-${role}`).click();
  const landing = role === "freelance" ? "/portal/crew" : role === "client" ? "/portal/client" : "/home";
  await expect(page).toHaveURL(new RegExp(`${landing}$`));
}
