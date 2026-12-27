import { loadRegistry, findApp, slugFromPathname } from "./registry.js";
import {
  isWrongPasswordError,
  clearLaunchSearch,
  openPasswordModal,
  renderWrongPasswordBanner,
} from "./password-modal.js";

const root = document.getElementById("spec-root");

function iconStyle(icon) {
  const [a, b] = icon?.gradient ?? ["#5e5ce6", "#64d2ff"];
  return `background: linear-gradient(145deg, ${a}, ${b});`;
}

function iconMarkup(icon) {
  if (icon?.kind === "flashcard") {
    const mark = icon.mark ?? "Aa";
    return `<span class="icon-flashcard" aria-hidden="true"><span class="icon-flashcard-back"></span><span class="icon-flashcard-front">${mark}</span></span>`;
  }
  return icon?.emoji ?? "◼";
}

function accessChip(app) {
  if (app.access === "password") {
    return `<span class="chip shared">Password</span>`;
  }
  if (app.access === "shared") {
    return `<span class="chip shared">Shared access</span>`;
  }
  if (app.hosted && app.privateUrl) {
    return `<span class="chip">Private · Tailscale</span>`;
  }
  return `<span class="chip">Not hosted yet</span>`;
}

function openButtons(app) {
  const bits = [];
  if (app.access === "password" && app.loginUrl) {
    bits.push(`<button class="btn" type="button" id="open-password">Open app</button>`);
  } else if (app.access === "shared" && app.publicUrl) {
    bits.push(`<a class="btn" href="${app.publicUrl}" rel="noopener">Open app</a>`);
  } else if (app.access === "private" && app.hosted && app.privateUrl) {
    bits.push(
      `<button class="btn" type="button" id="try-open">Try opening on Tailscale</button>`
    );
  }
  if (app.repoUrl) {
    bits.push(`<a class="btn ghost" href="${app.repoUrl}" rel="noopener">Source on GitHub</a>`);
  }
  return bits.join("");
}

function renderApp(app) {
  const spec = app.spec ?? {};
  const features = (spec.features ?? [])
    .map(
      (f) =>
        `<li><strong>${f.title}</strong>${f.body ?? ""}</li>`
    )
    .join("");
  const shots = (spec.screenshots ?? [])
    .map((s) => {
      const img = s.src
        ? `<img src="${s.src}" alt="${s.name}">`
        : `<div class="screen-fallback">${s.name}</div>`;
      return `<figure class="screen">${img}<figcaption><strong>${s.name}.</strong> ${s.caption ?? s.body ?? ""}</figcaption></figure>`;
    })
    .join("");
  const stack = (spec.techStack ?? []).map((t) => `<li>${t}</li>`).join("");

  document.title = `${app.name} · Nate Smith`;

  root.innerHTML = `
    <div class="spec-hero">
      <div class="icon" style="${iconStyle(app.icon)}">${iconMarkup(app.icon)}</div>
      <div>
        <h1>${app.name}</h1>
        <p class="tagline">${app.tagline ?? ""}</p>
        <div class="status-row">
          ${accessChip(app)}
          ${app.hosted ? `<span class="chip live">Hosted</span>` : `<span class="chip">Spec only</span>`}
        </div>
        <div class="actions">${openButtons(app)}</div>
      </div>
    </div>
    <div class="prose">${(spec.description ?? "").split(/\n\n/).map((p) => `<p>${p}</p>`).join("")}</div>
    <section class="section">
      <h2>Features</h2>
      <ul class="feature-list">${features}</ul>
    </section>
    <section class="section">
      <h2>Screens</h2>
      <div class="screens">${shots}</div>
    </section>
    <section class="section">
      <h2>Tech stack</h2>
      <ul class="stack-list">${stack}</ul>
    </section>
    <section class="section">
      <h2>Architecture</h2>
      <pre class="arch">${spec.architecture ?? ""}</pre>
    </section>
  `;

  if (isWrongPasswordError(window.location.search)) {
    renderWrongPasswordBanner(root, app);
  }
  clearLaunchSearch();

  document.getElementById("open-password")?.addEventListener("click", () => {
    openPasswordModal(app);
  });

  const tryOpen = document.getElementById("try-open");
  if (tryOpen) {
    tryOpen.addEventListener("click", async () => {
      const { resolveAppDestination } = await import("./gate.js");
      tryOpen.disabled = true;
      tryOpen.textContent = "Checking…";
      const dest = await resolveAppDestination(app);
      if (dest.action === "open") {
        window.location.href = dest.url;
      } else {
        tryOpen.textContent = "Not reachable from here";
      }
    });
  }
}

try {
  const slug = slugFromPathname(window.location.pathname);
  const apps = await loadRegistry();
  const app = findApp(apps, slug);
  if (!app) {
    root.innerHTML = `<p class="error">No spec for “${slug ?? "unknown"}”.</p>`;
  } else {
    renderApp(app);
  }
} catch (err) {
  root.innerHTML = `<p class="error">Could not load this spec.</p>`;
  console.error(err);
}
