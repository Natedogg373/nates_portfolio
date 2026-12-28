/**
 * Black Hole → Nebula Bloom canvas engine.
 * Visual-only; hit targets are synced for accessible HTML overlays.
 */

import { statusGlowPalette, statusGlowRgba } from "./status-glow.js";

/** @typedef {"galaxy" | "imploding" | "burst" | "bloom"} Phase */

/**
 * @typedef {object} LauncherApp
 * @property {string} id
 * @property {string} name
 * @property {string} tag
 * @property {"Private" | "Public"} access
 * @property {string} accent
 * @property {"green"|"red"|"yellow"} [statusGlow]
 * @property {string} [glowColor]
 * @property {string} summary
 */

/**
 * @typedef {object} HitTarget
 * @property {string} id
 * @property {number} x
 * @property {number} y
 * @property {number} r
 */

/**
 * @typedef {object} NebulaLauncher
 * @property {() => void} start
 * @property {() => void} destroy
 * @property {() => Phase} getPhase
 * @property {(apps: LauncherApp[]) => void} setApps
 * @property {() => void} launch
 * @property {() => void} resetToGalaxy
 * @property {(appId: string) => void} selectApp
 * @property {() => void} exitFocus
 * @property {() => void} skipToBloom
 * @property {() => string | null} getFocusedId
 * @property {() => boolean} isCardReady
 */

const IMPLODE_DUR = 0.82;
const BURST_DUR = 0.3;

function createGalaxyStars(count) {
  const palette = ["#F8FAFC", "#E0F2FE", "#93C5FD", "#C4B5FD", "#FDE68A", "#F9A8D4"];
  const stars = [];
  const arms = 4;
  for (let i = 0; i < count; i += 1) {
    const s1 = ((i * 2654435761) >>> 0) / 4294967295;
    const s2 = (((i + 17) * 1597334677) >>> 0) / 4294967295;
    const s3 = (((i + 53) * 2246822519) >>> 0) / 4294967295;
    const arm = i % arms;
    const dist = 0.14 + Math.pow(s1, 0.72) * 0.95;
    const spiralTwist = dist * 3.8;
    const scatter = (s2 - 0.5) * (0.32 + dist * 0.55);
    const armAngle = (arm / arms) * Math.PI * 2;
    stars.push({
      baseRadius: dist,
      baseAngle: armAngle + spiralTwist + scatter,
      size: 0.7 + s3 * 1.9,
      color: palette[Math.floor(s3 * palette.length) % palette.length],
      speed: 0.16 + (1 - Math.min(dist, 1)) * 0.32,
      twinkle: s2 * Math.PI * 2,
    });
  }
  return stars;
}

const GALAXY_STARS = createGalaxyStars(420);

const NEBULA_CLOUDS = [
  { x: 0.2, y: 0.24, r: 0.54, color: "rgba(99, 102, 241, 0.32)", driftX: 0.03, driftY: 0.02, phase: 0.2 },
  { x: 0.8, y: 0.28, r: 0.48, color: "rgba(236, 72, 153, 0.25)", driftX: -0.025, driftY: 0.02, phase: 1.5 },
  { x: 0.52, y: 0.62, r: 0.58, color: "rgba(14, 165, 233, 0.25)", driftX: 0.02, driftY: -0.025, phase: 2.8 },
  { x: 0.22, y: 0.78, r: 0.46, color: "rgba(139, 92, 246, 0.28)", driftX: 0.025, driftY: -0.015, phase: 4.1 },
  { x: 0.82, y: 0.74, r: 0.44, color: "rgba(45, 212, 191, 0.22)", driftX: -0.02, driftY: -0.02, phase: 5.3 },
];

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   onPhaseChange?: (phase: Phase) => void,
 *   onOrbitReady?: () => void,
 *   onTargets?: (targets: HitTarget[], meta: { w: number, h: number, phase: Phase, focusedId: string | null, cardReady: boolean, bp: number }) => void,
 *   onCardReady?: (appId: string | null, ready: boolean) => void,
 *   reducedMotion?: boolean,
 * }} [opts]
 * @returns {NebulaLauncher}
 */
export function createNebulaLauncher(canvas, opts = {}) {
  const ctx = canvas.getContext("2d");
  let apps = [];
  let rafId = 0;
  let running = false;
  let lastTime = 0;

  /** @type {Phase} */
  let phase = "galaxy";
  let phaseElapsed = 0;
  let bloomProgress = 0;
  /** @type {string | null} */
  let focusedId = null;
  let focusProgress = 0;
  let cardReady = false;
  let cardTimer = null;
  let orbitAngleOffset = 0;
  let orbitReady = false;
  let returningId = null;
  let returnProgress = 0;
  /** @type {{ x: number, y: number, age: number } | null} */
  let ripple = null;
  const reduced = opts.reducedMotion ?? prefersReducedMotion();

  function emitPhase() {
    opts.onPhaseChange?.(phase);
  }

  function clearCardTimer() {
    if (cardTimer != null) {
      window.clearTimeout(cardTimer);
      cardTimer = null;
    }
  }

  function setCardReady(ready) {
    cardReady = ready;
    opts.onCardReady?.(focusedId, ready);
  }

  function launch() {
    if (phase !== "galaxy") return;
    if (reduced) {
      skipToBloom();
      return;
    }
    clearCardTimer();
    phase = "imploding";
    phaseElapsed = 0;
    bloomProgress = 0;
    orbitAngleOffset = 0;
    orbitReady = false;
    returningId = null;
    focusedId = null;
    focusProgress = 0;
    setCardReady(false);
    emitPhase();
  }

  function skipToBloom() {
    clearCardTimer();
    phase = "bloom";
    phaseElapsed = 0;
    bloomProgress = 1;
    orbitAngleOffset = 0;
    orbitReady = true;
    returningId = null;
    focusedId = null;
    focusProgress = 0;
    setCardReady(false);
    emitPhase();
    queueMicrotask(() => opts.onOrbitReady?.());
  }

  function resetToGalaxy() {
    clearCardTimer();
    phase = "galaxy";
    phaseElapsed = 0;
    bloomProgress = 0;
    orbitAngleOffset = 0;
    orbitReady = false;
    returningId = null;
    focusedId = null;
    focusProgress = 0;
    setCardReady(false);
    emitPhase();
  }

  function selectApp(appId) {
    if (phase !== "bloom") return;
    clearCardTimer();
    focusedId = appId;
    returningId = null;
    focusProgress = reduced ? 1 : 0;
    setCardReady(false);
    const delay = reduced ? 0 : 260;
    cardTimer = window.setTimeout(() => {
      setCardReady(true);
    }, delay);
  }

  function exitFocus() {
    clearCardTimer();
    if (focusedId !== null && !reduced) {
      returningId = focusedId;
      returnProgress = focusProgress;
    } else {
      returningId = null;
    }
    focusedId = null;
    focusProgress = 0;
    setCardReady(false);
  }

  function draw(now) {
    if (!ctx || !running) return;
    const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.25));
    lastTime = now;
    const t = reduced ? 1 : now / 1000;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));

    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const minDim = Math.min(w, h);
    const maxR = Math.hypot(w, h) * 0.52;
    const mobile = w <= 430;

    phaseElapsed += dt;

    if (phase === "imploding" && phaseElapsed >= IMPLODE_DUR) {
      phase = "burst";
      phaseElapsed -= IMPLODE_DUR;
      emitPhase();
    }
    if (phase === "burst" && phaseElapsed >= BURST_DUR) {
      phase = "bloom";
      phaseElapsed -= BURST_DUR;
      emitPhase();
    }

    if (phase === "bloom") {
      bloomProgress = Math.min(1, bloomProgress + dt * 2.8);
      if (!reduced) {
        orbitAngleOffset += dt * (focusedId !== null ? 0.03 : 0.11);
      }
      if (!orbitReady && bloomProgress >= 1) {
        orbitReady = true;
        opts.onOrbitReady?.();
      }
    }
    if (focusedId !== null) {
      focusProgress = reduced ? 1 : Math.min(1, focusProgress + dt * 4.4);
    }
    if (returningId !== null) {
      returnProgress = Math.max(0, returnProgress - dt * 4.4);
      if (returnProgress === 0) returningId = null;
    }
    if (ripple) {
      ripple.age += dt * 2.2;
      if (ripple.age > 1) ripple = null;
    }

    /** @type {HitTarget[]} */
    const targets = [];
    const pe = phaseElapsed;

    ctx.fillStyle = "#03040A";
    ctx.fillRect(0, 0, w, h);

    if (phase === "galaxy" || phase === "imploding") {
      const p = phase === "imploding" ? Math.min(1, pe / IMPLODE_DUR) : 0;
      const suckEase = p * p * p;
      const spinBoost = p * p * 7.8;
      const coreScale = 1 - suckEase * 0.86;

      const galGlow = ctx.createRadialGradient(cx, cy, 8, cx, cy, maxR * 0.72 * coreScale);
      galGlow.addColorStop(0, "rgba(192, 132, 252, 0.30)");
      galGlow.addColorStop(0.35, "rgba(59, 130, 246, 0.16)");
      galGlow.addColorStop(0.7, "rgba(15, 23, 42, 0.08)");
      galGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = galGlow;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < GALAXY_STARS.length; i += 1) {
        const st = GALAXY_STARS[i];
        const pull = Math.max(0, 1 - suckEase * (0.96 + (1 - st.baseRadius) * 0.35));
        const r = st.baseRadius * maxR * pull;
        const angle = st.baseAngle + t * st.speed + spinBoost * (1.3 - st.baseRadius * 0.5);
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r * 0.78;
        const alpha = Math.max(0, 0.45 + 0.5 * Math.sin(t * 2 + st.twinkle));

        if (p > 0.08 && r > 4) {
          const streakLen = p * p * 38 * (0.4 + st.baseRadius);
          const prevAngle = angle - 0.15 * p;
          const prevR = r + streakLen;
          const px = cx + Math.cos(prevAngle) * prevR;
          const py = cy + Math.sin(prevAngle) * prevR * 0.78;
          ctx.strokeStyle = st.color;
          ctx.globalAlpha = Math.min(1, alpha * (0.55 + p * 0.45));
          ctx.lineWidth = st.size * (0.7 + p * 0.7);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(x, y);
          ctx.stroke();
        } else {
          ctx.fillStyle = st.color;
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(x, y, st.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      const bhRadius = phase === "galaxy" ? 36 : Math.max(6, 36 * (1 - suckEase * 0.85));
      const pulse = 1 + 0.04 * Math.sin(t * 3.4);

      const accGrad = ctx.createRadialGradient(cx, cy, bhRadius * 0.8, cx, cy, bhRadius * 3.1 * pulse);
      accGrad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      accGrad.addColorStop(0.22, "rgba(251, 146, 60, 0.82)");
      accGrad.addColorStop(0.45, "rgba(168, 85, 247, 0.45)");
      accGrad.addColorStop(0.75, "rgba(56, 189, 248, 0.18)");
      accGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = accGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, bhRadius * 3.1 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.22 + p * 1.4);
      ctx.strokeStyle = "rgba(253, 186, 116, 0.85)";
      ctx.lineWidth = Math.max(1.5, 4 * (1 - p * 0.5));
      ctx.beginPath();
      ctx.ellipse(0, 0, bhRadius * 2.25, bhRadius * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(125, 211, 252, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, bhRadius * 2.65, bhRadius * 0.78, 0.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.arc(cx, cy, bhRadius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 247, 237, 0.92)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, bhRadius + 1, 0, Math.PI * 2);
      ctx.stroke();

      if (phase === "galaxy") {
        ctx.fillStyle = "#F8FAFC";
        ctx.font = "700 11px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("LAUNCH", cx, cy);
        ctx.textBaseline = "alphabetic";
        targets.push({ id: "__launch__", x: cx, y: cy, r: 58 });
      }
    } else {
      const burstFrac = phase === "burst" ? Math.min(1, pe / BURST_DUR) : 1;
      const nebulaAlpha = phase === "burst" ? burstFrac : 1;

      for (let i = 0; i < NEBULA_CLOUDS.length; i += 1) {
        const cl = NEBULA_CLOUDS[i];
        const nx = (cl.x + Math.sin(t * 0.24 + cl.phase) * cl.driftX) * w;
        const ny = (cl.y + Math.cos(t * 0.2 + cl.phase) * cl.driftY) * h;
        const nr = cl.r * Math.max(w, h) * (0.88 + 0.12 * burstFrac);
        const grad = ctx.createRadialGradient(nx, ny, nr * 0.05, nx, ny, nr);
        grad.addColorStop(0, cl.color);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.globalAlpha = nebulaAlpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(nx, ny, nr, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < 110; i += 1) {
        const st = GALAXY_STARS[i];
        const sx = ((((st.baseAngle * 137.5) % 1) + 1) % 1) * w;
        const sy = st.baseRadius * 0.94 * h;
        const alpha = (0.28 + 0.55 * Math.sin(t * 1.5 + st.twinkle)) * nebulaAlpha;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = st.color;
        ctx.beginPath();
        ctx.arc(sx, sy, st.size * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (phase === "bloom") {
        const rawB = bloomProgress;
        const bp = 1 - Math.pow(1 - rawB, 3);
        const maxOrbit = minDim * 0.37;
        const portrait = w <= 700 && h > w * 1.1;
        const orbitRX = portrait ? Math.max(50, Math.min(w * 0.34, w / 2 - 60)) : maxOrbit;
        const orbitRY = portrait
          ? Math.max(orbitRX, Math.min(h * 0.32, orbitRX * 1.85))
          : maxOrbit;
        const hasFocus = focusedId !== null;
        const fp = focusProgress;
        const focusEase = 1 - Math.pow(1 - fp, 3);

        ctx.strokeStyle = `rgba(148, 163, 184, ${(0.16 * bp * (hasFocus ? 0.35 : 1)).toFixed(2)})`;
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, orbitRX * bp, orbitRY * bp, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        for (let i = 0; i < apps.length; i += 1) {
          const app = apps[i];
          const isFocused = focusedId === app.id;
          const orbitAngle =
            (i / apps.length) * Math.PI * 2 -
            Math.PI / 2 +
            orbitAngleOffset +
            (1 - bp) * 1.25;
          const ring = bp * (i % 2 === 0 ? 1 : portrait ? 0.9 : 0.82);
          const orbitX = cx + Math.cos(orbitAngle) * orbitRX * ring;
          const orbitY = cy + Math.sin(orbitAngle) * orbitRY * ring;
          const isReturning = returningId === app.id;
          const pullToCenter = isFocused
            ? focusEase
            : isReturning
              ? 1 - Math.pow(1 - returnProgress, 3)
              : 0;
          const nx = orbitX + (cx - orbitX) * pullToCenter;
          const ny = orbitY + (cy - orbitY) * pullToCenter;
          const dimFactor = hasFocus && !isFocused ? 0.32 : 1;
          const glowPalette = statusGlowPalette(app.statusGlow);
          const glowHex = app.glowColor || glowPalette.hex;
          const glowStatus = app.statusGlow || "yellow";

          ctx.strokeStyle = isFocused
            ? glowHex
            : statusGlowRgba(glowStatus, (0.42 * bp * dimFactor).toFixed(2));
          ctx.lineWidth = isFocused ? 2.2 : 1.1;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          if (!hasFocus && bp > 0.7) {
            const pulseFrac = (t * 0.45 + i * 0.19) % 1;
            const px = cx + (nx - cx) * pulseFrac;
            const py = cy + (ny - cy) * pulseFrac;
            ctx.fillStyle = glowHex;
            ctx.globalAlpha = 0.8;
            ctx.beginPath();
            ctx.arc(px, py, 2.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }

          const nodeR = (isFocused ? 18 + focusEase * 14 : 15) * bp;
          ctx.globalAlpha = dimFactor;
          const glowRadius = nodeR * (isFocused ? 3.05 : 2.45);
          const glowCore = isFocused ? 0.92 : 0.78;
          const glowMid = isFocused ? 0.42 : 0.32;
          const glow = ctx.createRadialGradient(nx, ny, 2, nx, ny, glowRadius);
          glow.addColorStop(0, statusGlowRgba(glowStatus, glowCore));
          glow.addColorStop(0.42, statusGlowRgba(glowStatus, glowMid));
          glow.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(nx, ny, glowRadius, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#080D1A";
          ctx.strokeStyle = glowHex;
          ctx.lineWidth = isFocused ? 2.8 : 2.05;
          ctx.beginPath();
          ctx.arc(nx, ny, nodeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = statusGlowRgba(glowStatus, isFocused ? 0.55 : 0.38);
          ctx.lineWidth = isFocused ? 4.4 : 3.2;
          ctx.beginPath();
          ctx.arc(nx, ny, nodeR + (isFocused ? 5.2 : 3.6), 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = app.accent;
          ctx.beginPath();
          ctx.arc(nx, ny, 3.6 * bp, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;

          if (bp > 0.55) {
            targets.push({
              id: app.id,
              x: nx,
              y: ny,
              r: mobile ? 30 : 28,
              dimmed: hasFocus,
              hideLabel: isFocused && focusEase > 0.55,
            });
          }
        }

        const smallBhR = 13 + Math.sin(t * 3.2) * 0.8;
        const smallHalo = ctx.createRadialGradient(cx, cy, smallBhR * 0.6, cx, cy, smallBhR * 2.8);
        smallHalo.addColorStop(0, "rgba(255, 255, 255, 0.9)");
        smallHalo.addColorStop(0.32, "rgba(251, 146, 60, 0.72)");
        smallHalo.addColorStop(0.68, "rgba(168, 85, 247, 0.35)");
        smallHalo.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = smallHalo;
        ctx.beginPath();
        ctx.arc(cx, cy, smallBhR * 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#000000";
        ctx.beginPath();
        ctx.arc(cx, cy, smallBhR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(255, 247, 237, 0.9)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, smallBhR + 0.8, 0, Math.PI * 2);
        ctx.stroke();

        if (!hasFocus) {
          targets.push({ id: "__center_dot__", x: cx, y: cy, r: 22 });
        }

        opts.onTargets?.(targets, {
          w,
          h,
          phase,
          focusedId,
          cardReady,
          bp,
        });
      }

      if (phase === "burst") {
        const waveR = burstFrac * maxR * 1.15;
        const flashAlpha = Math.max(0, 1 - burstFrac);
        const flashGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR * 0.78);
        flashGrad.addColorStop(0, `rgba(255, 255, 255, ${(flashAlpha * 0.92).toFixed(2)})`);
        flashGrad.addColorStop(0.35, `rgba(125, 211, 252, ${(flashAlpha * 0.55).toFixed(2)})`);
        flashGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = flashGrad;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = `rgba(186, 230, 253, ${(flashAlpha * 0.9).toFixed(2)})`;
        ctx.lineWidth = 3 * flashAlpha + 1;
        ctx.beginPath();
        ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (phase === "galaxy" || phase === "imploding") {
      opts.onTargets?.(targets, {
        w,
        h,
        phase,
        focusedId,
        cardReady,
        bp: 0,
      });
    }

    if (ripple) {
      ctx.strokeStyle = `rgba(186, 230, 253, ${((1 - ripple.age) * 0.7).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, 10 + ripple.age * 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
    rafId = requestAnimationFrame(draw);
  }

  function pointerToLocal(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function addRipple(x, y) {
    if (!reduced) ripple = { x, y, age: 0 };
  }

  function start() {
    if (running || !ctx) return;
    running = true;
    lastTime = performance.now();
    emitPhase();
    rafId = requestAnimationFrame(draw);
  }

  function destroy() {
    running = false;
    clearCardTimer();
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  return {
    start,
    destroy,
    getPhase: () => phase,
    setApps: (next) => {
      apps = Array.isArray(next) ? next : [];
    },
    launch,
    resetToGalaxy,
    selectApp,
    exitFocus,
    skipToBloom,
    getFocusedId: () => focusedId,
    isCardReady: () => cardReady,
    addRipple,
    pointerToLocal,
    prefersReducedMotion: () => reduced,
  };
}

export { prefersReducedMotion, IMPLODE_DUR, BURST_DUR };
