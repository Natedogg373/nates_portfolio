import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  STATUS_GLOW_COLORS,
  statusGlowForApp,
  statusGlowPalette,
  statusGlowRgba,
} from "../public/js/status-glow.js";

const registry = JSON.parse(
  readFileSync(new URL("../public/data/apps.json", import.meta.url), "utf8")
);

const EXPECTED_HEX = {
  green: "#22c55e",
  red: "#ef4444",
  yellow: "#facc15",
};

const EXPECTED_RGB = {
  green: "34, 197, 94",
  red: "239, 68, 68",
  yellow: "250, 204, 21",
};

const CATALOG_GLOW = {
  "spanish-study-guides": "green",
  "tower-and-dungeon-conquest": "green",
  "house-tracker": "red",
  "health-data": "red",
  "trip-planner": "red",
  "flash-card": "yellow",
  "sous-chef": "yellow",
  "financial-copilot": "yellow",
};

test("hosted shared or public apps glow green", () => {
  assert.equal(statusGlowForApp({ hosted: true, access: "shared" }), "green");
  assert.equal(statusGlowForApp({ hosted: true, access: "public" }), "green");
});

test("hosted password or private apps glow red", () => {
  assert.equal(statusGlowForApp({ hosted: true, access: "password" }), "red");
  assert.equal(statusGlowForApp({ hosted: true, access: "private" }), "red");
});

test("apps that are not hosted glow yellow regardless of access", () => {
  for (const access of ["shared", "public", "password", "private", "other", undefined]) {
    assert.equal(
      statusGlowForApp({ hosted: false, access }),
      "yellow",
      `hosted false with access ${access}`
    );
  }
  assert.equal(statusGlowForApp({ access: "shared" }), "yellow");
  assert.equal(statusGlowForApp({ hosted: 0, access: "password" }), "yellow");
});

test("hosted apps with unknown or missing access glow yellow", () => {
  assert.equal(statusGlowForApp({ hosted: true, access: "other" }), "yellow");
  assert.equal(statusGlowForApp({ hosted: true }), "yellow");
  assert.equal(statusGlowForApp({ hosted: true, access: "" }), "yellow");
});

test("missing app records glow yellow", () => {
  assert.equal(statusGlowForApp(null), "yellow");
  assert.equal(statusGlowForApp(undefined), "yellow");
});

test("status glow palette exports the specified hex and rgb colors", () => {
  for (const status of ["green", "red", "yellow"]) {
    const palette = statusGlowPalette(status);
    assert.equal(palette.hex, EXPECTED_HEX[status]);
    assert.equal(palette.rgb, EXPECTED_RGB[status]);
    assert.equal(STATUS_GLOW_COLORS[status].hex, EXPECTED_HEX[status]);
    assert.equal(STATUS_GLOW_COLORS[status].rgb, EXPECTED_RGB[status]);
  }
});

test("unknown glow status falls back to the yellow palette", () => {
  assert.deepEqual(statusGlowPalette("blue"), STATUS_GLOW_COLORS.yellow);
  assert.deepEqual(statusGlowPalette(undefined), STATUS_GLOW_COLORS.yellow);
});

test("statusGlowRgba uses the palette rgb channels", () => {
  assert.equal(statusGlowRgba("green", 0.55), "rgba(34, 197, 94, 0.55)");
  assert.equal(statusGlowRgba("red", 0.28), "rgba(239, 68, 68, 0.28)");
  assert.equal(statusGlowRgba("yellow", 0.42), "rgba(250, 204, 21, 0.42)");
  assert.equal(statusGlowRgba("unknown", 1), "rgba(250, 204, 21, 1)");
});

test("apps.json maps current apps to the expected status glow", () => {
  const bySlug = Object.fromEntries(registry.apps.map((app) => [app.slug, app]));
  for (const [slug, glow] of Object.entries(CATALOG_GLOW)) {
    assert.ok(bySlug[slug], `missing ${slug} in apps.json`);
    assert.equal(statusGlowForApp(bySlug[slug]), glow, slug);
  }
  for (const app of registry.apps) {
    assert.equal(
      statusGlowForApp(app),
      CATALOG_GLOW[app.slug],
      `${app.slug} missing from expected glow map`
    );
  }
});
