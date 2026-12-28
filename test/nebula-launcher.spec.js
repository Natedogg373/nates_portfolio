import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { clickAppNode } from "./helpers/launcher.js";

const apps = JSON.parse(
  readFileSync(new URL("../public/data/apps.json", import.meta.url), "utf8")
).apps;

async function overflowAmount(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    const width = Math.max(doc.scrollWidth, body.scrollWidth);
    return width - window.innerWidth;
  });
}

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

async function openAppDetail(page, name, slug) {
  await launchIntoBloom(page);
  await clickAppNode(page, slug);
  await expect(page.locator("#detail-card")).toBeVisible();
  await expect(page.locator("#detail-title")).toHaveText(name);
  await expect(page.locator('#detail-card [data-action="launch"]')).toBeVisible();
  await expect(page.locator('#detail-card [data-action="exit"]')).toBeVisible();
}

test("galaxy state Launch click reveals nebula bloom with orbiting apps", async ({ page }) => {
  await launchIntoBloom(page);
  await expect(page.getByRole("button", { name: "House Tracker" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Financial Copilot" })).toBeVisible();
  await expect(page.locator("#replay-galaxy")).toBeVisible();
});

test("exact labels House Tracker and Financial Copilot on bloom nodes and cards", async ({
  page,
}) => {
  await launchIntoBloom(page);
  const house = page.locator('.launcher-hit-app[data-slug="house-tracker"] .launcher-hit-label');
  const finance = page.locator(
    '.launcher-hit-app[data-slug="financial-copilot"] .launcher-hit-label'
  );
  await expect(house).toHaveText("House Tracker");
  await expect(finance).toHaveText("Financial Copilot");

  await clickAppNode(page, "house-tracker");
  await expect(page.locator("#detail-title")).toHaveText("House Tracker");
  await page.locator('#detail-card [data-action="exit"]').click();
  await expect(page.locator("#detail-card")).toBeHidden();

  await clickAppNode(page, "financial-copilot");
  await expect(page.locator("#detail-title")).toHaveText("Financial Copilot");
});

test("app node expands center detail card with Launch and Exit", async ({ page }) => {
  await openAppDetail(page, "Trip Planner", "trip-planner");
  await expect(page.locator("#detail-card .detail-card-access")).toHaveText("PRIVATE");
});

test("private app Launch opens password modal; Exit returns to orbit", async ({ page }) => {
  await openAppDetail(page, "House Tracker", "house-tracker");
  await page.locator('#detail-card [data-action="launch"]').click();
  const dialog = page.getByRole("dialog").filter({ has: page.getByLabel("Password") });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading")).toHaveText("Unlock House Tracker");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  await page.locator('#detail-card [data-action="exit"]').click();
  await expect(page.locator("#detail-card")).toBeHidden();
  await expect(page.locator('.launcher-hit-app[data-slug="house-tracker"]')).toBeVisible();
});

test("public Spanish Study Guides Launch opens the guides", async ({ page }) => {
  await openAppDetail(page, "Spanish Study Guides", "spanish-study-guides");
  await expect(page.locator("#detail-card .detail-card-access")).toHaveText("PUBLIC");
  await page.locator('#detail-card [data-action="launch"]').click();
  await expect(page).toHaveURL(/\/spanish-study-guides\/?$/);
  await expect(page.locator(".brand")).toContainText("Spanish Study Guides");
});

test("public Tower and Dungeon Conquest Launch opens the live URL without a password modal", async ({
  page,
}) => {
  await launchIntoBloom(page);
  const node = page.locator('.launcher-hit-app[data-slug="tower-and-dungeon-conquest"]');
  await expect(node.locator(".launcher-hit-label")).toHaveText("T&D Conquest");
  await expect(node).toHaveAttribute("data-status-glow", "green");

  await clickAppNode(page, "tower-and-dungeon-conquest");
  await expect(page.locator("#detail-title")).toHaveText("Tower and Dungeon Conquest");
  await expect(page.locator("#detail-card .detail-card-access")).toHaveText("PUBLIC");
  await expect(page.locator("#detail-card .detail-card-panel")).toHaveAttribute(
    "data-status-glow",
    "green"
  );

  await page.route("https://projectserver.tail6f8e33.ts.net:8446**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>Tower and Dungeon Conquest</title><h1>Tower and Dungeon Conquest</h1>",
    });
  });

  await page.locator('#detail-card [data-action="launch"]').click();
  await expect(page).toHaveURL(/https:\/\/projectserver\.tail6f8e33\.ts\.net:8446\/?/);
  await expect(page.getByRole("heading", { name: "Tower and Dungeon Conquest" })).toBeVisible();
  await expect(page.getByRole("dialog").filter({ has: page.getByLabel("Password") })).toHaveCount(
    0
  );
});

test("?app=house-tracker deep link skips galaxy and opens password modal", async ({ page }) => {
  await page.goto("/?app=house-tracker&next=/map");
  await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "bloom");
  const dialog = page.getByRole("dialog").filter({ has: page.getByLabel("Password") });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading")).toHaveText("Unlock House Tracker");
  await expect(dialog.locator('input[name="next"]')).toHaveAttribute("value", "/map");
  // Deep-link query is consumed so Add to Home Screen bookmarks `/`.
  await expect(page).toHaveURL("/");
});

test("Escape closes the expanded detail card", async ({ page }) => {
  await openAppDetail(page, "Fitness Tracker", "health-data");
  await page.keyboard.press("Escape");
  await expect(page.locator("#detail-card")).toBeHidden();
});

for (const { width, height } of [
  { width: 1280, height: 800 },
  { width: 375, height: 812 },
]) {
  test(`bloom layout has no overflow or clipped labels at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await launchIntoBloom(page);

    for (const slug of apps.map((app) => app.slug)) {
      const label = page.locator(`.launcher-hit-app[data-slug="${slug}"] .launcher-hit-label`);
      await expect(label).toBeVisible();
      const box = await label.boundingBox();
      expect(box).toBeTruthy();
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.y).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    }

    const extra = await overflowAmount(page);
    expect(extra).toBeLessThanOrEqual(1);
  });
}

test("app nodes continue orbiting after the bloom completes", async ({ page }) => {
  await launchIntoBloom(page);
  const node = page.locator('.launcher-hit-app[data-slug="house-tracker"]');
  const before = await node.boundingBox();
  await expect.poll(async () => {
    const after = await node.boundingBox();
    return Math.hypot(after.x - before.x, after.y - before.y);
  }).toBeGreaterThan(5);
});

test("replay and the central black hole return to the galaxy", async ({ page }) => {
  await launchIntoBloom(page);
  await page.locator("#replay-galaxy").click();
  await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "galaxy");

  await page.getByRole("button", { name: "Launch", exact: true }).click();
  await waitForBloom(page);
  await page.getByRole("button", { name: "Replay galaxy" }).click();
  await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "galaxy");
});

test("keyboard opens an app and backdrop closes its detail card", async ({ page }) => {
  await launchIntoBloom(page);
  const node = page.getByRole("button", { name: "House Tracker", exact: true });
  await node.focus();
  await page.keyboard.press("Enter");
  const card = page.getByRole("dialog", { name: "House Tracker" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("button", { name: "Launch", exact: true })).toBeFocused();
  await expect(card.getByRole("link", { name: "See Spec" })).toHaveAttribute(
    "href",
    "/apps/house-tracker/"
  );
  const afterFrames = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        )
    );

  await page.mouse.click(10, 200);
  await expect(page.locator("#detail-card")).toBeHidden();
  await afterFrames();
  await expect(node).toBeFocused();

  for (const method of ["escape", "exit"]) {
    await page.keyboard.press("Enter");
    await expect(card).toBeVisible();
    await afterFrames();
    if (method === "escape") await page.keyboard.press("Escape");
    else await card.getByRole("button", { name: "Exit", exact: true }).click();
    await expect(page.locator("#detail-card")).toBeHidden();
    await afterFrames();
    await expect(node).toBeFocused();
  }

  await page.keyboard.press("Enter");
  await expect(card).toBeVisible();
  await card.getByRole("link", { name: "See Spec" }).click();
  await expect(page).toHaveURL(/\/apps\/house-tracker\/$/);
});

test("wrong-password deep link opens the nebula and password modal", async ({ page }) => {
  await page.goto("/?app=house-tracker&error=wrong-password");
  await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "bloom");
  await expect(page.getByRole("heading", { name: "Unlock House Tracker" })).toBeVisible();
  await expect(page).toHaveURL("/");
  await page.keyboard.press("Escape");
  await expect(
    page.getByText("That password wasn't right, but you can still check out how the app works")
  ).toBeVisible();
  await expect(page).toHaveURL("/");

  await page.goto("/?error=wrong-password");
  await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "bloom");
  await expect(page).toHaveURL("/");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("shows a stationary nebula and opens cards instantly", async ({ page }) => {
    await page.goto("/");
    await waitForBloom(page);
    const node = page.locator('.launcher-hit-app[data-slug="financial-copilot"]');
    const before = await node.boundingBox();
    await page.waitForTimeout(300);
    expect(await node.boundingBox()).toEqual(before);

    await node.click();
    await expect(page.locator("#detail-title")).toHaveText("Financial Copilot");
    await page.keyboard.press("Escape");
    await expect(page.locator("#detail-card")).toBeHidden();

    await page.locator("#replay-galaxy").click();
    await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "galaxy");
    await page.getByRole("button", { name: "Launch", exact: true }).click();
    await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "bloom");
  });
});
