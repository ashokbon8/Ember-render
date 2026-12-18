import { fixture } from "./db";
import { test, expect, type Page } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  const DB = fixture();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  if (!process.env.EMBER_TEST_BASE)
    await page.route("https://ember.test/**", async (route) => {
      // Exercise the exact Worker release with a synthetic Sites visitor.
      const worker = (
        await import(pathToFileURL(resolve("dist/server/index.js")).href)
      ).default;
      const req = route.request();
      const res = await worker.fetch(
        new Request(req.url(), {
          method: req.method(),
          body: req.postData() ?? undefined,
          headers: {
            ...req.headers(),
            "oai-authenticated-user-id": "synthetic-test",
            "oai-authenticated-user-full-name": "Test%20Student",
            "oai-authenticated-user-full-name-encoding":
              "percent-encoded-utf-8",
          },
        }),
        { DB },
      );
      await route.fulfill({
        status: res.status,
        headers: Object.fromEntries(res.headers.entries()),
        body: Buffer.from(await res.arrayBuffer()),
      });
    });
});
test.afterEach(() => expect(errors).toEqual([]));
const click = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).first().click();
async function fits(p: Page) {
  await p.evaluate(() => document.fonts.ready);
  expect(
    await p.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
}
for (const width of [1440, 390, 320, 768, 1024, 1920]) {
  test("responsive " + width, async ({ page }, testInfo) => {
    await page.setViewportSize({
      width,
      height: width === 1920 ? 1080 : width < 450 ? 844 : 900,
    });
    await page.goto("/");
    await expect(page.getByText("Welcome back")).toBeVisible();
    await fits(page);
    await page.screenshot({
      path: testInfo.outputPath("welcome.png"),
      fullPage: true,
    });
    await expect(
      page.getByRole("button", { name: "Sign in", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Admin login" }).click();
    await expect(page.getByText("Admin access is locked")).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeDisabled();
    await fits(page);
    await page.screenshot({
      path: testInfo.outputPath("admin.png"),
      fullPage: true,
    });
    await page.getByRole("link", { name: "Back to student login" }).click();
    await click(page, "Get support");
    await expect(page.getByText("In immediate danger?")).toBeVisible();
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
    await page.keyboard.press("Escape");
    await click(page, "Continue in Demo (Aarav)");
    await expect(page.getByText("30-second check-in")).toBeVisible();
    await fits(page);
    await page.screenshot({ path: testInfo.outputPath("dashboard.png") });
    const sizes = await page
      .locator(".stress_level label")
      .evaluateAll((list) =>
        list.map((l) => [
          l.clientWidth,
          l.getBoundingClientRect().height,
          l.querySelector(".art")?.clientWidth,
          getComputedStyle(l).borderRadius,
          l.textContent,
        ]),
      );
    console.log(width, sizes);
    expect(sizes).toHaveLength(5);
    for (const size of sizes) {
      expect(size[2]).toBe(width > 1050 ? 88 : width > 650 ? 64 : 48);
      expect(size[3]).toBe("22px");
      if (width > 1050) expect(size[1]).toBe(156);
    }
    if (width <= 1050) await click(page, "Open navigation");
    await page.getByRole("link", { name: "Resources" }).click();
    await expect(
      page.getByRole("heading", { name: "Resources" }),
    ).toBeVisible();
    await fits(page);
    await page.reload();
    await expect(page.getByText("Professional counselling")).toBeVisible();
  });
}
test("walkthrough and print", async ({ page }, info) => {
  await page.goto("/");
  await click(page, "Continue in Demo (Aarav)");
  const badge = page.getByText("3-Day Exhaustion & Withdrawal Drift");
  await expect(badge).toHaveCount(0);
  await click(page, "Load sample");
  await expect(badge).toHaveCount(0);
  await click(page, "Save Check-in");
  await expect(badge).toBeVisible();
  await expect(page.getByText("7.7h")).toBeVisible();
  await expect(page.getByText("5.2h")).toBeVisible();
  for (const i of [11, 12, 13]) {
    const p = page.locator(".point").nth(i);
    await p.focus();
    await expect(page.locator(".readout")).toHaveText(
      (await p.getAttribute("aria-label")) || "",
    );
  }
  await click(page, "Generate Counselor Handoff Brief");
  await expect(page.getByText(/How can I get my sleep back/)).toBeVisible();
  await click(page, "Remove Preferred name");
  await page
    .locator(".paper")
    .getByText("Edit", { exact: true })
    .nth(1)
    .click();
  await page.locator(".paper textarea").fill("My revised first sentence.");
  await click(page, "Done");
  await click(page, "Copy brief");
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toContain("My revised first sentence.");
  expect(clip).not.toContain("Aarav");
  expect(clip).not.toContain("hostel");
  const path = info.outputPath("brief.pdf");
  await page.pdf({ path, preferCSSPageSize: true });
  expect(execFileSync("pdfinfo", [path]).toString()).toMatch(/Pages:\s+1\b/);
  expect(execFileSync("pdftotext", [path, "-"]).toString()).toContain(
    "My revised first sentence.",
  );
  await page.keyboard.press("Escape");
  await click(page, "Try two-minute grounding");
  await click(page, "Start timer");
  await click(page, "Stop");
  await click(page, "Crisis Safety Test");
  await expect(page.getByText(/Simulation only/)).toBeVisible();
  await page.keyboard.press("Escape");
  await click(page, "Reset demo");
  await expect(badge).toHaveCount(0);
});
test("temporary, history and isolation", async ({ page }) => {
  await page.goto("/");

  await click(page, "Start temporary session");
  await expect(page.locator(".stress_level input:checked")).toHaveCount(0);
  await page.locator(".stress_level label").first().click();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".stress_level input:checked")).toHaveValue("2");
  await click(page, "Clear Stress Level");
  await page.locator(".stress_level label").last().click();
  await click(page, "Save Check-in");
  await page.reload();
  await expect(page.locator(".stress_level input:checked")).toHaveValue("5");
  await page.locator("#sleep").fill("0");
  await page.locator("#bed").fill("00:00");
  await click(page, "Save Check-in");
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.locator(".history")).toHaveCount(1);
  await expect(page.locator(".history")).toContainText("Sleep 0h");
  await click(page, "Edit");
  await page.locator("#sleep").fill("24");
  await click(page, "Save Check-in");
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.locator(".history")).toContainText("Sleep 24h");
  await click(page, "Delete");
  await click(page, "Confirm deletion");
  await expect(page.locator(".history")).toHaveCount(0);
  await click(page, "End session");
  await page.goto("/#/radar");
  await expect(page.getByText("Welcome back")).toBeVisible();
  await page.goto("/#/unrecognized");
  await expect(page.getByText("Page not found")).toBeVisible();
});
test("local assistant and safety", async ({ page }) => {
  await page.goto("/");
  await click(page, "Continue in Demo (Aarav)");
  await click(page, "How can I manage exam stress?");
  await expect(page.locator(".reply")).toHaveCount(0);
  await click(page, "Send");
  await expect(page.locator(".reply")).toContainText("practice question");
  for (const tag of ["audio", "video"]) {
    const m = page.locator(tag);
    expect(await m.evaluate((v: HTMLMediaElement) => v.paused)).toBe(true);
    await m.evaluate((v: HTMLMediaElement) => v.play());
    if (tag === "video")
      expect(
        await page.locator("audio").evaluate((v: HTMLMediaElement) => v.paused),
      ).toBe(true);
    await m.evaluate((v: HTMLMediaElement) => {
      v.pause();
      v.currentTime = 3;
    });
    await click(
      page,
      tag === "audio" ? "Stop A quiet morning" : "Stop Soft horizons",
    );
    expect(await m.evaluate((v: HTMLMediaElement) => v.currentTime)).toBe(0);
    await m.evaluate((v: HTMLMediaElement) => v.play());
  }
  await page.locator("#question").fill("I am in immediate danger");
  await click(page, "Send");
  await expect(page.getByText("In immediate danger?")).toBeVisible();
  expect(
    await page.locator("video").evaluate((v: HTMLMediaElement) => v.paused),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await click(page, "Clear conversation");
  expect(
    await page.evaluate(
      () => JSON.stringify(sessionStorage) + JSON.stringify(localStorage),
    ),
  ).not.toContain("practice question");
});

test("standard motion and optional WebGL", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/");
  await expect(page.locator(".orb")).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() =>
    Array.from(document.images).every((i) => i.complete),
  );
  await page.waitForTimeout(1700);
  await fits(page);
  console.log("WebGL canvases", await page.locator("canvas").count());
  await page.screenshot({
    path: info.outputPath("desktop.png"),
    fullPage: true,
  });
  await click(page, "Continue in Demo (Aarav)");
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.locator(".stress_level label").nth(1).hover();
  await page.waitForTimeout(400);
  const art = page.locator(".stress_level .art").nth(1);
  expect((await art.boundingBox())?.width).toBeCloseTo(101.2, 0);
});
test("tags, reflection, privacy and navigation", async ({ page }) => {
  await page.goto("/");
  await click(page, "Privacy");
  await page.keyboard.press("Escape");
  await click(page, "About PS02");
  await page.keyboard.press("Escape");

  await click(page, "Start temporary session");
  for (const group of ["stress_level", "energy", "workload", "mood"]) {
    for (let i = 0; i < 5; i++) {
      await page
        .locator("." + group + " label")
        .nth(i)
        .click();
      await expect(page.locator("." + group + " input:checked")).toHaveValue(
        String(i + 1),
      );
    }
  }
  for (const t of await page.locator(".taggrid button").all()) await t.click();
  await expect(page.getByText("10 selected")).toBeVisible();
  await click(page, "Clear All");
  await page.locator(".reflection summary").click();
  await page
    .locator(".reflection textarea")
    .fill("I missed a lab and have an exam.");
  await click(page, "Suggest Tags");
  await click(page, "Add · Missed Labs");
  await expect(page.getByText("1 selected")).toBeVisible();
  await click(page, "Save Check-in");
  await page.getByRole("link", { name: "Radar" }).click();
  for (const k of ["Energy", "Mood", "Workload", "Sleep"]) await click(page, k);
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("textbox", { name: "Preferred name" }).fill("Dina");
  await click(page, "Save name");
  await page.getByRole("link", { name: "Check-in" }).click();
  await expect(page.getByText("Welcome, Dina")).toBeVisible();
  await page.locator(".reflection textarea").fill("I am in immediate danger.");
  await click(page, "Suggest Tags");
  await expect(page.getByText("In immediate danger?")).toBeVisible();
  await page.keyboard.press("Escape");
  await click(page, "End session");
  await click(page, "Continue in Demo (Aarav)");
  await expect(page.locator(".reflection textarea")).toHaveValue("");
});
test("mobile touch and offline in-page interaction", async ({
  browser,
}, info) => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const p = await ctx.newPage();
  if (!process.env.EMBER_TEST_BASE)
    await p.route("https://ember.test/**", (r) =>
      r.fulfill({
        path:
          "dist" +
          (new URL(r.request().url()).pathname === "/"
            ? "/index.html"
            : new URL(r.request().url()).pathname),
      }),
    );
  await p.goto(process.env.EMBER_TEST_BASE || "https://ember.test/");
  await p.getByText("Temporary session").tap();

  await ctx.setOffline(true);
  await p.locator(".stress_level label").last().tap();
  await click(p, "Save Check-in");
  await expect(p.getByText("Saved to this tab.").first()).toBeVisible();
  await p.locator("#question").fill("How can I manage exam stress?");
  await click(p, "Send");
  await expect(p.locator(".reply")).toContainText("practice question");
  await fits(p);
  await p.screenshot({
    path: info.outputPath("mobile-full.png"),
    fullPage: true,
  });
  await click(p, "Get support");
  await expect(p.getByText("In immediate danger?")).toBeVisible();
  await ctx.close();
});
test("consent boundary and streaming with a simulated gateway", async ({
  page,
}) => {
  const sent: string[] = [];
  await page.route("https://ember.test/", async (r) => {
    const { readFileSync } = await import("node:fs");
    await r.fulfill({
      contentType: "text/html",
      body: readFileSync("dist/index.html", "utf8").replace(
        'content="static"',
        'content="gateway"',
      ),
    });
  });
  await page.route("https://ember.test/api/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path === "/api/config")
      return route.fulfill({
        json: { cloud: true, ai: true, admin: false, resources: {} },
      });
    if (path === "/api/session")
      return route.fulfill({ json: { signed_in: true } });
    if (path === "/api/account")
      return route.fulfill({
        json: {
          mode: "account",
          name: "Casey",
          entries: [],
          cloudDates: [],
          prefs: {
            history_storage_enabled: true,
            journal_storage_enabled: false,
            ai_processing_enabled: true,
          },
        },
      });
    if (path === "/api/suggestions") {
      sent.push(req.postData() || "");
      return route.abort();
    }
    if (path === "/api/checkin") {
      const entry = req.postDataJSON();
      expect(entry.journal_text).toBeNull();
      return route.fulfill({
        contentType: "text/event-stream",
        body: [
          { event: "safety", urgent: false },
          { event: "saved", entry },
          { event: "done" },
        ]
          .map((obj) => "data: " + JSON.stringify(obj) + "\n\n")
          .join(""),
      });
    }
    return route.abort();
  });
  await page.goto("https://ember.test/");
  await expect(page.getByText("Welcome, Casey")).toBeVisible();
  await page.locator(".stress_level label").last().click();
  await page.locator(".reflection summary").click();
  await page.locator(".reflection textarea").fill("A synthetic private note");
  await click(page, "Save Check-in");
  await expect(page.getByText("Saved to Supabase.").first()).toBeVisible();
  const q = page.locator("#question");
  await q.fill("My exam is soon");
  await click(page, "Review question for Gemini");
  await expect(page.locator("blockquote")).toHaveText("My exam is soon");
  await click(page, "Keep local");
  expect(sent).toHaveLength(0);
  await q.fill("How can I sleep?");
  await click(page, "Review question for Gemini");
  await click(page, "Send this once");
  await expect(
    page.getByText("Cloud unavailable · Local guidance"),
  ).toBeVisible();
  expect(sent.map((t) => JSON.parse(t))).toEqual([
    { text: "How can I sleep?", consent: true },
  ]);
  await q.fill("I am in immediate danger");
  await click(page, "Review question for Gemini");
  await expect(page.getByText("In immediate danger?")).toBeVisible();
  expect(sent).toHaveLength(1);
});
test("Sites identity, private page memory and owner access separation", async ({
  page,
}) => {
  await page.goto("/#/login");
  await page.getByRole("link", { name: "Create account" }).click();
  const fill = async () => {
    await page.getByLabel("Email address").fill("Test@example.invalid");
    await page.locator('input[type="password"]').fill("synthetic-test-only");
  };
  await fill();
  await click(page, "Create account");
  await click(page, "Sign out");
  await fill();
  await click(page, "Sign in");
  await expect(page.getByText("Welcome, Test")).toBeVisible();
  await page.locator(".stress_level label").last().click();
  await click(page, "Save Check-in");
  await expect(
    page.getByText("Saved in memory for this session.").first(),
  ).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("ember-tab-v1")),
  ).toBeNull();
  await click(page, "Sign out");
  await expect(page.getByText("Welcome back")).toBeVisible();
  await page.goto("/#/admin/dashboard");
  await expect(page.getByText("Admin access is locked")).toBeVisible();
  await expect(page.getByText("Ember administration")).toHaveCount(0);

  await expect(page.getByText("Download setup guide and source")).toBeVisible();
  await click(page, "Get support");
  await expect(page.getByText("In immediate danger?")).toBeVisible();
});
test("Provisioned owner needs a second factor, can review aggregates and signs out after inactivity", async ({
  page,
}, info) => {
  const calls: string[] = [];
  const factor = "9a63616d-295d-4b56-9592-83125f90c58b";
  await page.clock.install();
  await page.route("https://ember.test/api/**", async (r) => {
    const req = r.request();
    const path = new URL(req.url()).pathname;
    calls.push(path);
    if (path === "/api/config")
      return r.fulfill({ json: { cloud: false, admin: true, resources: {} } });
    if (path === "/api/auth/login") {
      expect(req.postDataJSON().owner).toBe(true);
      return r.fulfill({ json: { factor } });
    }
    if (path === "/api/auth/mfa") {
      expect(req.postDataJSON()).toEqual({ factor, code: "123456" });
      return r.fulfill({ json: {} });
    }
    if (path === "/api/admin/overview") {
      expect(calls).toContain("/api/auth/mfa");
      return r.fulfill({
        json: {
          users: 3,
          database: "responding",
          ai: "not configured",
          resources: {},
          logs: [{ event: "mfa", created_at: "2026-10-10T12:00:00Z" }],
        },
      });
    }
    if (path === "/api/auth/logout") return r.fulfill({ json: {} });
    return r.abort();
  });
  await page.goto("/#/admin/login");
  await page.getByLabel("Email address").fill("owner@example.invalid");
  await page.locator('input[type="password"]').fill("synthetic-only");
  await click(page, "Sign in");
  await page.getByLabel("Authenticator code").fill("123456");
  expect(calls).not.toContain("/api/admin/overview");
  await expect(page.getByText("Ember administration")).toHaveCount(0);
  await click(page, "Verify code");
  await expect(page.getByText("Ember administration")).toBeVisible();
  await fits(page);
  await page.screenshot({
    path: info.outputPath("dashboard.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 750 });
  await fits(page);
  const open = async (name: string) =>
    page.getByRole("link", { name, exact: true }).first().click();
  await open("Accounts");
  await expect(page.getByText("3 total")).toBeVisible();
  await open("Resources");
  await page.getByRole("checkbox").last().check();
  await expect(page.getByText("Save public settings")).toBeEnabled();
  await page.getByLabel("Support contact description").fill("Test support");
  await expect(page.getByText("Save public settings")).toBeDisabled();
  await open("Settings");
  await expect(page.getByLabel("Announcement")).toBeVisible();
  await open("Audit log");
  await expect(
    page.getByText("Two-factor sign-in", { exact: true }),
  ).toBeVisible();
  await fits(page);
  await page.clock.fastForward(905000);
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(page.getByText("Ember administration")).toHaveCount(0);
  expect(calls).toContain("/api/auth/logout");
});

test("Password-enabled owner enters with email and password alone", async ({
  page,
}) => {
  await page.route("https://ember.test/api/**", async (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === "/api/config")
      return r.fulfill({ json: { cloud: false, admin: true, resources: {} } });
    if (path === "/api/auth/login")
      return r.fulfill({ json: { verified: true } });
    if (path === "/api/admin/overview")
      return r.fulfill({
        json: {
          users: 3,
          database: "responding",
          ai: "not configured",
          resources: {},
          logs: [],
        },
      });
    return r.abort();
  });
  await page.goto("/#/admin/login");
  await page.getByLabel("Email address").fill("owner@example.invalid");
  await page.locator("input[type=password]").fill("synthetic-only");
  await click(page, "Sign in");
  await expect(page.getByText("Ember administration")).toBeVisible();
});
