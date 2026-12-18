import { expect, test } from "@playwright/test";
import { MOCK, mockLog, seed } from "./helpers";

// A small text-based "PDF" body is enough for the contract mock (it checks extension + size only).
const cvFile = (name = "Sara-CV.pdf") => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n" + "Sara Al-Harbi Backend Engineer Python SQL FastAPI ".repeat(20)) });

async function sessionToken(page: import("@playwright/test").Page) {
  return (await page.context().cookies()).find((c) => c.name === "wz_session")?.value ?? "";
}

test.describe("onboarding · Arabic (default)", () => {
  test("five steps end to end: CV → location → Gmail → WhatsApp QR → start", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { lang: "ar" });
    await page.goto("/");
    await expect(page).toHaveURL(/\/onboarding/);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("لنُجهّز بحثك عن وظيفة");
    // exactly five steps
    await expect(page.getByRole("list", { name: "خطوات الإعداد" }).locator(":scope > li")).toHaveCount(5);

    // 1 · CV (guest session is created on first action)
    await page.getByTestId("cv-input").setInputFiles(cvFile());
    await expect(page.getByText("تمت قراءة السيرة الذاتية")).toBeVisible();
    await expect(page.getByText("تم استخراج 31 معلومة")).toBeVisible();
    await page.getByRole("button", { name: "متابعة" }).click();

    // 2 · Location with autocomplete
    const combo = page.getByRole("combobox", { name: "المدينة أو الحي أو الموقع" });
    await combo.fill("جدة");
    await expect(page.getByRole("option", { name: /الروضة، جدة/ })).toBeVisible();
    await page.getByRole("option", { name: /^جدة/ }).click();
    await expect(page.getByTestId("location-label")).toContainText("جدة");
    await page.getByRole("button", { name: "متابعة" }).click();

    // 3 · Gmail one-click (mock OAuth round-trip)
    await page.getByRole("link", { name: "ربط Gmail" }).click();
    await expect(page).toHaveURL(/\/onboarding/);
    // Gmail step done → step 4 open
    await expect(page.getByRole("button", { name: "اعرض رمز QR" })).toBeVisible();

    // 4 · WhatsApp QR → wa.me opt-in
    await page.getByRole("button", { name: "اعرض رمز QR" }).click();
    await expect(page.getByTestId("wa-qr").locator("svg")).toBeVisible();
    await expect(page.getByTestId("wa-code")).toHaveText("WZ-7K3M9Q");
    await expect(page.getByRole("link", { name: "افتح واتساب" })).toHaveAttribute("href", /^https:\/\/wa\.me\/966500000000\?text=/);
    const token = await sessionToken(page);
    await fetch(`${MOCK}/__mock/whatsapp-connect`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });

    // 5 · Start
    const start = page.getByTestId("start-search");
    await expect(start).toBeEnabled({ timeout: 15_000 });
    await expect(start).toContainText("ابدأ البحث عن وظيفة");
    await start.click();
    await expect(page).toHaveURL(/\/home/);
    await expect(page.getByTestId("search-status")).toBeVisible();

    // Contract checks: CSRF header on every mutation, idempotency key on search/start.
    const log = await mockLog(token);
    const mutations = log.filter((l) => l.method !== "GET");
    expect(mutations.length).toBeGreaterThan(3);
    for (const m of mutations) expect(m.headers.xrw, `${m.method} ${m.path}`).toBe("wazifati");
    expect(log.find((l) => l.path === "/api/search/start")?.headers.idem).toBeTruthy();
  });

  test("rejects unsupported files and keeps the user on step 1", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { lang: "ar" });
    await page.goto("/onboarding");
    await page.getByTestId("cv-input").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("x") });
    await expect(page.getByRole("alert").filter({ hasText: "PDF" })).toBeVisible();
    await expect(page.getByTestId("cv-dropzone")).toContainText("أفلت سيرتك الذاتية هنا");
  });

  test("location: keyboard selection and free text", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { lang: "ar" });
    await page.goto("/onboarding");
    await page.getByTestId("cv-input").setInputFiles(cvFile());
    await page.getByRole("button", { name: "متابعة" }).click();
    const combo = page.getByRole("combobox");
    await combo.fill("riy");
    await expect(page.getByRole("listbox")).toBeVisible();
    await combo.press("ArrowDown");
    await combo.press("Enter");
    await expect(page.getByTestId("location-label")).toContainText("Riyadh");
  });

  test("location: use my current location", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { lang: "ar" });
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 21.5636, longitude: 39.1561 });
    await page.goto("/onboarding");
    await page.getByTestId("cv-input").setInputFiles(cvFile());
    await page.getByRole("button", { name: "متابعة" }).click();
    await page.getByRole("button", { name: "أو استخدم موقعي الحالي" }).click();
    await expect(page.getByTestId("location-label")).toContainText("الروضة");
  });
});

test.describe("onboarding · English", () => {
  test("connections are skippable; CV + location are enough to start", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { lang: "en" });
    await page.goto("/onboarding");
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await page.getByTestId("cv-input").setInputFiles(cvFile("cv.docx"));
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("combobox").fill("Jedd");
    await page.getByRole("option", { name: /^Jeddah/ }).first().click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Skip for now" }).click(); // Gmail
    await page.getByRole("button", { name: "Skip for now" }).click(); // WhatsApp
    await expect(page.getByText("Skipped").first()).toBeVisible();
    await page.getByTestId("start-search").click();
    await expect(page).toHaveURL(/\/home/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Welcome back");
  });

  test("start is disabled until CV and location exist", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { lang: "en" });
    await page.goto("/onboarding");
    await page.getByTestId("cv-input").setInputFiles(cvFile());
    await expect(page.getByRole("button", { name: /You're ready/ })).toBeDisabled();
    await expect(page.getByTestId("start-search")).toHaveCount(0);
  });

  test("operator without WhatsApp/Gmail keys: steps explain and stay skippable", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { lang: "en", features: { whatsapp: false, gmail_send: false } });
    await page.goto("/onboarding");
    await page.getByTestId("cv-input").setInputFiles(cvFile());
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("combobox").fill("Dammam");
    await page.getByRole("option", { name: /Dammam/ }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText("Gmail isn't configured on this server yet. You can connect it later.")).toBeVisible();
    await page.getByRole("button", { name: "Skip for now" }).click();
    await expect(page.getByText("WhatsApp isn't configured on this server yet. You can connect it later.")).toBeVisible();
    await page.getByRole("button", { name: "Skip for now" }).click();
    await expect(page.getByTestId("start-search")).toBeEnabled();
  });
});
