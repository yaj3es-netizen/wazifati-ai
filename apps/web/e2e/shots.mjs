// Ad-hoc screenshot helper for visual review: node e2e/shots.mjs <out-dir> [paths...]
import { chromium, devices } from "@playwright/test";
const out = process.argv[2] ?? "/tmp/shots";
const paths = process.argv.slice(3).length ? process.argv.slice(3) : ["/home"];
const BASE = "http://127.0.0.1:3100";
const browser = await chromium.launch();
for (const lang of ["ar", "en"]) for (const [vp, dev] of [["desktop", { viewport: { width: 1366, height: 900 } }], ["mobile", devices["Pixel 7"]]]) {
  const scenario = process.env.SCENARIO ?? "full";
  const r = await fetch("http://127.0.0.1:4010/__mock/seed", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario, admin: true }) });
  const { token } = await r.json();
  const ctx = await browser.newContext({ ...dev, colorScheme: process.env.DARK ? "dark" : "light" });
  await ctx.addCookies([{ name: "wz_lang", value: lang, url: BASE }, ...(scenario === "fresh" ? [] : [{ name: "wz_session", value: token, url: BASE }])]);
  const page = await ctx.newPage();
  for (const p of paths) {
    await page.goto(BASE + p);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(600);
    const name = `${out}/${p.replace(/\//g, "_").replace(/^_/, "") || "root"}-${lang}-${vp}.png`;
    await page.screenshot({ path: name, fullPage: true });
    console.log(name);
  }
  await ctx.close();
}
await browser.close();
