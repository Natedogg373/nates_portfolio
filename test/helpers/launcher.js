import { expect } from "@playwright/test";

// Orbiting nodes keep moving, so click their current visible position.
export async function clickAppNode(page, slug) {
  const node = page.locator(`.launcher-hit-app[data-slug="${slug}"]`);
  await expect(node).toBeVisible();
  await expect(page.locator(".launcher")).toHaveAttribute("data-orbit", "ready");
  const box = await node.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator("#detail-card")).toBeVisible();
}
