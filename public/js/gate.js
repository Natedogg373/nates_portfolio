/**
 * Client-side access routing for the app library.
 * No secrets: Tailscale (or Cloudflare Access) still protect the apps.
 * This module only decides whether to open an app URL or the public spec page.
 */

export const DEFAULT_PROBE_TIMEOUT_MS = 1800;

export function specPath(slug) {
  return `/apps/${slug}/`;
}

export function originOf(url) {
  return new URL(url, "https://example.invalid").origin;
}

/**
 * Probe whether `url` is reachable from this browser.
 * Uses no-cors so a Tailscale origin that omits CORS still counts as reachable
 * when the network path works. Timeouts and network errors count as unreachable.
 *
 * @param {string} url
 * @param {{ timeoutMs?: number, fetchImpl?: typeof fetch, signal?: AbortSignal }} [options]
 * @returns {Promise<boolean>}
 */
export async function probeReachable(url, options = {}) {
  const {
    timeoutMs = DEFAULT_PROBE_TIMEOUT_MS,
    fetchImpl = globalThis.fetch,
    signal: externalSignal,
  } = options;

  if (!url || typeof fetchImpl !== "function") return false;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      return false;
    }
    externalSignal.addEventListener("abort", onExternalAbort);
  }

  try {
    await fetchImpl(url, {
      method: "GET",
      mode: "no-cors",
      cache: "no-store",
      redirect: "follow",
      signal: controller.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

/**
 * @typedef {object} AppRecord
 * @property {string} slug
 * @property {'shared'|'private'|'password'} access
 * @property {boolean} [hosted]
 * @property {string} [publicUrl]
 * @property {string} [privateUrl]
 * @property {string} [loginUrl]
 */

/**
 * Decide where an icon tap should go.
 *
 * - password: open the portfolio password modal (native POST to loginUrl).
 * - shared: always open publicUrl (Cloudflare Access / Funnel / similar).
 * - private + hosted: probe the private origin; open if reachable, else spec.
 * - private + not hosted: spec page.
 *
 * Tests may inject `probe` instead of hitting the network.
 *
 * @param {AppRecord} app
 * @param {{ probe?: (url: string) => Promise<boolean>, timeoutMs?: number, fetchImpl?: typeof fetch }} [options]
 */
export async function resolveAppDestination(app, options = {}) {
  const specUrl = specPath(app.slug);

  if (!app || !app.slug) {
    return { action: "spec", url: "/", reason: "invalid-app" };
  }

  if (app.access === "password") {
    if (app.loginUrl) {
      return { action: "password", url: app.loginUrl, reason: "password" };
    }
    return { action: "spec", url: specUrl, reason: "password-missing-url" };
  }

  if (app.access === "shared") {
    if (app.publicUrl) {
      return { action: "open", url: app.publicUrl, reason: "shared" };
    }
    return { action: "spec", url: specUrl, reason: "shared-missing-url" };
  }

  if (app.access === "private") {
    if (!app.hosted || !app.privateUrl) {
      return { action: "spec", url: specUrl, reason: "not-hosted" };
    }

    const probeUrl = originOf(app.privateUrl);
    const reachable = options.probe
      ? await options.probe(probeUrl)
      : await probeReachable(probeUrl, options);

    if (reachable) {
      return { action: "open", url: app.privateUrl, reason: "reachable" };
    }
    return { action: "spec", url: specUrl, reason: "unreachable" };
  }

  return { action: "spec", url: specUrl, reason: "unknown-access" };
}
