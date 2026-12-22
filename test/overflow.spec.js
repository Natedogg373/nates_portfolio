import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const apps = JSON.parse(
  readFileSync(join(root, "public/data/apps.json"), "utf8")
).apps;

const WIDTHS = [320, 375, 430, 1280];
const PAGES = ["/", "/apps/house-tracker", ...apps.map((a) => `/apps/${a.slug}/`)];

async function overflowAmount(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const width = Math.max(doc.scrollWidth, body.scrollWidth);
    return width - window.innerWidth;
  });
}

for (const width of WIDTHS) {
  for (const path of PAGES) {
    test(`${path} has no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path, { waitUntil: "networkidle" });
      if (path === "/") {
        await expect(page.locator("#app-grid .app-tile").first()).toBeVisible();
      } else {
        await expect(page.locator(".spec-hero h1")).toBeVisible();
      }
      const extra = await overflowAmount(page);
      expect(extra, `scrollWidth exceeds viewport by ${extra}px`).toBeLessThanOrEqual(1);
    });
  }
}

test("home lists every registry app", async ({ page }) => {
  await page.goto("/");
  for (const app of apps) {
    await expect(page.getByRole("button", { name: new RegExp(app.name) })).toBeVisible();
    await expect(page.locator(`a[href="/apps/${app.slug}/"]`).first()).toBeVisible();
  }
});

test("renamed apps keep their slugs and show full names", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  await expect(page.locator('.app-tile[data-slug="flash-card"] .app-label')).toHaveText(
    "Spanish Flash Cards"
  );
  await expect(page.locator('.app-tile[data-slug="sous-chef"] .app-label')).toHaveText(
    "Cook Book"
  );
  await expect(
    page.locator('.app-tile[data-slug="financial-copilot"] .app-label')
  ).toHaveText("Personal Financial Copilot");
  await expect(page.locator(".icon-flashcard-front")).toHaveText("¿?");
  for (const gone of ["card-spend-optimizer", "debt-repayment", "solar-predictor"]) {
    await expect(page.locator(`.app-tile[data-slug="${gone}"]`)).toHaveCount(0);
  }
});

for (const width of WIDTHS) {
  test(`Personal Financial Copilot label fits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const label = page.locator('.app-tile[data-slug="financial-copilot"] .app-label');
    await expect(label).toBeVisible();
    await expect(label).toHaveText("Personal Financial Copilot");
    const box = await label.boundingBox();
    expect(box).toBeTruthy();
    expect(box.width).toBeLessThanOrEqual(width);
    const clipped = await label.evaluate((el) => {
      const styles = getComputedStyle(el);
      return {
        text: el.textContent,
        scrollW: el.scrollWidth,
        clientW: el.clientWidth,
        overflow: styles.overflow,
        webkitLineClamp: styles.webkitLineClamp,
      };
    });
    expect(clipped.scrollW).toBeLessThanOrEqual(clipped.clientW + 1);
    expect(clipped.webkitLineClamp === "none" || !clipped.webkitLineClamp).toBeTruthy();
  });
}

test("house-tracker spec is fully written", async ({ page }) => {
  await page.goto("/apps/house-tracker/");
  await expect(page.locator("h1")).toHaveText("House Tracker");
  await expect(page.getByText("House Details", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Rankings", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Commute", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Survey", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Open app" })).toBeVisible();
});

test("health-data / Fitness Tracker spec is fully written", async ({ page }) => {
  await page.goto("/apps/health-data/");
  await expect(page.locator("h1")).toHaveText("Fitness Tracker");
  await expect(page.getByText("Apple Health import", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Recovery", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Fitness API", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Coaching summaries", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Open app" })).toBeVisible();
  await expect(page.getByText("Password", { exact: true }).first()).toBeVisible();
});

test("trip-planner / Trip Planner spec is fully written", async ({ page }) => {
  await page.goto("/apps/trip-planner/");
  await expect(page.locator("h1")).toHaveText("Trip Planner");
  await expect(page.getByText("Trip cards & timeline", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("PTO by year", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Lodging & stays", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Chronological itinerary", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Open app" })).toBeVisible();
  await expect(page.getByText("Password", { exact: true }).first()).toBeVisible();
});
