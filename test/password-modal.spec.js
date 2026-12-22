import { test, expect } from "@playwright/test";

const HOUSE = {
  name: "House Tracker",
  slug: "house-tracker",
  loginUrl: "https://projectserver.tail6f8e33.ts.net/auth/login",
};

const FITNESS = {
  name: "Fitness Tracker",
  slug: "health-data",
  loginUrl: "https://projectserver.tail6f8e33.ts.net:8443/auth/login",
};

const TRIP = {
  name: "Trip Planner",
  slug: "trip-planner",
  loginUrl: "https://projectserver.tail6f8e33.ts.net:10000/auth/login",
};

async function expectPasswordForm(page, app, { next } = {}) {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading")).toHaveText(`Unlock ${app.name}`);
  const form = dialog.locator("form");
  await expect(form).toHaveAttribute("method", /post/i);
  await expect(form).toHaveAttribute("action", app.loginUrl);
  const password = page.getByLabel("Password");
  await expect(password).toBeVisible();
  await expect(password).toHaveAttribute("name", "password");
  await expect(password).toBeFocused();
  if (next) {
    await expect(form.locator('input[name="next"]')).toHaveAttribute("value", next);
  } else {
    await expect(form.locator('input[name="next"]')).toHaveCount(0);
  }
  await expect(dialog.getByRole("button", { name: "Submit" })).toHaveAttribute(
    "type",
    "submit"
  );
  await expect(dialog.getByRole("link", { name: "See spec" })).toHaveAttribute(
    "href",
    `/apps/${app.slug}/`
  );
}

for (const app of [HOUSE, FITNESS, TRIP]) {
  test(`${app.slug} icon opens an accessible password modal`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: new RegExp(app.name) }).click();
    await expectPasswordForm(page, app);
  });

  test(`?app=${app.slug} auto-opens the modal and passes next as a hidden field`, async ({
    page,
  }) => {
    await page.goto(`/?app=${app.slug}&next=/map`);
    await expectPasswordForm(page, app, { next: "/map" });
  });

  test(`wrong-password ${app.slug} banner and Try again reopen the modal`, async ({
    page,
  }) => {
    await page.goto(`/apps/${app.slug}/?error=wrong-password`);
    await expect(
      page.getByText("That password wasn't right, but you can still check out how the app works")
    ).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await expectPasswordForm(page, app);
  });

  test(`${app.slug} redirect URL without trailing slash still shows the spec and banner`, async ({
    page,
  }) => {
    await page.goto(`/apps/${app.slug}?error=wrong-password`);
    await expect(page.locator("h1")).toHaveText(app.name);
    await expect(
      page.getByText("That password wasn't right, but you can still check out how the app works")
    ).toBeVisible();
  });
}

test("Esc closes the modal and See spec goes to the house-tracker spec page", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /House Tracker/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: /House Tracker/ }).click();
  await page.getByRole("link", { name: "See spec" }).click();
  await expect(page).toHaveURL(/\/apps\/house-tracker\/?/);
  await expect(page.locator("h1")).toHaveText("House Tracker");
});

test("See spec from Fitness Tracker modal goes to /apps/health-data/", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Fitness Tracker/ }).click();
  await page.getByRole("link", { name: "See spec" }).click();
  await expect(page).toHaveURL(/\/apps\/health-data\/?/);
  await expect(page.locator("h1")).toHaveText("Fitness Tracker");
});

test("See spec from Trip Planner modal goes to /apps/trip-planner/", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Trip Planner/ }).click();
  await page.getByRole("link", { name: "See spec" }).click();
  await expect(page).toHaveURL(/\/apps\/trip-planner\/?/);
  await expect(page.locator("h1")).toHaveText("Trip Planner");
});

test("unauthenticated house-tracker bounce URL auto-opens the modal", async ({ page }) => {
  await page.goto("/?app=house-tracker&next=/");
  await expectPasswordForm(page, HOUSE, { next: "/" });
});

test("unauthenticated health-data bounce URL auto-opens the modal", async ({ page }) => {
  await page.goto("/?app=health-data&next=/");
  await expectPasswordForm(page, FITNESS, { next: "/" });
});

test("unauthenticated trip-planner bounce URL auto-opens the modal", async ({ page }) => {
  await page.goto("/?app=trip-planner&next=/");
  await expectPasswordForm(page, TRIP, { next: "/" });
});

test("focus stays inside the dialog when tabbing", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /House Tracker/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => {
      const d = document.querySelector("[role=dialog]");
      return d && d.contains(document.activeElement);
    });
    expect(inside).toBe(true);
  }
});

test("modal does not overflow at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.getByRole("button", { name: /Fitness Tracker/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const extra = await page.evaluate(
    () => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth
  );
  expect(extra).toBeLessThanOrEqual(1);
});

test("Fitness Tracker modal does not overflow at 375px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/?app=health-data&next=/recovery");
  await expectPasswordForm(page, FITNESS, { next: "/recovery" });
  const extra = await page.evaluate(
    () => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth
  );
  expect(extra).toBeLessThanOrEqual(1);
});

test("submit is a top-level form POST, not fetch", async ({ page }) => {
  const fetchCalls = [];
  await page.exposeFunction("noteFetch", (url) => fetchCalls.push(url));
  await page.addInitScript(() => {
    const orig = window.fetch.bind(window);
    window.fetch = (...args) => {
      const url = String(args[0]);
      window.noteFetch?.(url);
      return orig(...args);
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Fitness Tracker/ }).click();
  const form = page.getByRole("dialog").locator("form");
  const isNative = await form.evaluate((el) => {
    const onsubmit = el.getAttribute("onsubmit");
    return el.method.toLowerCase() === "post" && !onsubmit;
  });
  expect(isNative).toBe(true);
  await expect(form).toHaveAttribute("action", FITNESS.loginUrl);
  expect(fetchCalls.filter((u) => u.includes("/auth/login"))).toEqual([]);
});
