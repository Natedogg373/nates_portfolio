import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("wrangler.toml publishes public/ as the Pages output", () => {
  const toml = readFileSync(join(root, "wrangler.toml"), "utf8");
  assert.match(toml, /pages_build_output_dir\s*=\s*"public"/);
  assert.match(toml, /name\s*=\s*"nates-portfolio"/);
});

test("public/ is a complete static root for Pages", () => {
  for (const file of [
    "public/index.html",
    "public/apps/index.html",
    "public/data/apps.json",
    "public/_redirects",
    "public/manifest.webmanifest",
    "public/apple-touch-icon.png",
    "public/icon-192.png",
    "public/icon-512.png",
    "public/icon-192-maskable.png",
    "public/icon-512-maskable.png",
  ]) {
    assert.equal(existsSync(join(root, file)), true, `missing ${file}`);
  }
});

test("web app manifest launches on Galaxy (/) in standalone", () => {
  const manifestPath = join(root, "public/manifest.webmanifest");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.name, "Nate Smith · Apps");
  assert.equal(manifest.short_name, "Nate's Apps");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.background_color, "#05050a");
  assert.equal(manifest.theme_color, "#05050a");
  assert.ok(Array.isArray(manifest.icons));
  assert.ok(manifest.icons.length >= 2);
  for (const icon of manifest.icons) {
    assert.match(icon.src, /^\//);
    assert.equal(existsSync(join(root, "public", icon.src.slice(1))), true, `missing ${icon.src}`);
    assert.equal(icon.type, "image/png");
    assert.match(icon.sizes, /^\d+x\d+$/);
    assert.match(icon.purpose, /^(any|maskable|any maskable)$/);
  }
  assert.ok(manifest.icons.some((i) => i.sizes === "192x192"));
  assert.ok(manifest.icons.some((i) => i.sizes === "512x512"));
});

test("home page links the PWA manifest and iOS Home Screen meta", () => {
  const html = readFileSync(join(root, "public/index.html"), "utf8");
  assert.match(html, /<link\s+rel="manifest"\s+href="\/manifest\.webmanifest"\s*\/?>/);
  assert.match(html, /<link\s+rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"/);
  assert.match(html, /<meta\s+name="theme-color"\s+content="#05050a"\s*\/?>/);
  assert.match(html, /<meta\s+name="apple-mobile-web-app-capable"\s+content="yes"\s*\/?>/);
  assert.match(html, /<meta\s+name="mobile-web-app-capable"\s+content="yes"\s*\/?>/);
  assert.match(
    html,
    /<meta\s+name="apple-mobile-web-app-status-bar-style"\s+content="black-translucent"\s*\/?>/
  );
  assert.match(html, /<meta\s+name="apple-mobile-web-app-title"\s+content="Nate's Apps"\s*\/?>/);
});

test("home page is apps-only (no photo, bio, or resume)", () => {
  const html = readFileSync(join(root, "public/index.html"), "utf8");
  assert.match(html, /id="apps"/);
  assert.match(html, /App Library/);
  assert.doesNotMatch(html, /IMG_4760\.JPG/);
  assert.doesNotMatch(html, /resume_202605\.pdf/);
  assert.doesNotMatch(html, /id="about"/);
  assert.doesNotMatch(html, /View resume/);
  assert.equal(existsSync(join(root, "public/IMG_4760.JPG")), false);
  assert.equal(existsSync(join(root, "public/resume_202605.pdf")), false);

  const spec = readFileSync(join(root, "public/apps/index.html"), "utf8");
  assert.doesNotMatch(spec, /resume_202605\.pdf/);
});

test("each app has a real Pages spec file and redirects do not strip the slug", () => {
  const registry = JSON.parse(readFileSync(join(root, "public/data/apps.json"), "utf8"));
  for (const app of registry.apps) {
    const file = join(root, "public", "apps", app.slug, "index.html");
    assert.equal(existsSync(file), true, `missing ${file}`);
    const html = readFileSync(file, "utf8");
    assert.match(html, new RegExp(`<title>${app.name} · Nate Smith</title>`));
    assert.match(html, /id="spec-root"/);
  }
  const redirects = readFileSync(join(root, "public/_redirects"), "utf8");
  assert.match(redirects, /\/apps\.json\s+\/data\/apps\.json\s+200/);
  assert.doesNotMatch(redirects, /\/apps\/:slug\s+\/apps\/index\.html/);
});

test("Spanish Study Guides static pages are hosted and cross-linked", () => {
  const guides = join(root, "public/spanish-study-guides/index.html");
  const guidesAlias = join(root, "public/spanish-study-guides/spanish-study-guides.html");
  const homework = join(root, "public/spanish-study-guides/spanish-homework.html");
  assert.equal(existsSync(guides), true, "missing guides index.html");
  assert.equal(existsSync(guidesAlias), true, "missing spanish-study-guides.html alias");
  assert.equal(existsSync(homework), true, "missing spanish-homework.html");

  const guidesHtml = readFileSync(guides);
  const aliasHtml = readFileSync(guidesAlias);
  const homeworkHtml = readFileSync(homework, "utf8");
  assert.equal(Buffer.compare(guidesHtml, aliasHtml), 0, "guides alias must match index.html");
  const guidesText = guidesHtml.toString("utf8");
  assert.match(guidesText, /href="spanish-homework\.html"/);
  assert.match(guidesText, /href="spanish-study-guides\.html"/);
  assert.match(homeworkHtml, /href="spanish-study-guides\.html"/);
  assert.match(guidesText, /href="https:\/\/nates-portfolio\.pages\.dev"/);
  assert.match(homeworkHtml, /href="https:\/\/nates-portfolio\.pages\.dev"/);
  assert.equal([...guidesText.matchAll(/role="tab"/g)].length, 16);
  assert.match(guidesText, /spanishGuides\.activeTab/);
  assert.match(homeworkHtml, /spanish_flight_homework_v1/);

  const registry = JSON.parse(readFileSync(join(root, "public/data/apps.json"), "utf8"));
  const app = registry.apps.find((a) => a.slug === "spanish-study-guides");
  assert.ok(app, "spanish-study-guides missing from apps.json");
  assert.equal(app.access, "shared");
  assert.equal(app.hosted, true);
  assert.equal(app.publicUrl, "/spanish-study-guides/");
  assert.match(app.tagline, /515/);
  assert.match(app.spec?.description ?? "", /no password gate/);
});

test("Tower and Dungeon Conquest is a shared hosted tailnet app with a compact node label", () => {
  const registry = JSON.parse(readFileSync(join(root, "public/data/apps.json"), "utf8"));
  const app = registry.apps.find((a) => a.slug === "tower-and-dungeon-conquest");
  assert.ok(app, "tower-and-dungeon-conquest missing from apps.json");
  assert.equal(app.name, "Tower and Dungeon Conquest");
  assert.equal(app.shortLabel, "T&D Conquest");
  assert.equal(app.access, "shared");
  assert.equal(app.hosted, true);
  assert.equal(app.publicUrl, "https://projectserver.tail6f8e33.ts.net:8446");
  assert.equal(app.loginUrl, undefined);
  assert.match(app.spec?.description ?? "", /30\u00d730|30×30/);
});

test("catalog preserves the required app names and launcher assets", () => {
  const registry = JSON.parse(readFileSync(join(root, "public/data/apps.json"), "utf8"));
  const bySlug = Object.fromEntries(registry.apps.map((app) => [app.slug, app]));
  assert.equal(bySlug["house-tracker"].name, "House Tracker");
  assert.equal(bySlug["financial-copilot"].name, "Financial Copilot");
  assert.equal(bySlug["financial-copilot"].access, "password");
  assert.equal(bySlug["financial-copilot"].hosted, true);
  assert.equal(bySlug["financial-copilot"].publicUrl, "https://projectserver.tail6f8e33.ts.net:8447");
  assert.equal(bySlug["financial-copilot"].loginUrl, "https://projectserver.tail6f8e33.ts.net:8447/login");
  assert.equal(
    bySlug["house-tracker"].loginUrl,
    "https://projectserver.tail6f8e33.ts.net/auth/login"
  );
  assert.equal(existsSync(join(root, "public/js/nebula-launcher.js")), true);
  const html = readFileSync(join(root, "public/index.html"), "utf8");
  assert.match(html, /id="nebula-canvas"/);
  assert.match(html, /src="\/js\/home\.js"/);
});
