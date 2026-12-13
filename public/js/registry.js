export async function loadRegistry(fetchImpl = globalThis.fetch) {
  const res = await fetchImpl("/data/apps.json", { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load apps.json (${res.status})`);
  const data = await res.json();
  const apps = Array.isArray(data) ? data : data.apps;
  if (!Array.isArray(apps)) throw new Error("apps.json must be an array or { apps: [] }");
  return apps;
}

export function findApp(apps, slug) {
  return apps.find((app) => app.slug === slug) ?? null;
}

export function slugFromPathname(pathname) {
  const parts = pathname.replace(/\/+$/, "").split("/").filter(Boolean);
  const appsIndex = parts.indexOf("apps");
  if (appsIndex === -1 || !parts[appsIndex + 1]) return null;
  return parts[appsIndex + 1];
}
