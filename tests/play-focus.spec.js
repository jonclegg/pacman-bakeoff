const { test, expect } = require("@playwright/test");
const gallery = require("./gallery");

// A game that cancels pointerdown on its own screen also cancels the browser's focus change,
// so these two cards used to leave focus on BACK: arrow keys went nowhere and Enter closed the
// play view. The gallery now owns that focus, whatever the game does.
const CANCELS_POINTERDOWN = ["deepseek-v4.1-flash-1214", "glm-5.4"];
const PLAIN = "gpt-6.1-sol";

const gameFrame = (page, slug) => page.frames().find((frame) => frame !== page.mainFrame() && frame.url().includes("/entries/" + slug));

async function recordKeys(page, slug) {
  await expect.poll(() => gameFrame(page, slug)?.url() ?? "").toContain(slug);
  await gameFrame(page, slug).evaluate(() => {
    window.__keys = [];
    addEventListener("keydown", (event) => window.__keys.push(event.key), true);
  });
}

const keysSeen = (page, slug) => gameFrame(page, slug).evaluate(() => window.__keys.slice());

for (const slug of [...CANCELS_POINTERDOWN, PLAIN]) {
  test(slug + " takes the keyboard when the play view opens", async ({ page }) => {
    await gallery.openGallery(page);
    await page.locator('.cab-link[href="./entries/' + slug + '.html"]').click();
    await expect(page.locator(".play")).toBeVisible();
    // Focus is on the game frame once its page has loaded, not on BACK.
    await expect.poll(() => page.evaluate(() => document.activeElement?.classList.contains("play-frame"))).toBe(true);
    await recordKeys(page, slug);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    expect(await keysSeen(page, slug)).toEqual(["ArrowUp", "Enter"]);
    // Enter went to the game: it did not activate BACK.
    await expect(page.locator(".play")).toBeVisible();
  });
}

for (const slug of CANCELS_POINTERDOWN) {
  test(slug + " keeps the keyboard after a click on the game", async ({ page }) => {
    await gallery.openGallery(page, "#" + slug);
    await expect.poll(() => page.evaluate(() => document.activeElement?.classList.contains("play-frame"))).toBe(true);
    await recordKeys(page, slug);
    // Move focus back to BACK, as Tab would, then click into the game.
    await page.focus(".play-back");
    const box = await page.locator(".play-frame").boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.45);
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    expect(await keysSeen(page, slug)).toEqual(["ArrowLeft", "Enter"]);
    await expect(page.locator(".play")).toBeVisible();
  });
}

test("Escape and BACK still close the play view", async ({ page }) => {
  await gallery.openGallery(page, "#" + PLAIN);
  await expect(page.locator(".play")).toBeVisible();
  await page.focus(".play-back");
  await page.keyboard.press("Escape");
  await expect(page.locator(".play")).toBeHidden();

  await gallery.openGallery(page, "#" + PLAIN);
  await page.click(".play-back");
  await expect(page.locator(".play")).toBeHidden();
});

test("switching games from DETAILS leaves focus on BACK", async ({ page }) => {
  await gallery.openGallery(page, "#" + CANCELS_POINTERDOWN[0]);
  await page.click(".play-details-toggle");
  await page.locator(".details .details-like .like-name").first().click();
  await expect(page.locator(".details")).toBeHidden();
  await expect(page.locator(".play-back")).toBeFocused();
});
