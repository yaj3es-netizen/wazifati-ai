// Runs only when REAL_API points at a running FastAPI backend (see TESTING.md). Uses the backend's own CV fixtures.
import { expect, test } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expectAccessible, expectNoHorizontalOverflow, settle } from "./helpers";

const FIX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../backend/tests/fixtures");

for (const lang of ["ar", "en"] as const) {
  test(`real backend · ${lang}: onboarding → start → dashboard pages`, async ({ page, context, baseURL }) => {
    test.setTimeout(120_000);
    await context.addCookies([{ name: "wz_lang", value: lang, url: baseURL! }]);
    await page.goto("/");
    await expect(page).toHaveURL(/\/onboarding/);
    const cont = lang === "ar" ? "متابعة" : "Continue";
    const skip = lang === "ar" ? "تخطَّ الآن" : "Skip for now";

    // 1 · real CV parse
    await page.getByTestId("cv-input").setInputFiles(path.join(FIX, lang === "ar" ? "cv-ar.pdf" : "cv-en.pdf"));
    await expect(page.getByText(lang === "ar" ? "تمت قراءة السيرة الذاتية" : "CV read")).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: cont }).click();

    // 2 · location: the backend may already have taken it from the CV; otherwise use its offline GCC list
    const combo = page.getByRole("combobox");
    if (await combo.isVisible({ timeout: 2000 }).catch(() => false)) {
      await combo.fill(lang === "ar" ? "جدة" : "Jeddah");
      await page.getByRole("option").first().click();
      await expect(page.getByTestId("location-label")).toBeVisible();
      await page.getByRole("button", { name: cont }).click();
    }

    // 3–4 · connections: whatever the server supports, they are skippable
    for (let i = 0; i < 2; i++) {
      const s = page.getByRole("button", { name: skip });
      if (await s.isVisible().catch(() => false)) await s.click();
    }

    // 5 · start (pipeline runs inline against recorded HTTP fixtures)
    await page.getByTestId("start-search").click();
    await expect(page).toHaveURL(/\/home/, { timeout: 60_000 });
    await expect(page.getByTestId("counters")).toBeVisible();
    await settle(page);
    await expectNoHorizontalOverflow(page);
    await expectAccessible(page, `real home ${lang}`);
    await page.screenshot({ path: `screenshots/real-backend/home-${lang}.png`, fullPage: true });

    for (const p of ["/jobs", "/approvals", "/contacts", "/activity", "/settings", "/privacy"]) {
      await page.goto(p);
      await settle(page);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("alert").filter({ hasText: lang === "ar" ? "حدث خطأ ما" : "Something went wrong" })).toHaveCount(0);
    }
    await page.goto("/jobs");
    await settle(page);
    await page.screenshot({ path: `screenshots/real-backend/jobs-${lang}.png`, fullPage: true });
  });
}
