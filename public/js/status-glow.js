/**
 * Status glow colors for Nebula Bloom app nodes.
 * Derived from apps.json `hosted` + `access` so future apps pick up the right glow.
 */

export const STATUS_GLOW_COLORS = {
  yellow: {
    hex: "#facc15",
    rgb: "250, 204, 21",
    rgba: "rgba(250, 204, 21, 1)",
  },
  green: {
    hex: "#22c55e",
    rgb: "34, 197, 94",
    rgba: "rgba(34, 197, 94, 1)",
  },
  red: {
    hex: "#ef4444",
    rgb: "239, 68, 68",
    rgba: "rgba(239, 68, 68, 1)",
  },
};

/**
 * @param {{ hosted?: boolean, access?: string } | null | undefined} app
 * @returns {"green"|"red"|"yellow"}
 */
export function statusGlowForApp(app) {
  if (app?.statusGlow === "green" || app?.statusGlow === "red" || app?.statusGlow === "yellow") {
    return app.statusGlow;
  }
  if (!app?.hosted) return "yellow";
  if (app.access === "shared" || app.access === "public") return "green";
  if (app.access === "password" || app.access === "private") return "red";
  return "yellow";
}

/**
 * @param {"green"|"red"|"yellow"|string} status
 * @returns {{ hex: string, rgb: string, rgba: string }}
 */
export function statusGlowPalette(status) {
  return STATUS_GLOW_COLORS[status] ?? STATUS_GLOW_COLORS.yellow;
}

/**
 * @param {"green"|"red"|"yellow"|string} status
 * @param {number} alpha
 * @returns {string}
 */
export function statusGlowRgba(status, alpha) {
  return `rgba(${statusGlowPalette(status).rgb}, ${alpha})`;
}
