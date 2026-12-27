import { loadRegistry, findApp } from "./registry.js";
import { resolveAppDestination, specPath } from "./gate.js";
import {
  launchParams,
  openPasswordModal,
  passwordModalIsOpen,
} from "./password-modal.js";
import { createNebulaLauncher, prefersReducedMotion } from "./nebula-launcher.js";

const ACCENTS = {
  "house-tracker": "#38BDF8",
  "health-data": "#34D399",
  "trip-planner": "#A78BFA",
  "flash-card": "#F472B6",
  "spanish-study-guides": "#FBBF24",
  "sous-chef": "#FB923C",
  "financial-copilot": "#2DD4BF",
};

const TAGS = {
  "house-tracker": "DFW Homes",
  "health-data": "Training",
  "trip-planner": "Travel & PTO",
  "flash-card": "Vocab",
  "spanish-study-guides": "Public",
  "sous-chef": "Recipes",
  "financial-copilot": "Finance",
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

function toLauncherApp(app) {
  return {
    id: app.slug,
    name: app.name,
    tag: TAGS[app.slug] ?? app.tagline ?? "App",
    access: accessBadge(app),
    accent: ACCENTS[app.slug] ?? app.icon?.gradient?.[0] ?? "#6EC4FF",
    summary: app.tagline || "",
  };
}

function setStatus(msg) {
  if (statusEl) statusEl.textContent = msg;
}

function syncHits(targets, meta) {
  if (!hits) return;
  const key = `${meta.phase}|${meta.focusedId ?? ""}|${targets
    .map((t) => `${t.id}:${Math.round(t.x)}:${Math.round(t.y)}`)
    .join(",")}`;
  // Always update positions; rebuild buttons only when set changes.
  const ids = targets.map((t) => t.id).join("|");
  if (ids !== lastTargetsKey) {
    lastTargetsKey = ids;
    hits.innerHTML = "";
    for (const tgt of targets) {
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
        btn.setAttribute("aria-label", app?.name ?? tgt.id);
        // Visible accessible name for Playwright + screen readers
        const label = document.createElement("span");
        label.className = "launcher-hit-label";
        label.textContent = app?.name ?? tgt.id;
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

  const buttons = hits.querySelectorAll(".launcher-hit");
  buttons.forEach((btn, i) => {
    const tgt = targets[i];
    if (!tgt) return;
    const size = Math.max(44, tgt.r * 2);
    btn.style.left = `${tgt.x}px`;
    btn.style.top = `${tgt.y}px`;
    btn.style.width = `${size}px`;
    btn.style.height = `${size}px`;
    btn.hidden = meta.phase === "imploding" || meta.phase === "burst";

    const label = btn.querySelector(".launcher-hit-label");
    if (label && meta.w) {
      const maxW = Math.min(meta.w * 0.44, 118);
      const half = maxW / 2;
      let shift = 0;
      if (tgt.x - half < 6) shift = 6 + half - tgt.x;
      if (tgt.x + half > meta.w - 6) shift = meta.w - 6 - half - tgt.x;
      label.style.maxWidth = `${maxW}px`;
      label.style.transform = `translateX(calc(-50% + ${shift}px))`;
    }
  });

  if (replayBtn) {
    replayBtn.hidden = meta.phase !== "bloom" || Boolean(meta.focusedId);
  }
}

function hideDetail() {
  if (!detail) return;
  detail.hidden = true;
  detail.innerHTML = "";
}

function showDetail(app) {
  if (!detail || !app) return;
  const launcherApp = toLauncherApp(app);
  detail.hidden = false;
  detail.innerHTML = `
    <div class="detail-card-panel" role="dialog" aria-modal="true" aria-labelledby="detail-title" style="--accent:${launcherApp.accent}">
      <div class="detail-card-top">
        <div class="detail-card-tag">
          <span class="detail-card-dot" aria-hidden="true"></span>
          <span>${launcherApp.tag.toUpperCase()}</span>
        </div>
        <span class="detail-card-access ${launcherApp.access === "Public" ? "public" : ""}">${launcherApp.access.toUpperCase()}</span>
      </div>
      <h2 id="detail-title" class="detail-card-name">${app.name}</h2>
      <p class="detail-card-summary">${launcherApp.summary}</p>
      <div class="detail-card-actions">
        <button type="button" class="btn" data-action="launch">Launch</button>
        <a class="btn ghost" data-action="spec" href="${specPath(app.slug)}">See Spec</a>
        <button type="button" class="btn ghost" data-action="exit">Exit</button>
      </div>
    </div>
  `;

  detail.querySelector('[data-action="launch"]')?.addEventListener("click", () => launchApp(app));
  detail.querySelector('[data-action="exit"]')?.addEventListener("click", () => {
    launcher?.exitFocus();
    hideDetail();
    setStatus("App returned to orbit. Tap any node or the center black hole.");
  });
  detail.querySelector('[data-action="launch"]')?.focus();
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
    launcher.exitFocus();
    hideDetail();
    setStatus("App returned to orbit. Tap any node or the center black hole.");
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
    // Clicking backdrop (canvas) exits the card
    if (e.target === canvas) {
      launcher.exitFocus();
      hideDetail();
      setStatus("App returned to orbit. Tap any node or the center black hole.");
    }
  }
}

function onKeydown(e) {
  if (e.key !== "Escape") return;
  if (passwordModalIsOpen()) return;
  if (detail && !detail.hidden) {
    e.preventDefault();
    launcher?.exitFocus();
    hideDetail();
    setStatus("App returned to orbit. Tap any node or the center black hole.");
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
  const { app: slug, next } = launchParams();
  const deepLinkApp = slug ? findApp(appsCache, slug) : null;
  const skipGalaxy = Boolean(deepLinkApp) || reduced;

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
    launcher?.resetToGalaxy();
    setStatus("Tap LAUNCH on the black hole to implode the galaxy.");
  });
  document.addEventListener("keydown", onKeydown);

  // Backdrop click on detail overlay exits (panel itself stops propagation)
  detail?.addEventListener("click", (e) => {
    if (e.target === detail) {
      launcher?.exitFocus();
      hideDetail();
      setStatus("App returned to orbit. Tap any node or the center black hole.");
    }
  });

  if (deepLinkApp?.access === "password") {
    openPasswordModal(deepLinkApp, { next });
  }

  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
} catch (err) {
  if (root) {
    root.innerHTML = `<p class="error launcher-error">Could not load the app library.</p>`;
  }
  console.error(err);
}
