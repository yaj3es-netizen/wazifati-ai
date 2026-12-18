import { test } from "@playwright/test";
import { expectNoHorizontalOverflow, seed, settle } from "./helpers";

// Screenshots for visual review (inspected by hand) + an automatic horizontal-overflow guard.
const PAGES: [string, string, "full" | "fresh"][] = [
  ["onboarding", "/onboarding", "fresh"],
  ["home", "/home", "full"],
  ["jobs", "/jobs", "full"],
  ["job-detail", "/jobs/000000000000000000000000000000a2", "full"],
  ["approvals", "/approvals", "full"],
  ["contacts", "/contacts", "full"],
  ["settings", "/settings", "full"],
  ["privacy", "/privacy", "full"],
  ["admin", "/admin", "full"],
];

for (const lang of ["ar", "en"] as const) {
  for (const [name, path, scenario] of PAGES) {
    test(`${name} · ${lang}`, async ({ page, context, baseURL }, info) => {
      await seed(context, baseURL!, { scenario, admin: true, lang });
      await page.goto(path);
      await settle(page);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: `screenshots/${info.project.name}/${name}-${lang}.png`, fullPage: info.project.name === "desktop" });
    });
  }
}

test("home · ar · dark", async ({ page, context, baseURL }, info) => {
  await seed(context, baseURL!, { scenario: "full", lang: "ar", theme: "dark" });
  await page.goto("/home");
  await settle(page);
  await page.screenshot({ path: `screenshots/${info.project.name}/home-ar-dark.png`, fullPage: info.project.name === "desktop" });
});
