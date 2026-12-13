import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const apps = JSON.parse(
  readFileSync(join(root, "public/data/apps.json"), "utf8")
).apps;

const WIDTHS = [320, 375, 430, 1280];
const PAGES = ["/", ...apps.map((a) => `/apps/${a.slug}/`)];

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

test("house-tracker spec is fully written", async ({ page }) => {
  await page.goto("/apps/house-tracker/");
  await expect(page.locator("h1")).toHaveText("House Tracker");
  await expect(page.getByText("House Details", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Rankings", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Commute", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Survey", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Open app" })).toHaveAttribute(
    "href",
    "https://projectserver.tail6f8e33.ts.net"
  );
});
