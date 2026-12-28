import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PROBE_TIMEOUT_MS,
  probeReachable,
  resolveAppDestination,
  specPath,
} from "../public/js/gate.js";
import {
  isWrongPasswordError,
  launchParams,
  clearLaunchSearch,
  passwordFormConfig,
} from "../public/js/password-modal.js";

const house = {
  name: "House Tracker",
  slug: "house-tracker",
  access: "password",
  hosted: true,
  loginUrl: "https://projectserver.tail6f8e33.ts.net/auth/login",
  publicUrl: "https://projectserver.tail6f8e33.ts.net",
};

const fitness = {
  name: "Fitness Tracker",
  slug: "health-data",
  access: "password",
  hosted: true,
  loginUrl: "https://projectserver.tail6f8e33.ts.net:8443/auth/login",
  publicUrl: "https://projectserver.tail6f8e33.ts.net:8443",
};

const tripPlanner = {
  name: "Trip Planner",
  slug: "trip-planner",
  access: "password",
  hosted: true,
  loginUrl: "https://projectserver.tail6f8e33.ts.net:10000/auth/login",
  publicUrl: "https://projectserver.tail6f8e33.ts.net:10000",
};

const sharedApp = {
  slug: "public-app",
  access: "shared",
  publicUrl: "https://example.com/app",
};

const spanishGuides = {
  slug: "spanish-study-guides",
  access: "shared",
  hosted: true,
  publicUrl: "/spanish-study-guides/",
};

const towerConquest = {
  name: "Tower and Dungeon Conquest",
  slug: "tower-and-dungeon-conquest",
  access: "shared",
  hosted: true,
  publicUrl: "https://projectserver.tail6f8e33.ts.net:8446",
};

const privateLive = {
  slug: "secret-app",
  access: "private",
  hosted: true,
  privateUrl: "https://secret.tailnet.example/",
};

const specOnly = {
  slug: "flash-card",
  access: "private",
  hosted: false,
};

test("password apps open the modal action without probing", async () => {
  let probed = false;
  const dest = await resolveAppDestination(house, {
    probe: async () => {
      probed = true;
      return false;
    },
  });
  assert.equal(probed, false);
  assert.deepEqual(dest, {
    action: "password",
    url: house.loginUrl,
    reason: "password",
  });
});

test("shared apps open the public URL without probing", async () => {
  let probed = false;
  const dest = await resolveAppDestination(sharedApp, {
    probe: async () => {
      probed = true;
      return false;
    },
  });
  assert.equal(probed, false);
  assert.deepEqual(dest, {
    action: "open",
    url: sharedApp.publicUrl,
    reason: "shared",
  });
});

test("Spanish Study Guides shared card opens the static public path", async () => {
  let probed = false;
  const dest = await resolveAppDestination(spanishGuides, {
    probe: async () => {
      probed = true;
      return false;
    },
  });
  assert.equal(probed, false);
  assert.deepEqual(dest, {
    action: "open",
    url: "/spanish-study-guides/",
    reason: "shared",
  });
});

test("Tower and Dungeon Conquest shared card opens the live URL without probing", async () => {
  let probed = false;
  const dest = await resolveAppDestination(towerConquest, {
    probe: async () => {
      probed = true;
      return false;
    },
  });
  assert.equal(probed, false);
  assert.deepEqual(dest, {
    action: "open",
    url: "https://projectserver.tail6f8e33.ts.net:8446",
    reason: "shared",
  });
});

test("password form is a native POST of password and optional next", () => {
  const withNext = passwordFormConfig(house, { next: "/map" });
  assert.equal(withNext.method, "post");
  assert.equal(withNext.action, house.loginUrl);
  assert.equal(withNext.fields.password, true);
  assert.equal(withNext.fields.next, "/map");

  const without = passwordFormConfig(house, {});
  assert.equal(without.fields.next, null);
});

test("password form config is per-app (health-data uses its own loginUrl)", () => {
  const cfg = passwordFormConfig(fitness, { next: "/recovery" });
  assert.equal(cfg.method, "post");
  assert.equal(cfg.action, fitness.loginUrl);
  assert.equal(cfg.specHref, "/apps/health-data");
  assert.equal(cfg.fields.next, "/recovery");
});

test("password apps resolve independently without probing", async () => {
  let probed = false;
  const dest = await resolveAppDestination(fitness, {
    probe: async () => {
      probed = true;
      return false;
    },
  });
  assert.equal(probed, false);
  assert.deepEqual(dest, {
    action: "password",
    url: fitness.loginUrl,
    reason: "password",
  });
});

test("password form config is per-app (trip-planner uses its own loginUrl)", () => {
  const cfg = passwordFormConfig(tripPlanner, { next: "/trips" });
  assert.equal(cfg.method, "post");
  assert.equal(cfg.action, tripPlanner.loginUrl);
  assert.equal(cfg.specHref, "/apps/trip-planner");
  assert.equal(cfg.fields.next, "/trips");
});

test("trip-planner resolves to password modal without probing", async () => {
  let probed = false;
  const dest = await resolveAppDestination(tripPlanner, {
    probe: async () => {
      probed = true;
      return false;
    },
  });
  assert.equal(probed, false);
  assert.deepEqual(dest, {
    action: "password",
    url: tripPlanner.loginUrl,
    reason: "password",
  });
});

test("launchParams and wrong-password error flag", () => {
  assert.deepEqual(launchParams("?app=house-tracker&next=/rankings"), {
    app: "house-tracker",
    next: "/rankings",
    error: null,
  });
  assert.deepEqual(launchParams("?app=health-data&next=/"), {
    app: "health-data",
    next: "/",
    error: null,
  });
  assert.deepEqual(launchParams("?app=trip-planner&next=/"), {
    app: "trip-planner",
    next: "/",
    error: null,
  });
  assert.equal(isWrongPasswordError("?error=wrong-password"), true);
  assert.equal(isWrongPasswordError("?error=nope"), false);
});

test("clearLaunchSearch strips app/next/error and keeps other params", () => {
  const calls = [];
  const locationLike = {
    pathname: "/",
    search: "?app=house-tracker&next=/map&error=wrong-password&utm=keep",
    hash: "",
  };
  const historyLike = {
    state: null,
    replaceState(state, _title, url) {
      calls.push({ state, url });
      const q = url.indexOf("?");
      const h = url.indexOf("#");
      locationLike.pathname = url.slice(0, q === -1 ? (h === -1 ? url.length : h) : q);
      locationLike.search = q === -1 ? "" : url.slice(q, h === -1 ? undefined : h);
      locationLike.hash = h === -1 ? "" : url.slice(h);
    },
  };

  assert.equal(clearLaunchSearch(locationLike, historyLike), true);
  assert.deepEqual(calls, [{ state: null, url: "/?utm=keep" }]);
  assert.equal(clearLaunchSearch(locationLike, historyLike), false);

  locationLike.search = "?app=house-tracker&next=/map";
  assert.equal(clearLaunchSearch(locationLike, historyLike), true);
  assert.equal(calls.at(-1).url, "/");
});

test("private hosted app opens when the origin is reachable", async () => {
  const dest = await resolveAppDestination(privateLive, {
    probe: async (url) => {
      assert.equal(url, "https://secret.tailnet.example");
      return true;
    },
  });
  assert.deepEqual(dest, {
    action: "open",
    url: privateLive.privateUrl,
    reason: "reachable",
  });
});

test("private hosted app falls back to the spec page when unreachable", async () => {
  const dest = await resolveAppDestination(privateLive, {
    probe: async () => false,
  });
  assert.deepEqual(dest, {
    action: "spec",
    url: specPath("secret-app"),
    reason: "unreachable",
  });
});

test("private apps that are not hosted go to the spec page", async () => {
  const dest = await resolveAppDestination(specOnly, {
    probe: async () => {
      throw new Error("should not probe");
    },
  });
  assert.deepEqual(dest, {
    action: "spec",
    url: specPath("flash-card"),
    reason: "not-hosted",
  });
});

test("probeReachable is true when fetch resolves (opaque / no-cors success)", async () => {
  const ok = await probeReachable("https://app.example", {
    fetchImpl: async () => ({ type: "opaque" }),
  });
  assert.equal(ok, true);
});

test("probeReachable is false when fetch rejects (network error)", async () => {
  const ok = await probeReachable("https://app.example", {
    fetchImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  assert.equal(ok, false);
});

test("probeReachable treats AbortError / timeout as unreachable", async () => {
  const ok = await probeReachable("https://slow.example", {
    timeoutMs: 40,
    fetchImpl: (url, init) =>
      new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      }),
  });
  assert.equal(ok, false);
});

test("DEFAULT_PROBE_TIMEOUT_MS is a short client timeout", () => {
  assert.ok(DEFAULT_PROBE_TIMEOUT_MS <= 3000);
  assert.ok(DEFAULT_PROBE_TIMEOUT_MS >= 500);
});
