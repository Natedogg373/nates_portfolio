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
  const dir = join(dist, "apps", app.slug);
  await mkdir(dir, { recursive: true });
  const html = specTemplate.replace(
    "<title>App spec · Nate Smith</title>",
    `<title>${app.name} · Nate Smith</title>`
  );
  await writeFile(join(dir, "index.html"), html);
}

console.log(`Built ${apps.length} app spec pages into dist/`);
