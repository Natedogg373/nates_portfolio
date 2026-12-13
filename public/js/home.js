import { loadRegistry } from "./registry.js";
import { resolveAppDestination } from "./gate.js";

const grid = document.getElementById("app-grid");

function iconStyle(icon) {
  const [a, b] = icon?.gradient ?? ["#5e5ce6", "#64d2ff"];
  return `background: linear-gradient(145deg, ${a}, ${b});`;
}

function statusLabel(app) {
  if (app.access === "shared" && app.publicUrl) return "Shared";
  if (app.access === "private" && app.hosted && app.privateUrl) return "Private";
  return "Spec";
}

function render(apps) {
  grid.innerHTML = "";
  for (const app of apps) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "app-tile";
    tile.dataset.slug = app.slug;
    tile.setAttribute("aria-label", `${app.name}. ${app.tagline}`);
    const live = (app.access === "shared" && app.publicUrl) || (app.hosted && app.privateUrl);
    tile.innerHTML = `
      <span class="icon ${app.hosted ? "" : "muted"}" style="${iconStyle(app.icon)}">
        ${app.icon?.emoji ?? "◼"}
        <span class="badge ${live ? "live" : ""}" aria-hidden="true"></span>
      </span>
      <span class="app-label">${app.name}</span>
      <span class="tile-status">${statusLabel(app)}</span>
    `;
    tile.addEventListener("click", () => onTap(app, tile));

    const wrap = document.createElement("div");
    wrap.style.minWidth = "0";
    wrap.style.width = "100%";
    wrap.style.display = "flex";
    wrap.style.flexDirection = "column";
    wrap.style.alignItems = "center";
    wrap.style.gap = "6px";
    wrap.appendChild(tile);

    const about = document.createElement("a");
    about.className = "app-sub";
    about.href = `/apps/${app.slug}/`;
    about.textContent = "About this app";
    wrap.appendChild(about);

    grid.appendChild(wrap);
  }
}

async function onTap(app, tile) {
  tile.classList.add("checking");
  try {
    const dest = await resolveAppDestination(app);
    if (dest.action === "open") {
      window.location.href = dest.url;
      return;
    }
    window.location.href = dest.url;
  } finally {
    tile.classList.remove("checking");
  }
}

try {
  const apps = await loadRegistry();
  render(apps);
} catch (err) {
  grid.innerHTML = `<p class="error">Could not load the app library.</p>`;
  console.error(err);
}
