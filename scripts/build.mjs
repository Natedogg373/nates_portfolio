import { cp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "public");
const dist = join(root, "dist");

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(src, dist, { recursive: true });

const appsJson = JSON.parse(await readFile(join(src, "data", "apps.json"), "utf8"));
const apps = appsJson.apps;
await writeFile(join(dist, "apps.json"), JSON.stringify(appsJson, null, 2));

const specTemplate = await readFile(join(src, "apps", "index.html"), "utf8");
for (const app of apps) {
  const html = specTemplate.replace(
    "<title>App spec · Nate Smith</title>",
    `<title>${app.name} · Nate Smith</title>`
  );
  // Pages deploys public/ with no build step, so real files must exist there.
  // Dist copies get the same pages for the nginx image.
  for (const base of [src, dist]) {
    const dir = join(base, "apps", app.slug);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "index.html"), html);
  }
}

console.log(`Built ${apps.length} app spec pages into dist/`);
