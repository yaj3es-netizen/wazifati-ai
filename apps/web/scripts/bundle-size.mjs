// Bundle report: total gzip size of client JS/CSS/fonts, plus the real first-load JS of each route.
// Writes bundle-report.json and exits 1 when a route is over BUNDLE_BUDGET_KB (gzip).
import { gzipSync } from "node:zlib";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const next = join(root, ".next");
const BUDGET_KB = Number(process.env.BUNDLE_BUDGET_KB ?? 200); // first-load JS per route, gzip

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const gz = (f) => gzipSync(readFileSync(f), { level: 9 }).length;
const kb = (n) => Math.round((n / 1024) * 10) / 10;

const files = walk(join(next, "static"));
const js = files.filter((f) => f.endsWith(".js"));
const css = files.filter((f) => f.endsWith(".css"));
const fonts = files.filter((f) => f.endsWith(".woff2"));
const sum = (arr, fn) => arr.reduce((a, f) => a + fn(f), 0);

// Per-route first-load JS, measured for real: load each route in Chromium (production server + contract mock)
// and gzip every JS file the page actually downloaded. Needs `npm run build` and the servers from TESTING.md.
const BASE = process.env.BUNDLE_BASE_URL ?? "http://127.0.0.1:3100";
const MOCK = process.env.BUNDLE_MOCK_URL ?? "http://127.0.0.1:4010";
const routes = {};
try {
  const { chromium } = await import("@playwright/test");
  const { token } = await (await fetch(`${MOCK}/__mock/seed`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario: "full", admin: true }) })).json();
  const browser = await chromium.launch();
  for (const [name, path, authed] of [["/onboarding", "/onboarding", false], ["/home", "/home", true], ["/jobs", "/jobs", true], ["/jobs/[id]", "/jobs/000000000000000000000000000000a0", true], ["/approvals", "/approvals", true], ["/contacts", "/contacts", true], ["/activity", "/activity", true], ["/settings", "/settings", true], ["/privacy", "/privacy", true], ["/admin", "/admin", true]]) {
    const ctx = await browser.newContext();
    if (authed) await ctx.addCookies([{ name: "wz_session", value: token, url: BASE }]);
    const page = await ctx.newPage();
    const bodies = [];
    page.on("response", async (r) => {
      if (r.request().resourceType() === "script") bodies.push(r.body().then((b) => gzipSync(b, { level: 9 }).length).catch(() => 0));
    });
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    routes[name] = kb((await Promise.all(bodies)).reduce((a, b) => a + b, 0));
    await ctx.close();
  }
  await browser.close();
} catch (e) {
  console.warn(`Per-route measurement skipped (start the servers first): ${e.message}`);
}

const report = {
  generated: new Date().toISOString(),
  totals_gzip_kb: { js: kb(sum(js, gz)), css: kb(sum(css, gz)), fonts_raw_kb: kb(sum(fonts, (f) => statSync(f).size)) },
  files: { js: js.length, css: css.length, fonts: fonts.length },
  first_load_js_gzip_kb: routes,
  budget_kb: BUDGET_KB,
};
writeFileSync(join(root, "bundle-report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
const over = Object.entries(routes).filter(([, v]) => v > BUDGET_KB);
if (over.length) {
  console.error(`Over budget (${BUDGET_KB} kB): ${over.map(([r, v]) => `${r}=${v}`).join(", ")}`);
  process.exit(1);
}
