import { loadRegistry, findApp } from "./registry.js";
import { resolveAppDestination, specPath } from "./gate.js";
import {
  launchParams,
  clearLaunchSearch,
  openPasswordModal,
  passwordModalIsOpen,
  renderWrongPasswordBanner,
} from "./password-modal.js";
import { createNebulaLauncher, prefersReducedMotion } from "./nebula-launcher.js";
import { statusGlowForApp, statusGlowPalette } from "./status-glow.js";

const ACCENTS = {
  "house-tracker": "#38BDF8",
  "health-data": "#34D399",
  "trip-planner": "#A78BFA",
  "flash-card": "#F472B6",
  "spanish-study-guides": "#FBBF24",
  "sous-chef": "#FB923C",
  "financial-copilot": "#2DD4BF",
  "tower-and-dungeon-conquest": "#F59E0B",
};

const TAGS = {
  "house-tracker": "DFW Homes",
  "health-data": "Training",
  "trip-planner": "Travel & PTO",
  "flash-card": "Vocab",
  "spanish-study-guides": "Public",
  "sous-chef": "Recipes",
  "financial-copilot": "Finance",
  "tower-and-dungeon-conquest": "Strategy",
};

const root = document.getElementById("apps");
const canvas = document.getElementById("nebula-canvas");
const hits = document.getElementById("launcher-hits");
const detail = document.getElementById("detail-card");
const replayBtn = document.getElementById("replay-galaxy");
const statusEl = document.getElementById("launcher-status");

let appsCache = [];
/** @type {ReturnType<typeof createNebulaLauncher> | null} */
let launcher = null;
/** @type {Map<string, object>} */
const appBySlug = new Map();
let lastTargetsKey = "";

function accessBadge(app) {
  return app.access === "shared" ? "Public" : "Private";
}

function nodeLabel(app) {
  return app?.shortLabel || app?.name || "";
}

function toLauncherApp(app) {
  const statusGlow = statusGlowForApp(app);
  const glow = statusGlowPalette(statusGlow);
  return {
    id: app.slug,
    name: app.name,
    shortLabel: nodeLabel(app),
    tag: TAGS[app.slug] ?? app.tagline ?? "App",
    access: accessBadge(app),
    accent: ACCENTS[app.slug] ?? app.icon?.gradient?.[0] ?? "#6EC4FF",
    statusGlow,
    glowColor: glow.hex,
    summary: app.tagline || "",
  };
}

function applyStatusGlow(el, app) {
  if (!el || !app) return;
  const statusGlow = statusGlowForApp(app);
  const glow = statusGlowPalette(statusGlow);
  el.dataset.statusGlow = statusGlow;
  el.style.setProperty("--status-glow", glow.hex);
  el.style.setProperty("--status-glow-rgb", glow.rgb);
}

function setStatus(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function syncHits(targets, meta) {
  if (!hits) return;
  const ids = targets.map((t) => t.id).join("|");
  if (ids !== lastTargetsKey) {
    lastTargetsKey = ids;
    const existing = new Map(
      [...hits.children].map((el) => [el.dataset.targetId, el])
    );
    const wanted = new Set(targets.map((t) => t.id));
    for (const [id, el] of existing) {
      if (!wanted.has(id)) el.remove();
    }
    for (const tgt of targets) {
      if (existing.has(tgt.id)) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "launcher-hit";
      btn.dataset.targetId = tgt.id;
      if (tgt.id === "__launch__") {
        btn.classList.add("launcher-hit-launch");
        btn.setAttribute("aria-label", "Launch");
        btn.textContent = "LAUNCH";
      } else if (tgt.id === "__center_dot__") {
        btn.classList.add("launcher-hit-center");
        btn.setAttribute("aria-label", "Replay galaxy");
      } else {
        const app = appBySlug.get(tgt.id);
        btn.classList.add("launcher-hit-app");
        btn.dataset.slug = tgt.id;
        applyStatusGlow(btn, app);
        btn.setAttribute("aria-label", app?.name ?? tgt.id);
        const label = document.createElement("span");
        label.className = "launcher-hit-label";
        label.textContent = nodeLabel(app) || tgt.id;
        btn.appendChild(label);
      }
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        onHit(tgt.id);
      });
      hits.appendChild(btn);
    }
  }

  const targetsById = new Map(targets.map((t) => [t.id, t]));
  const buttons = hits.querySelectorAll(".launcher-hit");
  buttons.forEach((btn) => {
    const tgt = targetsById.get(btn.dataset.targetId);
    if (!tgt) return;
    const size = Math.max(44, tgt.r * 2);
    btn.style.left = `${tgt.x}px`;
    btn.style.top = `${tgt.y}px`;
    btn.style.width = `${size}px`;
    btn.style.height = `${size}px`;
    btn.hidden = meta.phase === "imploding" || meta.phase === "burst";

    if (btn.classList.contains("launcher-hit-app")) {
      const app = appBySlug.get(btn.dataset.targetId);
      applyStatusGlow(btn, app);
      btn.classList.toggle("is-selected", meta.focusedId === btn.dataset.targetId);
    }

    const label = btn.querySelector(".launcher-hit-label");
    if (label && meta.w) {
      const maxW = Math.min(meta.w - 16, meta.w <= 430 ? 108 : 140);
      label.style.maxWidth = `${maxW}px`;
      const half = label.offsetWidth / 2;
      let shift = 0;
      if (tgt.x - half < 8) shift = 8 + half - tgt.x;
      else if (tgt.x + half > meta.w - 8) shift = meta.w - 8 - half - tgt.x;
      label.style.transform = `translateX(calc(-50% + ${shift}px))`;
      label.style.opacity = tgt.dimmed ? "0.35" : "1";
      label.style.visibility = tgt.hideLabel ? "hidden" : "visible";
    }
  });

  const inert = Boolean(meta.focusedId);
  if (hits.inert !== inert) hits.inert = inert;

  if (replayBtn) {
    replayBtn.hidden = meta.phase !== "bloom" || Boolean(meta.focusedId);
  }
}

function hideDetail() {
  if (!detail) return;
  detail.hidden = true;
  detail.innerHTML = "";
}

function closeDetail() {
  if (!launcher?.getFocusedId()) return;
  const previous = launcher.getFocusedId();
  launcher.exitFocus();
  hideDetail();
  hits.inert = false;
  setBackgroundInert(false);
  setStatus("App returned to orbit. Tap any node or the center black hole.");
  const node = [...hits.querySelectorAll(".launcher-hit-app")].find(
    (el) => el.dataset.slug === previous
  );
  node?.focus({ preventScroll: true });
  // A backdrop click can move focus to the body after this handler finishes.
  requestAnimationFrame(() => {
    if (
      launcher.getPhase() === "bloom" &&
      !launcher.getFocusedId() &&
      !passwordModalIsOpen() &&
      (document.activeElement === document.body || !document.activeElement)
    ) {
      node?.focus({ preventScroll: true });
    }
  });
}

function setBackgroundInert(value) {
  const chrome = document.querySelector(".launcher-chrome");
  if (chrome) chrome.inert = value;
}

function showDetail(app) {
  if (!detail || !app) return;
  const launcherApp = toLauncherApp(app);
  detail.hidden = false;

  const panel = document.createElement("div");
  panel.className = "detail-card-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "detail-title");
  panel.style.setProperty("--accent", launcherApp.accent);
  panel.dataset.statusGlow = launcherApp.statusGlow;
  panel.style.setProperty("--status-glow", launcherApp.glowColor);
  panel.style.setProperty(
    "--status-glow-rgb",
    statusGlowPalette(launcherApp.statusGlow).rgb
  );

  const top = document.createElement("div");
  top.className = "detail-card-top";
  const tag = document.createElement("div");
  tag.className = "detail-card-tag";
  const dot = document.createElement("span");
  dot.className = "detail-card-dot";
  dot.setAttribute("aria-hidden", "true");
  const tagText = document.createElement("span");
  tagText.textContent = launcherApp.tag.toUpperCase();
  tag.append(dot, tagText);

  const access = document.createElement("span");
  access.className = `detail-card-access ${launcherApp.access === "Public" ? "public" : ""}`;
  access.textContent = launcherApp.access.toUpperCase();
  top.append(tag, access);

  const title = document.createElement("h2");
  title.id = "detail-title";
  title.className = "detail-card-name";
  title.textContent = app.name;

  const summary = document.createElement("p");
  summary.id = "detail-description";
  summary.className = "detail-card-summary";
  summary.textContent = launcherApp.summary;
  panel.setAttribute("aria-describedby", "detail-description");

  const actions = document.createElement("div");
  actions.className = "detail-card-actions";

  const launch = document.createElement("button");
  launch.type = "button";
  launch.className = "btn";
  launch.dataset.action = "launch";
  launch.textContent = "Launch";
  launch.addEventListener("click", () => launchApp(app));
  actions.appendChild(launch);

  if (app.spec) {
    const spec = document.createElement("a");
    spec.className = "btn ghost";
    spec.dataset.action = "spec";
    spec.href = specPath(app.slug);
    spec.textContent = "See Spec";
    actions.appendChild(spec);
  }

  const exit = document.createElement("button");
  exit.type = "button";
  exit.className = "btn ghost";
  exit.dataset.action = "exit";
  exit.textContent = "Exit";
  exit.addEventListener("click", closeDetail);
  actions.appendChild(exit);

  panel.append(top, title, summary, actions);
  detail.replaceChildren(panel);
  setBackgroundInert(true);
  if (!passwordModalIsOpen()) launch.focus({ preventScroll: true });
}

async function launchApp(app) {
  const dest = await resolveAppDestination(app);
  if (dest.action === "password") {
    openPasswordModal(app);
    return;
  }
  window.location.href = dest.url;
}

function onHit(targetId) {
  if (!launcher) return;
  const phase = launcher.getPhase();

  if (targetId === "__launch__" || phase === "galaxy") {
    setStatus("Collapsing galaxy into singularity...");
    launcher.launch();
    return;
  }

  if (phase !== "bloom") return;

  if (launcher.getFocusedId()) {
    closeDetail();
    return;
  }

  if (targetId === "__center_dot__") {
    hideDetail();
    launcher.resetToGalaxy();
    setStatus("Tap LAUNCH on the black hole to implode the galaxy.");
    return;
  }

  const app = appBySlug.get(targetId);
  if (!app) return;
  setStatus(`Pulling ${app.name} to center...`);
  launcher.selectApp(targetId);
}

function onPhaseChange(phase) {
  if (root) {
    root.dataset.phase = phase;
    if (phase !== "bloom") delete root.dataset.orbit;
  }
  if (phase === "galaxy") {
    hideDetail();
    setStatus("Tap LAUNCH on the black hole to implode the galaxy.");
  } else if (phase === "imploding") {
    hideDetail();
    setStatus("Collapsing galaxy into singularity...");
  } else if (phase === "burst") {
    setStatus("Supernova…");
  } else if (phase === "bloom") {
    setStatus("Tap any orbiting app node to pull it to center, or tap the small black hole to replay.");
  }
}

function onCardReady(appId, ready) {
  if (!ready || !appId) {
    hideDetail();
    return;
  }
  const app = appBySlug.get(appId);
  if (!app) return;
  showDetail(app);
  setStatus(`${app.name} expanded — Launch or Exit.`);
}

function onCanvasPointer(e) {
  if (!launcher) return;
  const { x, y } = launcher.pointerToLocal(e.clientX, e.clientY);
  launcher.addRipple(x, y);

  // Prefer HTML hit buttons; canvas click is a fallback for the black hole area.
  const phase = launcher.getPhase();
  if (phase === "galaxy") {
    onHit("__launch__");
    return;
  }
  if (phase === "bloom" && launcher.getFocusedId() && detail && !detail.hidden) {
    if (e.target === canvas) closeDetail();
  }
}

function onKeydown(e) {
  if (passwordModalIsOpen()) return;
  if (e.key === "Escape" && launcher?.getFocusedId()) {
    e.preventDefault();
    closeDetail();
    return;
  }
  if (e.key === "Tab" && detail && !detail.hidden) {
    const nodes = [...detail.querySelectorAll('a[href], button:not([disabled])')];
    if (!nodes.length) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && (document.activeElement === first || !detail.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !detail.contains(document.activeElement))) {
      e.preventDefault();
      first.focus();
    }
  }
}

try {
  appsCache = await loadRegistry();
  for (const app of appsCache) {
    appBySlug.set(app.slug, app);
  }

  if (!canvas || !root) {
    throw new Error("Launcher mount missing");
  }

  const reduced = prefersReducedMotion();
  const { app: slug, next, error } = launchParams();
  const deepLinkApp = slug ? findApp(appsCache, slug) : null;
  const wrongPassword = error === "wrong-password";
  const skipGalaxy = Boolean(slug) || wrongPassword || reduced;

  launcher = createNebulaLauncher(canvas, {
    reducedMotion: reduced,
    onPhaseChange,
    onOrbitReady: () => {
      if (root) root.dataset.orbit = "ready";
    },
    onTargets: syncHits,
    onCardReady,
  });
  launcher.setApps(appsCache.map(toLauncherApp));

  if (skipGalaxy) {
    launcher.skipToBloom();
  }

  launcher.start();
  canvas.addEventListener("pointerdown", onCanvasPointer);
  replayBtn?.addEventListener("click", () => {
    hideDetail();
    setBackgroundInert(false);
    launcher?.resetToGalaxy();
    setStatus("Tap LAUNCH on the black hole to implode the galaxy.");
  });

  document.querySelector(".skip")?.addEventListener("click", (e) => {
    e.preventDefault();
    if (launcher.getPhase() === "galaxy") launcher.skipToBloom();
    const focusFirst = () => {
      const first = hits.querySelector(".launcher-hit-app");
      if (first) first.focus({ preventScroll: true });
      else requestAnimationFrame(focusFirst);
    };
    requestAnimationFrame(focusFirst);
  });
  document.addEventListener("keydown", onKeydown);

  // Backdrop click on detail overlay exits (panel itself stops propagation)
  detail?.addEventListener("click", (e) => {
    if (e.target === detail) closeDetail();
  });

  if (wrongPassword && deepLinkApp?.access === "password") {
    const banner = renderWrongPasswordBanner(root, deepLinkApp);
    banner?.classList.add("launcher-warning");
  }

  if (deepLinkApp?.access === "password") {
    openPasswordModal(deepLinkApp, { next });
  } else if (deepLinkApp) {
    launcher.selectApp(deepLinkApp.slug);
  }

  // Consume deep-link params once so Home Screen bookmarks stay on `/`.
  clearLaunchSearch();

  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
} catch (err) {
  if (root) {
    root.innerHTML = `<p class="error launcher-error">Could not load the app library.</p>`;
  }
  console.error(err);
}
