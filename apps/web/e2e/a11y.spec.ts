import { expect, test } from "@playwright/test";
import { expectAccessible, seed, settle } from "./helpers";

const PAGES = ["/home", "/jobs", "/jobs/000000000000000000000000000000a2", "/approvals", "/contacts", "/activity", "/settings", "/privacy", "/admin"];

for (const lang of ["ar", "en"] as const) {
  test.describe(`axe WCAG 2.1 AA · ${lang}`, () => {
    test("onboarding (fresh)", async ({ page, context, baseURL }) => {
      await seed(context, baseURL!, { lang });
      await page.goto("/onboarding");
      await settle(page);
      await expectAccessible(page, `onboarding ${lang}`);
    });
    for (const path of PAGES) {
      test(path, async ({ page, context, baseURL }) => {
        await seed(context, baseURL!, { scenario: "full", admin: true, lang });
        await page.goto(path);
        await settle(page);
        await expectAccessible(page, `${path} ${lang}`);
      });
    }
  });
}

test.describe("axe · dark mode", () => {
  for (const path of ["/home", "/jobs/000000000000000000000000000000a0", "/settings"]) {
    test(`dark ${path}`, async ({ page, context, baseURL }) => {
      await seed(context, baseURL!, { scenario: "full", admin: true, lang: "ar", theme: "dark" });
      await page.goto(path);
      await expect(page.locator("html")).toHaveClass(/dark/);
      await settle(page);
      await expectAccessible(page, `dark ${path}`);
    });
  }
});

test("keyboard: skip link, tab order reaches primary actions", async ({ page, context, baseURL }) => {
  await seed(context, baseURL!, { scenario: "full", lang: "en" });
  await page.goto("/home");
  await settle(page);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  // Approve-all is reachable by keyboard
  const approve = page.getByTestId("approve-all");
  for (let i = 0; i < 40 && !(await approve.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(approve).toBeFocused();
});
