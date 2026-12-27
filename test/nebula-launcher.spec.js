import { test, expect } from "@playwright/test";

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
  await page.locator(`.launcher-hit-app[data-slug="${slug}"]`).click();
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

  await page.locator('.launcher-hit-app[data-slug="house-tracker"]').click();
  await expect(page.locator("#detail-title")).toHaveText("House Tracker");
  await page.locator('#detail-card [data-action="exit"]').click();
  await expect(page.locator("#detail-card")).toBeHidden();

  await page.locator('.launcher-hit-app[data-slug="financial-copilot"]').click();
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

test("?app=house-tracker deep link skips galaxy and opens password modal", async ({ page }) => {
  await page.goto("/?app=house-tracker&next=/map");
  await expect(page.locator(".launcher")).toHaveAttribute("data-phase", "bloom");
  const dialog = page.getByRole("dialog").filter({ has: page.getByLabel("Password") });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading")).toHaveText("Unlock House Tracker");
  await expect(dialog.locator('input[name="next"]')).toHaveAttribute("value", "/map");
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

    for (const slug of ["house-tracker", "financial-copilot"]) {
      const label = page.locator(`.launcher-hit-app[data-slug="${slug}"] .launcher-hit-label`);
      await expect(label).toBeVisible();
      const box = await label.boundingBox();
      expect(box).toBeTruthy();
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    }

    const extra = await overflowAmount(page);
    expect(extra).toBeLessThanOrEqual(1);
  });
}
