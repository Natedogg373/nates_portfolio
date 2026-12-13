import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PROBE_TIMEOUT_MS,
  probeReachable,
  resolveAppDestination,
  specPath,
} from "../public/js/gate.js";

const house = {
  name: "House Tracker",
  slug: "house-tracker",
  access: "shared",
  hosted: true,
  publicUrl: "https://projectserver.tail6f8e33.ts.net",
  privateUrl: "https://projectserver.tail6f8e33.ts.net",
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

test("shared apps open the public URL without probing", async () => {
  let probed = false;
  const dest = await resolveAppDestination(house, {
    probe: async () => {
      probed = true;
      return false;
    },
  });
  assert.equal(probed, false);
  assert.deepEqual(dest, {
    action: "open",
    url: house.publicUrl,
    reason: "shared",
  });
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
