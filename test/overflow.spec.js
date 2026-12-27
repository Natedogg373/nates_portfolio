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

test("home is apps-only with no photo, bio, or resume", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "App Library" })).toBeVisible();
  await expect(page.locator("#app-grid .app-tile").first()).toBeVisible();
  await expect(page.locator(".avatar")).toHaveCount(0);
  await expect(page.locator("#about")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /resume/i })).toHaveCount(0);
  await expect(page.locator('img[src*="IMG_4760"]')).toHaveCount(0);
  await expect(page.locator('a[href*="resume"]')).toHaveCount(0);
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

test("spanish-study-guides / Spanish Study Guides spec is fully written", async ({ page }) => {
  await page.goto("/apps/spanish-study-guides/");
  await expect(page.locator("h1")).toHaveText("Spanish Study Guides");
  await expect(page.getByText("Six grammar guides", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("215-question practice app", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Open app" })).toHaveAttribute(
    "href",
    "/spanish-study-guides/"
  );
  await expect(page.getByText("Shared access", { exact: true }).first()).toBeVisible();
});

for (const width of WIDTHS) {
  for (const path of [
    "/spanish-study-guides/",
    "/spanish-study-guides/spanish-homework.html",
  ]) {
    test(`${path} has no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path, { waitUntil: "networkidle" });
      if (path.endsWith("spanish-homework.html")) {
        await expect(page.getByRole("heading", { name: /Spanish Flight Practice/i })).toBeVisible();
        await expect(page.getByRole("link", { name: /Study Guides/i })).toHaveAttribute(
          "href",
          "./"
        );
      } else {
        await expect(page.locator(".brand")).toContainText("Spanish Study Guides");
        await expect(page.getByRole("link", { name: /Open Homework/i })).toHaveAttribute(
          "href",
          "spanish-homework.html"
        );
        await expect(
          page.getByRole("tab", { name: "Por vs. Para", exact: true })
        ).toBeVisible();
      }
      const extra = await overflowAmount(page);
      expect(extra, `scrollWidth exceeds viewport by ${extra}px`).toBeLessThanOrEqual(1);
    });
  }
}

test("home Spanish Study Guides tile opens the static guides", async ({ page }) => {
  await page.goto("/");
  const tile = page.locator('.app-tile[data-slug="spanish-study-guides"]');
  await expect(tile).toBeVisible();
  await expect(tile.locator(".tile-status")).toHaveText("Shared");
  await tile.click();
  await expect(page).toHaveURL(/\/spanish-study-guides\/?$/);
  await expect(page.locator(".brand")).toContainText("Spanish Study Guides");
});
