import AxeBuilder from "@axe-core/playwright";
import { expect, type BrowserContext, type Page } from "@playwright/test";

export const MOCK = `http://127.0.0.1:${process.env.MOCK_PORT ?? 4010}`;

export type Seed = { scenario?: "fresh" | "full" | "empty" | "quota"; admin?: boolean; fail?: Record<string, number>; features?: Record<string, boolean> };

/** Create an isolated mock session and attach its cookie (+ language/theme cookies) to the browser context. */
export async function seed(context: BrowserContext, baseURL: string, opts: Seed & { lang?: "ar" | "en"; theme?: "light" | "dark" } = {}) {
  const r = await fetch(`${MOCK}/__mock/seed`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(opts) });
  const { token } = (await r.json()) as { token: string };
  const url = new URL(baseURL);
  const cookies: { name: string; value: string; domain: string; path: string }[] = [{ name: "wz_lang", value: opts.lang ?? "ar", domain: url.hostname, path: "/" }];
  if (opts.scenario && opts.scenario !== "fresh") cookies.push({ name: "wz_session", value: token, domain: url.hostname, path: "/" });
  else cookies.push({ name: "wz_mock", value: token, domain: url.hostname, path: "/" }); // guest created later inherits seed options
  if (opts.theme) cookies.push({ name: "wz_theme", value: opts.theme, domain: url.hostname, path: "/" });
  await context.addCookies(cookies);
  return token;
}

export async function mockLog(token: string) {
  const r = await fetch(`${MOCK}/__mock/log?token=${token}`);
  return ((await r.json()) as { items: { method: string; path: string; headers: { xrw: string | null; idem: string | null } }[] }).items;
}

/** axe-core WCAG 2.1 A/AA scan; fails on any violation. */
export async function expectAccessible(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(summary, `axe violations on ${label}`).toEqual([]);
}

/** Fail on horizontal overflow (a common RTL bug). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "page scrolls horizontally").toBeLessThanOrEqual(1);
}

export async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"], .animate-shimmer'), null, { timeout: 8000 }).catch(() => {});
}
