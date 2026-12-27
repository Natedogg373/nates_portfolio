import { specPath } from "./gate.js";

export const WRONG_PASSWORD_MESSAGE =
  "That password wasn't right, but you can still check out how the app works";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let overlay = null;
let lastFocus = null;
let currentApp = null;

export function launchParams(search = globalThis.location?.search ?? "") {
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return {
    app: q.get("app"),
    next: q.get("next"),
    error: q.get("error"),
  };
}

export function isWrongPasswordError(search) {
  return launchParams(search).error === "wrong-password";
}

/**
 * Drop launch deep-link query params (`app`, `next`, `error`) from the address
 * bar so iOS "Add to Home Screen" bookmarks `/` (or the current path) instead
 * of a stale `?app=…` bounce URL. Call only after launchParams() has been
 * consumed for the current load.
 */
export function clearLaunchSearch(locationLike = globalThis.location, historyLike = globalThis.history) {
  if (!locationLike || !historyLike?.replaceState) return false;
  const raw = locationLike.search ?? "";
  if (!raw || raw === "?") return false;
  const q = new URLSearchParams(raw.startsWith("?") ? raw.slice(1) : raw);
  let changed = false;
  for (const key of ["app", "next", "error"]) {
    if (q.has(key)) {
      q.delete(key);
      changed = true;
    }
  }
  if (!changed) return false;
  const path = locationLike.pathname || "/";
  const hash = locationLike.hash || "";
  const search = q.toString();
  const url = search ? `${path}?${search}${hash}` : `${path}${hash}`;
  historyLike.replaceState(historyLike.state, "", url);
  return true;
}

/**
 * Native form POST to the app's loginUrl. The portfolio never reads the password.
 * @param {object} app
 * @param {{ next?: string | null }} [opts]
 */
export function passwordFormConfig(app, opts = {}) {
  const next = opts.next == null || opts.next === "" ? null : String(opts.next);
  return {
    method: "post",
    action: app.loginUrl,
    specHref: specPath(app.slug).replace(/\/$/, "") || specPath(app.slug),
    fields: {
      password: true,
      next,
    },
  };
}

function ensureOverlay() {
  if (overlay) return overlay;
  overlay = document.createElement("div");
  overlay.className = "pw-overlay";
  overlay.hidden = true;
  overlay.innerHTML = `
    <div class="pw-dialog" role="dialog" aria-modal="true" aria-labelledby="pw-title" aria-describedby="pw-help">
      <button type="button" class="pw-close" aria-label="Close">&times;</button>
      <h2 id="pw-title">Unlock app</h2>
      <p id="pw-help" class="pw-help">The app checks this password on its own server. This site never stores it.</p>
      <form id="pw-form" method="post">
        <label for="pw-input">Password</label>
        <input id="pw-input" name="password" type="password" autocomplete="current-password" required />
        <div class="pw-actions">
          <button type="submit" class="btn">Submit</button>
          <a class="btn ghost" id="pw-spec" href="/">See spec</a>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closePasswordModal();
  });
  overlay.querySelector(".pw-close").addEventListener("click", () => closePasswordModal());
  overlay.addEventListener("keydown", onKeydown);
  return overlay;
}

function focusables() {
  const dialog = overlay?.querySelector(".pw-dialog");
  if (!dialog) return [];
  return [...dialog.querySelectorAll(FOCUSABLE)].filter((el) => {
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") return false;
    return el.getClientRects().length > 0;
  });
}

function onKeydown(e) {
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    closePasswordModal();
    return;
  }
  if (e.key !== "Tab" || !overlay || overlay.hidden) return;
  const nodes = focusables();
  if (nodes.length === 0) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

export function openPasswordModal(app, opts = {}) {
  if (!app?.loginUrl) return;
  currentApp = app;
  lastFocus = document.activeElement;
  const el = ensureOverlay();
  const cfg = passwordFormConfig(app, opts);
  const form = el.querySelector("#pw-form");
  const title = el.querySelector("#pw-title");
  const spec = el.querySelector("#pw-spec");

  title.textContent = `Unlock ${app.name}`;
  form.setAttribute("method", "post");
  form.setAttribute("action", cfg.action);
  form.removeAttribute("onsubmit");

  el.querySelectorAll('input[name="next"]').forEach((n) => n.remove());
  if (cfg.fields.next != null) {
    const hidden = document.createElement("input");
    hidden.type = "hidden";
    hidden.name = "next";
    hidden.value = cfg.fields.next;
    form.prepend(hidden);
  }

  spec.setAttribute("href", specPath(app.slug));
  spec.textContent = "See spec";

  el.hidden = false;
  document.body.classList.add("pw-open");
  el.querySelector("#pw-input").value = "";
  el.querySelector("#pw-input").focus();
}

export function closePasswordModal() {
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  document.body.classList.remove("pw-open");
  const restore = lastFocus;
  lastFocus = null;
  currentApp = null;
  if (restore && typeof restore.focus === "function") restore.focus();
}

export function passwordModalIsOpen() {
  return Boolean(overlay && !overlay.hidden);
}

export function renderWrongPasswordBanner(container, app) {
  if (!container || !app) return null;
  const banner = document.createElement("div");
  banner.className = "notice warn-banner";
  banner.setAttribute("role", "status");
  banner.innerHTML = `
    <p>${WRONG_PASSWORD_MESSAGE}</p>
    <button type="button" class="btn" data-try-again>Try again</button>
  `;
  banner.querySelector("[data-try-again]").addEventListener("click", () => {
    openPasswordModal(app);
  });
  container.prepend(banner);
  return banner;
}
