import { expect, test } from "@playwright/test";
import { mockLog, seed } from "./helpers";

const JOB_PREPARED = "000000000000000000000000000000a0"; // Senior Backend Engineer (91)
const JOB_NEEDS_INFO = "000000000000000000000000000000a2"; // Data Analyst (needs info)
const JOB_DISCOVERED = "000000000000000000000000000000a8";
const JOB_EXTERNAL = "000000000000000000000000000000aa";

test.describe("home · Arabic", () => {
  test("counters, pipeline, matches, activity and contacts render from the API", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "ar" });
    await page.goto("/home");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("أهلًا بك");
    const counters = page.getByTestId("counters");
    await expect(counters).toContainText("الوظائف المكتشفة");
    await expect(counters).toContainText("120");
    await expect(counters).toContainText("جهات توظيف موثّقة");
    await expect(page.getByTestId("pipeline").locator("li")).toHaveCount(5);
    await expect(page.getByTestId("pipeline")).toContainText("مقابلة");
    await expect(page.getByTestId("top-matches").locator("li")).toHaveCount(5);
    await expect(page.getByTestId("activity-feed")).toContainText("وظيفة مناسبة");
    await expect(page.getByTestId("contact-item").first()).toContainText("موثّق");
  });

  test("approve the whole batch in one tap", async ({ page, context, baseURL }) => {
    const token = await seed(context, baseURL!, { scenario: "full", lang: "ar" });
    await page.goto("/home");
    await expect(page.getByTestId("approval-item")).toHaveCount(3);
    await page.getByTestId("approve-all").click();
    await expect(page.getByRole("status").filter({ hasText: "أُرسلت 3" })).toBeVisible();
    await expect(page.getByTestId("approval-item")).toHaveCount(0);
    const log = await mockLog(token);
    const call = log.find((l) => l.path === "/api/approvals/approve");
    expect(call?.headers.idem).toBeTruthy();
  });

  test("missing facts are asked, never guessed, and disappear once answered", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "ar" });
    await page.goto("/home");
    const form = page.getByTestId("missing-facts");
    await expect(form).toContainText("ما وضعك النظامي للعمل في السعودية؟");
    await form.getByText("مواطن سعودي").click();
    await form.getByRole("button", { name: "حفظ الإجابات" }).click();
    await expect(page.getByTestId("missing-facts")).toHaveCount(0);
  });

  test("pause, resume and run now show live pipeline steps", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "ar" });
    await page.goto("/home");
    await page.getByRole("button", { name: "إيقاف مؤقت" }).click();
    await expect(page.getByTestId("search-status")).toHaveText("البحث متوقف مؤقتًا");
    await page.getByRole("button", { name: "استئناف" }).click();
    await expect(page.getByTestId("search-status")).toHaveText("البحث نشط");
    await page.getByRole("button", { name: "تشغيل الآن" }).click();
    await expect(page.getByTestId("search-status")).toHaveText("جارٍ البحث الآن");
    await expect(page.getByTestId("pipeline-steps")).toContainText("تحليل منطقتك");
  });

  test("error state with working retry", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "ar", fail: { "/api/dashboard/stats": 1 } });
    await page.goto("/home");
    const alert = page.getByRole("alert").filter({ hasText: "حدث خطأ ما" }).first();
    await expect(alert).toBeVisible();
    await alert.getByRole("button", { name: "إعادة المحاولة" }).click();
    await expect(page.getByTestId("counters")).toContainText("120");
  });

  test("empty account shows calm empty states", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "empty", lang: "ar" });
    await page.goto("/home");
    await expect(page.getByText("لا توجد وظائف مناسبة بعد")).toBeVisible();
    await expect(page.getByText("لا يوجد نشاط بعد")).toBeVisible();
    await expect(page.getByText("لا توجد جهات توظيف بعد")).toBeVisible();
    await page.goto("/approvals");
    await expect(page.getByText("لا شيء بانتظار الموافقة")).toBeVisible();
  });

  test("signed-out visitors are sent to onboarding", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { lang: "ar" });
    await page.goto("/home");
    await expect(page).toHaveURL(/\/onboarding/);
  });
});

test.describe("jobs", () => {
  test("filters, score breakdown and the official link", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto("/jobs");
    await expect(page.getByTestId("jobs-list").locator("li")).toHaveCount(12);
    await page.getByLabel("Minimum score").selectOption("80");
    await expect(page.getByTestId("jobs-list").locator("li")).toHaveCount(3);
    await expect(page).toHaveURL(/min=80/);
    await page.getByLabel("Search jobs").fill("zzz-no-match");
    await expect(page.getByText("No jobs match these filters")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.getByTestId("jobs-list").locator("li")).toHaveCount(12);

    await page.getByRole("link", { name: "Senior Backend Engineer" }).click();
    await expect(page).toHaveURL(new RegExp(JOB_PREPARED));
    await expect(page.getByRole("heading", { name: "Score breakdown" })).toBeVisible();
    for (const k of ["Skills", "Experience", "Job title", "Location", "Salary", "Education", "Eligibility"]) {
      await expect(page.getByRole("term").filter({ hasText: new RegExp(`^${k}$`) })).toBeVisible();
    }
    const official = page.getByRole("link", { name: "Official posting" });
    await expect(official).toHaveAttribute("href", /^https:\/\/salla\.com\/careers\/jobs\/1000$/);
    await expect(official).toHaveAttribute("target", "_blank");
    await expect(official).toHaveAttribute("rel", /noopener/);
    await expect(page.getByText("Fact check: 14 claims checked against your CV")).toBeVisible();
  });

  test("answer a needs-info application, then mark it submitted", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto(`/jobs/${JOB_NEEDS_INFO}`);
    await expect(page.getByText("Your answer is needed")).toBeVisible();
    await page.getByLabel("What is your notice period?").fill("30 days");
    await page.getByRole("button", { name: "Save answers" }).click();
    await expect(page.getByText("Your answer is needed")).toHaveCount(0);
    await page.getByRole("button", { name: "I applied on the portal" }).click();
    await expect(page.getByText(/^Submitted /)).toBeVisible();
  });

  test("prepare on demand; link-only portals are never automated", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto(`/jobs/${JOB_DISCOVERED}`);
    await page.getByRole("button", { name: "Prepare application" }).click();
    await expect(page.getByText("Cover letter")).toBeVisible();
    await page.goto(`/jobs/${JOB_EXTERNAL}`);
    await expect(page.getByText("This portal doesn't allow automated applications")).toBeVisible();
    await expect(page.getByRole("button", { name: "Prepare application" })).toHaveCount(0);
  });

  test("unknown job shows not-found", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto(`/jobs/ffffffffffffffffffffffffffffffff`);
    await expect(page.getByText("This job is no longer available.")).toBeVisible();
  });
});

test.describe("approvals, contacts, activity", () => {
  test("edit an email before approving; reject another", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto("/approvals");
    const first = page.getByTestId("approval-item").first();
    await first.getByRole("button", { name: "Edit" }).click();
    await first.getByLabel("Subject").fill("Application — Senior Backend Engineer (Sara)");
    await first.getByRole("button", { name: "Save" }).click();
    await expect(first).toContainText("Application — Senior Backend Engineer (Sara)");
    await page.getByTestId("approval-item").nth(1).getByRole("button", { name: "Don't send" }).click();
    await expect(page.getByTestId("approval-item")).toHaveCount(2);
    await page.getByTestId("approval-item").first().getByRole("button", { name: "Approve & send" }).click();
    await expect(page.getByTestId("approval-item")).toHaveCount(1);
  });

  test("contacts show source evidence; do-not-contact works", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto("/contacts");
    await expect(page.getByTestId("contact-item")).toHaveCount(4);
    const c = page.getByTestId("contact-item").first();
    await c.getByText("Evidence (1)").click();
    await expect(c.getByRole("link", { name: "salla.com" })).toHaveAttribute("href", "https://salla.com/careers");
    await expect(c).toContainText("Official website");
    await page.getByRole("switch", { name: "Verified only" }).click();
    await expect(page.getByTestId("contact-item")).toHaveCount(3);
    await page.getByTestId("contact-item").first().getByRole("button", { name: "Do not contact" }).click();
    await expect(page.getByTestId("contact-item").first()).toContainText("Won't be contacted");
  });

  test("activity feed pages older items", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto("/activity");
    await expect(page.getByTestId("activity-feed").locator("li")).toHaveCount(11);
    await expect(page.getByTestId("activity-feed")).toContainText("Search area set to");
  });
});

test.describe("settings & privacy", () => {
  test("language toggle switches direction and persists", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "ar" });
    await page.goto("/settings");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.getByRole("radio", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("dark mode applies and persists", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto("/settings");
    await page.getByRole("radio", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("permissions save; caps clamp; reply monitoring asks for the read scope", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto("/settings");
    await page.getByRole("switch", { name: "Research public recruiter contacts" }).click();
    await expect(page.getByRole("switch", { name: "Research public recruiter contacts" })).toHaveAttribute("aria-checked", "false");
    await page.getByLabel("Never send").check();
    await page.getByLabel("Daily email limit").fill("5");
    await page.getByRole("button", { name: "Save" }).first().click();
    await page.reload();
    await expect(page.getByLabel("Daily email limit")).toHaveValue("5");
    await expect(page.getByLabel("Never send")).toBeChecked();
    await page.getByRole("switch", { name: "Watch Gmail for replies" }).click();
    await expect(page.getByText("Gmail reading permission is needed for this.")).toBeVisible();
    await expect(page.getByRole("switch", { name: "Watch Gmail for replies" })).toHaveAttribute("aria-checked", "false");
  });

  test("extension pairing code and Maps import", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto("/settings");
    await page.getByRole("button", { name: "Get pairing code" }).click();
    await expect(page.getByTestId("pair-code")).toHaveText("7K3M9Q");
    await page.getByRole("button", { name: "Import employers from Maps" }).click();
    await expect(page.getByText("Found 40 employers · 12 new · 9 with a website")).toBeVisible();
  });

  test("privacy: withdraw consent, export link, delete requires typing DELETE", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto("/privacy");
    const consents = page.getByTestId("consents");
    await expect(consents).toContainText("Use my location");
    await consents.locator("li", { hasText: "Use my location" }).getByRole("button", { name: "Withdraw" }).click();
    await expect(consents.locator("li", { hasText: "Use my location" })).toContainText("Withdrawn");
    await expect(page.getByRole("link", { name: "Download export" })).toHaveAttribute("href", "/api/privacy/export");
    const del = page.getByRole("button", { name: "Delete everything" });
    await expect(del).toBeDisabled();
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await del.click();
    await expect(page).toHaveURL(/\/onboarding/);
  });
});

test.describe("operator admin", () => {
  test("quotas, toggles and usage", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", admin: true, lang: "en" });
    await page.goto("/admin");
    await expect(page.getByTestId("admin-usage")).toContainText("132");
    await page.getByLabel("Emails", { exact: true }).fill("10");
    await page.getByRole("switch", { name: "google search" }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Emails", { exact: true })).toHaveValue("10");
    await expect(page.getByRole("switch", { name: "google search" })).toHaveAttribute("aria-checked", "false");
    await expect(page.getByText("SearXNG returned HTTP 429")).toBeVisible();
  });

  test("non-operators are refused", async ({ page, context, baseURL }) => {
    await seed(context, baseURL!, { scenario: "full", lang: "en" });
    await page.goto("/admin");
    await expect(page.getByText("Only the operator can open this page.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Operator" })).toHaveCount(0);
  });
});
