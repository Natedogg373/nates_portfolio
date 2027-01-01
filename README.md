# Nate Smith — app library

A black-hole → nebula bloom launcher home page for Nate’s apps. Static files only: nginx (or any static host) serves HTML, CSS, JS, and `apps.json`. There is no application backend.

## Local

```bash
npm install
npm test          # unit tests + Playwright overflow checks
npm start         # http://127.0.0.1:8080
```

`npm start` writes `dist/` (Coolify/nginx) and also works against `public/` (Cloudflare Pages). Source of truth for the UI is `public/` plus `public/data/apps.json`.

## App registry

All library icons come from **`public/data/apps.json`**. Adding an app is one object in the `apps` array, then rebuild.

| Field | Purpose |
| --- | --- |
| `name`, `slug` | Label and URL `/apps/<slug>/` |
| `shortLabel` | Optional compact label on orbiting bloom nodes (detail card still uses `name`) |
| `icon.emoji`, `icon.gradient` | Spec-page icon |
| `tagline` | Short line on the expanded launcher card |
| `access` | `password`, `shared`, or `private` (see below) |
| `hosted` | `true` when an app URL exists |
| `loginUrl` | Password apps: form POST target (e.g. `https://host/auth/login`) |
| `publicUrl` | Shared apps: the URL the icon opens |
| `privateUrl` | Private apps: Tailscale origin to probe and open |
| `repoUrl` | Optional GitHub link on the spec page |
| `spec` | `description`, `features`, `screenshots`, `techStack`, `architecture` |

On the home launcher, tap **LAUNCH** on the black hole to bloom the apps, then tap a node for **Launch** / **See Spec** / **Exit**. Spec pages stay at `/apps/<slug>/`.

Bloom nodes glow from `hosted` and `access` so new apps pick up the right color automatically:

- **Yellow** (`#facc15`) when `hosted` is false
- **Green** (`#22c55e`) when hosted and `access` is `shared` or `public`
- **Red** (`#ef4444`) when hosted and `access` is `password` or `private`

### Access modes

**`password`** — tapping the icon opens a modal on this site: labeled password field, **Submit**, and **See spec**. Submit is a normal top-level HTML form (`method="post"`, no `fetch`) to `loginUrl` with field `password`, plus `next` when provided. The **app** checks the password and sets its own cookie. This portfolio never checks or stores the password.

Password apps share one modal implementation keyed by slug (`?app=<slug>&next=<path>`). Current entries:

- **House Tracker** — `loginUrl`: `https://projectserver.tail6f8e33.ts.net/auth/login`
- **Fitness Tracker** (`health-data`) — `loginUrl`: `https://projectserver.tail6f8e33.ts.net:8443/auth/login`
- **Trip Planner** (`trip-planner`) — `loginUrl`: `https://projectserver.tail6f8e33.ts.net:10000/auth/login`

Wrong password: the app redirects to `/apps/<slug>?error=wrong-password`. The spec page shows a banner and **Try again** reopens the modal for that app. Unauthenticated visitors should be sent to `/?app=<slug>&next=<path>`; the home page auto-opens the modal, posts to that app’s `loginUrl`, and links **See spec** to `/apps/<slug>/`.

**`shared`** — the live app has its own public URL, typically behind a login such as Cloudflare Access (email one-time codes for an allowlist), Tailscale Funnel, or an open Tailscale IP with no password wall. Tapping the icon **opens `publicUrl` directly**. This site does not probe the network. Shared hosted entries (for example Spanish Study Guides and Tower and Dungeon Conquest) glow green.

**`private`** — the app is only on Nate’s Tailscale network. Tapping the icon runs a **short-timeout `fetch` in the browser** against the app origin (`mode: 'no-cors'` so missing CORS headers still count as reachable). If the fetch succeeds, the browser opens `privateUrl`. If it fails or times out (~1.8s), the visitor is sent to `/apps/<slug>/`. Tailscale still enforces access; this check only chooses the next URL. No secrets are stored in the site.

Private apps with `hosted: false` skip the probe and go straight to the spec page (“not hosted yet”).

The probe lives in `public/js/gate.js` (`probeReachable`, `resolveAppDestination`) and is covered by `test/gate.test.js` with mocked reachable, unreachable, and timeout servers.

## Coolify

The `Dockerfile` is a two-stage build: Node writes `dist/`, then **nginx:alpine** serves it on **port 80**.

1. In Coolify, create an application from this Git repo.
2. Build pack: **Dockerfile** (not Nixpacks/Railpack unless you point it at the same file).
3. Port: **80**.
4. No environment variables are required.
5. Deploy. Health check hits `/`.

To change an app later, edit `public/data/apps.json` and push; Coolify rebuilds the static tree.

### Cloudflare Pages

The Git-connected project **nates-portfolio** (`https://nates-portfolio.pages.dev`) publishes **`public/`** as the site root. That is set in-repo by `wrangler.toml`:

```toml
pages_build_output_dir = "public"
```

No build command is required. Each app has a committed `public/apps/<slug>/index.html`, so Pages serves `/apps/<slug>` (redirecting to the trailing slash and keeping the query string) and `/apps/<slug>/` as the spec page. `public/_redirects` only maps `/apps.json` to `/data/apps.json`. Run `npm run build` after adding an app so those spec files are written.

## Tests

- `test/gate.test.js` — Node’s test runner; mocked fetch plus password form config.
- `test/overflow.spec.js` — Playwright loads every route at **320, 375, 390, 430, and 1280px** (Chromium + mobile WebKit) and fails if `documentElement.scrollWidth` exceeds the viewport, listing offending elements.
- `test/password-modal.spec.js` — modal, `?app=` auto-open, wrong-password banner, focus trap, Esc.

```bash
npx playwright install chromium webkit
npm test
npm run test:overflow   # overflow suite only
```
