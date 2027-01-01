import { test, expect } from "@playwright/test";
import { clickAppNode } from "./helpers/launcher.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const apps = JSON.parse(
  readFileSync(join(root, "public/data/apps.json"), "utf8")
).apps;

const WIDTHS = [320, 375, 390, 430, 1280];
const PAGES = [
  "/",
  "/apps/",
  ...apps.map((a) => `/apps/${a.slug}/`),
  "/spanish-study-guides/",
  "/spanish-study-guides/spanish-homework.html",
  "/spanish-study-guides/spanish-study-guides.html",
];

/**
 * Returns document overflow amount and elements that paint past the viewport.
 * Intentionally off-screen skip links are ignored.
 */
async function overflowReport(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const doc = document.documentElement;
    const body = document.body;
    const scrollWidth = Math.max(doc.scrollWidth, body.scrollWidth);
    const offenders = [];

    for (const el of document.querySelectorAll("*")) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;

      const className =
        typeof el.className === "string"
          ? el.className
          : el.getAttribute?.("class") || "";

      // Skip link parked far left (a11y pattern) must not fail overflow audits.
      if (className.split(/\s+/).includes("skip") && rect.right <= 0) continue;

      const spillsRight = rect.right > vw + 1;
      const spillsLeft = rect.left < -1;
      if (!spillsRight && !spillsLeft) continue;

      const tag = el.tagName.toLowerCase();
      const id = el.id ? `#${el.id}` : "";
      const cls = className
        ? `.${className.trim().split(/\s+/).slice(0, 3).join(".")}`
        : "";
      offenders.push(
        `${tag}${id}${cls} L${Math.round(rect.left)} R${Math.round(rect.right)} W${Math.round(rect.width)}`
      );
    }

    return {
      viewport: vw,
      scrollWidth,
      extra: scrollWidth - vw,
      offenders: offenders.slice(0, 20),
    };
  });
}

async function assertNoHorizontalOverflow(page, label) {
  const report = await overflowReport(page);
  const offenderList =
    report.offenders.length > 0
      ? `\nOffending elements:\n- ${report.offenders.join("\n- ")}`
      : "";
  expect(
    report.extra,
    `${label}: scrollWidth ${report.scrollWidth} exceeds viewport ${report.viewport} by ${report.extra}px${offenderList}`
  ).toBeLessThanOrEqual(1);
}

async function revealBloom(page) {
  await page.goto("/");
  const phase = await page.locator(".launcher").getAttribute("data-phase");
  if (phase === "galaxy") {
    await page.getByRole("button", { name: "Launch" }).click();
  }
  await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "bloom", {
    timeout: 8000,
  });
  await expect(page.locator(".launcher")).toHaveAttribute("data-orbit", "ready", {
    timeout: 5000,
  });
  await expect(page.locator(".launcher-hit-app").first()).toBeVisible({ timeout: 5000 });
}

for (const width of WIDTHS) {
  for (const path of PAGES) {
    test(`${path} has no horizontal overflow at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      if (path === "/") {
        await revealBloom(page);
      } else if (path.startsWith("/spanish-study-guides")) {
        const errors = [];
        page.on("pageerror", (err) => errors.push(String(err)));
        await page.goto(path, { waitUntil: "networkidle" });
        if (path.endsWith("spanish-homework.html")) {
          await expect(
            page.getByRole("heading", { name: /Spanish Flight Practice/i })
          ).toBeVisible();
        } else {
          await expect(page.locator(".brand")).toContainText("Spanish Study Guides");
          await expect(page.getByRole("tab")).toHaveCount(16);
        }
        expect(errors, `page errors: ${errors.join("; ")}`).toEqual([]);
      } else {
        await page.goto(path, { waitUntil: "networkidle" });
        if (path === "/apps/") {
          await expect(page.locator("#spec-root")).toBeVisible();
        } else {
          await expect(page.locator(".spec-hero h1")).toBeVisible();
        }
      }
      await assertNoHorizontalOverflow(page, `${path} @ ${width}px`);
    });
  }
}

test("password modal has no horizontal overflow at 320/375/390", async ({ page }) => {
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?app=house-tracker&next=/map");
    await expect(
      page.getByRole("dialog").filter({ has: page.getByLabel("Password") })
    ).toBeVisible();
    await assertNoHorizontalOverflow(page, `password modal @ ${width}px`);
  }
});

test("home lists every registry app", async ({ page }) => {
  await revealBloom(page);
  for (const app of apps) {
    await expect(
      page.locator(`.launcher-hit-app[data-slug="${app.slug}"]`)
    ).toBeVisible();
    await expect(
      page.locator(`.launcher-hit-app[data-slug="${app.slug}"] .launcher-hit-label`)
    ).toHaveText(app.shortLabel || app.name);
  }
});

test("home is apps-only with no photo, bio, or resume", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#apps")).toHaveAttribute("aria-label", "App Library");
  await expect(page.getByRole("heading", { name: "App Library" })).toHaveCount(1);
  await expect(page.locator("#nebula-canvas")).toBeVisible();
  await expect(page.locator(".avatar")).toHaveCount(0);
  await expect(page.locator("#about")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /resume/i })).toHaveCount(0);
  await expect(page.locator('img[src*="IMG_4760"]')).toHaveCount(0);
  await expect(page.locator('a[href*="resume"]')).toHaveCount(0);
});

test("renamed apps keep their slugs and show full names", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await revealBloom(page);
  await expect(
    page.locator('.launcher-hit-app[data-slug="flash-card"] .launcher-hit-label')
  ).toHaveText("Spanish Flash Cards");
  await expect(
    page.locator('.launcher-hit-app[data-slug="sous-chef"] .launcher-hit-label')
  ).toHaveText("Cook Book");
  await expect(
    page.locator('.launcher-hit-app[data-slug="financial-copilot"] .launcher-hit-label')
  ).toHaveText("Financial Copilot");
  for (const gone of ["card-spend-optimizer", "debt-repayment", "solar-predictor"]) {
    await expect(page.locator(`.launcher-hit-app[data-slug="${gone}"]`)).toHaveCount(0);
  }
});

for (const width of WIDTHS) {
  test(`Financial Copilot label fits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await revealBloom(page);
    const label = page.locator(
      '.launcher-hit-app[data-slug="financial-copilot"] .launcher-hit-label'
    );
    await expect(label).toBeVisible();
    await expect(label).toHaveText("Financial Copilot");
    const box = await label.boundingBox();
    expect(box).toBeTruthy();
    expect(box.width).toBeLessThanOrEqual(width);
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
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
  await expect(page.getByText("Sixteen grammar guides", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("515-question practice app", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Open app" })).toHaveAttribute(
    "href",
    "/spanish-study-guides/"
  );
  await expect(page.getByText("Shared access", { exact: true }).first()).toBeVisible();
});

test("tower-and-dungeon-conquest / Tower and Dungeon Conquest spec is fully written", async ({
  page,
}) => {
  await page.goto("/apps/tower-and-dungeon-conquest/");
  await expect(page.locator("h1")).toHaveText("Tower and Dungeon Conquest");
  await expect(page.getByText("Turn-based conquest", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Card-collection strategy", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("PyTorch RL opponent", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Open app" })).toHaveAttribute(
    "href",
    "https://projectserver.tail6f8e33.ts.net:8446"
  );
  await expect(page.getByText("Shared access", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Hosted", { exact: true }).first()).toBeVisible();
});

test("Spanish Study Guides and Homework switcher reach each other", async ({ page }) => {
  await page.goto("/spanish-study-guides/");
  await expect(page.getByRole("tab")).toHaveCount(16);
  const portfolio = page.getByRole("link", { name: /Portfolio/ });
  await expect(portfolio).toHaveAttribute("href", "https://nates-portfolio.pages.dev");
  await expect(portfolio).not.toHaveAttribute("target", "_blank");

  await page.getByRole("link", { name: "Homework", exact: true }).click();
  await expect(page).toHaveURL(/\/spanish-study-guides\/spanish-homework\.html$/);
  await expect(page.getByRole("heading", { name: /Spanish Flight Practice/i })).toBeVisible();
  expect(await page.evaluate(() => window.SpanishGrader?.QUESTIONS?.length ?? 0)).toBe(515);

  await page.getByRole("link", { name: "Study Guides", exact: true }).click();
  await expect(page).toHaveURL(/\/spanish-study-guides\/spanish-study-guides\.html$/);
  await expect(page.getByRole("tab")).toHaveCount(16);
});

test("home Spanish Study Guides Launch opens the static guides", async ({ page }) => {
  await revealBloom(page);
  const node = page.locator('.launcher-hit-app[data-slug="spanish-study-guides"]');
  await expect(node).toBeVisible();
  await clickAppNode(page, "spanish-study-guides");
  await expect(page.locator("#detail-title")).toHaveText("Spanish Study Guides");
  await expect(page.locator("#detail-card .detail-card-access")).toHaveText("PUBLIC");
  await page.locator('#detail-card [data-action="launch"]').click();
  await expect(page).toHaveURL(/\/spanish-study-guides\/?$/);
  await expect(page.locator(".brand")).toContainText("Spanish Study Guides");
});

test("home Tower and Dungeon Conquest uses short node label and full detail title", async ({
  page,
}) => {
  await revealBloom(page);
  const node = page.locator('.launcher-hit-app[data-slug="tower-and-dungeon-conquest"]');
  await expect(node).toBeVisible();
  await expect(node).toHaveAttribute("aria-label", "Tower and Dungeon Conquest");
  await expect(node.locator(".launcher-hit-label")).toHaveText("T&D Conquest");
  await expect(node).toHaveAttribute("data-status-glow", "green");
  await clickAppNode(page, "tower-and-dungeon-conquest");
  await expect(page.locator("#detail-title")).toHaveText("Tower and Dungeon Conquest");
  await expect(page.locator("#detail-card .detail-card-access")).toHaveText("PUBLIC");
  await expect(page.locator("#detail-card .detail-card-panel")).toHaveAttribute(
    "data-status-glow",
    "green"
  );
});

test("home Tower and Dungeon Conquest Launch opens the live URL without a password modal", async ({
  page,
}) => {
  await revealBloom(page);
  await clickAppNode(page, "tower-and-dungeon-conquest");
  await expect(page.locator("#detail-title")).toHaveText("Tower and Dungeon Conquest");

  let navigated = null;
  await page.route("https://projectserver.tail6f8e33.ts.net:8446/**", async (route) => {
    navigated = route.request().url();
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>Tower and Dungeon Conquest</title><h1>Tower and Dungeon Conquest</h1>",
    });
  });
  await page.route("https://projectserver.tail6f8e33.ts.net:8446", async (route) => {
    navigated = route.request().url();
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>Tower and Dungeon Conquest</title><h1>Tower and Dungeon Conquest</h1>",
    });
  });

  await page.locator('#detail-card [data-action="launch"]').click();
  await expect(page).toHaveURL(/https:\/\/projectserver\.tail6f8e33\.ts\.net:8446\/?/);
  await expect(page.getByRole("heading", { name: "Tower and Dungeon Conquest" })).toBeVisible();
  expect(navigated).toMatch(/^https:\/\/projectserver\.tail6f8e33\.ts\.net:8446\/?/);
  await expect(page.getByRole("dialog").filter({ has: page.getByLabel("Password") })).toHaveCount(
    0
  );
});
