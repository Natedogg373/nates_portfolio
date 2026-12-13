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
    "public/IMG_4760.JPG",
    "public/resume_202605.pdf",
    "public/_redirects",
  ]) {
    assert.equal(existsSync(join(root, file)), true, `missing ${file}`);
  }
});

test("_redirects covers house-tracker spec URLs with and without a trailing slash", () => {
  const redirects = readFileSync(join(root, "public/_redirects"), "utf8");
  assert.match(redirects, /\/apps\/:slug\s+\/apps\/index\.html\s+200/);
  assert.match(redirects, /\/apps\/:slug\/\s+\/apps\/index\.html\s+200/);
  assert.match(redirects, /\/apps\.json\s+\/data\/apps\.json\s+200/);
});
