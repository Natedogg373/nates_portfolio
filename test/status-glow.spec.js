import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { clickAppNode } from "./helpers/launcher.js";

const apps = JSON.parse(
  readFileSync(new URL("../public/data/apps.json", import.meta.url), "utf8")
).apps;

const GLOW_BY_SLUG = {
  "spanish-study-guides": "green",
  "tower-and-dungeon-conquest": "green",
  "house-tracker": "red",
  "health-data": "red",
  "trip-planner": "red",
  "flash-card": "yellow",
  "sous-chef": "yellow",
  "financial-copilot": "yellow",
};

const GLOW_COLOR = {
  green: { hex: "#22c55e", rgb: [34, 197, 94] },
  red: { hex: "#ef4444", rgb: [239, 68, 68] },
  yellow: { hex: "#facc15", rgb: [250, 204, 21] },
};

const VIEWPORTS = [
  { width: 1280, height: 800, label: "desktop" },
  { width: 375, height: 812, label: "mobile" },
];

async function waitForBloom(page) {
  await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "bloom", {
    timeout: 8000,
  });
  await expect(page.locator(".launcher")).toHaveAttribute("data-orbit", "ready", {
    timeout: 5000,
  });
  await expect(page.locator('.launcher-hit-app[data-slug="house-tracker"]')).toBeVisible({
    timeout: 5000,
  });
}

async function launchIntoBloom(page) {
  await page.goto("/");
  await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "galaxy");
  await page.getByRole("button", { name: "Launch" }).click();
  await waitForBloom(page);
}

function parseRgbChannels(value) {
  if (!value) return [];
  const colors = [];
  const rgbRe = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/gi;
  const srgbRe = /color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/gi;
  const hexRe = /#([0-9a-f]{6})\b/gi;
  for (const match of value.matchAll(rgbRe)) {
    colors.push([Number(match[1]), Number(match[2]), Number(match[3])]);
  }
  for (const match of value.matchAll(srgbRe)) {
    colors.push(
      [match[1], match[2], match[3]].map((channel) => Math.round(Number(channel) * 255))
    );
  }
  for (const match of value.matchAll(hexRe)) {
    const n = Number.parseInt(match[1], 16);
    colors.push([(n >> 16) & 255, (n >> 8) & 255, n & 255]);
  }
  return colors;
}

function channelsMatch(actual, expected) {
  return actual.every((channel, i) => Math.abs(channel - expected[i]) <= 1);
}

function expectCssContainsGlow(value, glow, label) {
  const expected = GLOW_COLOR[glow].rgb;
  const found = parseRgbChannels(value).some((channels) => channelsMatch(channels, expected));
  expect(found, `${label} should include ${GLOW_COLOR[glow].hex} (${expected.join(", ")}); got ${value}`).toBe(
    true
  );
}

async function nodeGlowStyles(page, slug) {
  return page.locator(`.launcher-hit-app[data-slug="${slug}"]`).evaluate((el) => {
    const styles = getComputedStyle(el);
    const before = getComputedStyle(el, "::before");
    return {
      status: el.getAttribute("data-status-glow"),
      cssGlow: styles.getPropertyValue("--status-glow").trim().toLowerCase(),
      cssRgb: styles.getPropertyValue("--status-glow-rgb").trim(),
      beforeBoxShadow: before.boxShadow,
      beforeBorderColor: before.borderTopColor,
      beforeContent: before.content,
    };
  });
}

async function detailGlowStyles(page) {
  return page.locator("#detail-card .detail-card-panel").evaluate((el) => {
    const styles = getComputedStyle(el);
    return {
      status: el.getAttribute("data-status-glow"),
      cssGlow: styles.getPropertyValue("--status-glow").trim().toLowerCase(),
      cssRgb: styles.getPropertyValue("--status-glow-rgb").trim(),
      boxShadow: styles.boxShadow,
      borderColor: styles.borderTopColor,
    };
  });
}

function expectGlowPaint(paint, glow, label) {
  const color = GLOW_COLOR[glow];
  expect(paint.status, `${label} data-status-glow`).toBe(glow);
  expect(paint.cssGlow, `${label} --status-glow`).toBe(color.hex);
  expect(paint.cssRgb.replace(/\s+/g, " "), `${label} --status-glow-rgb`).toBe(color.rgb.join(", "));
}

for (const viewport of VIEWPORTS) {
  test.describe(`status glow at ${viewport.width}x${viewport.height} (${viewport.label})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("bloom nodes expose the catalog data-status-glow values", async ({ page }) => {
      await launchIntoBloom(page);

      await expect(page.getByRole("button", { name: "House Tracker" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Financial Copilot" })).toBeVisible();

      for (const app of apps) {
        const glow = GLOW_BY_SLUG[app.slug];
        expect(glow, `unexpected slug ${app.slug}`).toBeTruthy();
        const node = page.locator(`.launcher-hit-app[data-slug="${app.slug}"]`);
        await expect(node).toHaveAttribute("data-status-glow", glow);
      }
    });

    test("bloom nodes paint a distinguishable status glow", async ({ page }) => {
      await launchIntoBloom(page);

      const samples = {
        green: "spanish-study-guides",
        red: "house-tracker",
        yellow: "financial-copilot",
      };
      const shadows = {};

      for (const [glow, slug] of Object.entries(samples)) {
        const paint = await nodeGlowStyles(page, slug);
        expectGlowPaint(paint, glow, slug);
        expect(paint.beforeContent).not.toBe("none");
        expect(paint.beforeBoxShadow).not.toBe("none");
        expectCssContainsGlow(paint.beforeBoxShadow, glow, `${slug} ::before box-shadow`);
        expectCssContainsGlow(paint.beforeBorderColor, glow, `${slug} ::before border`);
        shadows[glow] = paint.beforeBoxShadow;
      }

      expect(shadows.green).not.toBe(shadows.red);
      expect(shadows.green).not.toBe(shadows.yellow);
      expect(shadows.red).not.toBe(shadows.yellow);
    });

    test("detail cards keep the same data-status-glow as the orbiting node", async ({
      page,
    }) => {
      await launchIntoBloom(page);

      const cases = [
        { name: "Spanish Study Guides", slug: "spanish-study-guides", glow: "green" },
        { name: "Tower and Dungeon Conquest", slug: "tower-and-dungeon-conquest", glow: "green" },
        { name: "House Tracker", slug: "house-tracker", glow: "red" },
        { name: "Financial Copilot", slug: "financial-copilot", glow: "yellow" },
      ];

      for (const { name, slug, glow } of cases) {
        await clickAppNode(page, slug);
        await expect(page.locator("#detail-title")).toHaveText(name);
        const panel = page.locator("#detail-card .detail-card-panel");
        await expect(panel).toHaveAttribute("data-status-glow", glow);

        const paint = await detailGlowStyles(page);
        expectGlowPaint(paint, glow, `${slug} detail`);
        expect(paint.boxShadow).not.toBe("none");
        expectCssContainsGlow(paint.boxShadow, glow, `${slug} detail box-shadow`);
        expectCssContainsGlow(paint.borderColor, glow, `${slug} detail border`);

        await page.locator('#detail-card [data-action="exit"]').click();
        await expect(page.locator("#detail-card")).toBeHidden();
      }
    });
  });
}
