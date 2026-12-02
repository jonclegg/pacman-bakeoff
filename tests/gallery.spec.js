const { test, expect } = require("@playwright/test");
const gallery = require("./gallery");

const SORT_VALUE = {
  score: (entry) => entry.score,
  cost: (entry) => entry.cost_usd,
  time: (entry) => entry.duration_ms,
  tokens: (entry) => entry.output_tokens ?? entry.tokens_total,
  released: (entry) => (entry.released == null ? null : Date.parse(entry.released)),
};

test("gallery loads every card with no console errors", async ({ page }) => {
  const consoleErrors = await gallery.openGallery(page);
  await expect(page.locator(".grid .cab")).toHaveCount(gallery.META.length);
  await expect(page.locator(".models-list input")).not.toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(consoleErrors).toEqual([]);
});

test("every sort option is offered", async ({ page }) => {
  await gallery.openGallery(page);
  const keys = await page.$$eval("[data-sort]", (buttons) => buttons.map((button) => button.dataset.sort));
  expect(keys.sort()).toEqual(Object.keys(SORT_VALUE).sort());
});

// The direction each sort chip starts in when first picked: the most useful end first.
const DESCENDING_FIRST = { score: true, cost: false, time: false, tokens: false, released: true };

for (const [key, valueOf] of Object.entries(SORT_VALUE)) {
  test(`sort by ${key} starts at its most useful end and a second click reverses it`, async ({ page }) => {
    await gallery.openGallery(page);
    const chip = page.locator(`[data-sort="${key}"]`);
    const first = DESCENDING_FIRST[key] ? "desc" : "asc";
    const orders = {};
    for (const order of [first, first === "desc" ? "asc" : "desc"]) {
      // Score is the sort on load, so only a reversal needs a click on it.
      if (key !== "score" || order !== first) await chip.click();
      await expect(chip).toHaveAttribute("aria-pressed", "true");
      await expect(chip.locator(".chip-dir")).toContainText(order === "desc" ? "↓" : "↑");
      await expect(page.locator('[data-sort][aria-pressed="true"]')).toHaveCount(1);

      const slugs = await gallery.shownSlugs(page);
      expect([...slugs].sort()).toEqual(gallery.META.map((entry) => entry.slug).sort());
      const values = slugs.map((slug) => valueOf(gallery.BY_SLUG.get(slug)));
      const known = values.filter((value) => value != null);
      expect(values.slice(known.length).every((value) => value == null), "cards without a value sort last").toBe(true);
      expect(known).toEqual([...known].sort((a, b) => (order === "desc" ? b - a : a - b)));
      orders[order] = slugs;
    }
    expect(orders.asc).not.toEqual(orders.desc);
  });
}

test("search narrows the cards and an empty result can be reset", async ({ page }) => {
  await gallery.openGallery(page);
  const total = gallery.META.length;
  const target = gallery.META.find(
    (entry) => gallery.META.filter((other) => JSON.stringify(other).toLowerCase().includes(entry.run.toLowerCase())).length === 1
  );

  await page.fill("#search", target.run);
  await expect(page.locator("[data-count]")).toHaveText(`1 / ${total}`);
  expect(await gallery.shownSlugs(page)).toEqual([target.slug]);

  await page.fill("#search", "no-such-model-anywhere");
  await expect(page.locator("[data-count]")).toHaveText(`0 / ${total}`);
  await expect(page.locator(".game-over")).toBeVisible();
  await page.click(".game-over-reset");
  await expect(page.locator("[data-count]")).toHaveText(`${total} / ${total}`);
  await expect(page.locator("#search")).toHaveValue("");
});

test("model filter shows only the checked models", async ({ page }) => {
  await gallery.openGallery(page);
  const total = gallery.META.length;
  await page.click(".models-toggle");
  const options = page.locator(".models-option");
  const first = options.nth(0);
  const second = options.nth(1);
  const firstName = await first.locator(".models-name").textContent();
  const firstCount = Number(await first.locator(".models-count").textContent());
  const secondCount = Number(await second.locator(".models-count").textContent());

  await first.locator("input").check();
  await expect(page.locator("[data-count]")).toHaveText(`${firstCount} / ${total}`);
  await expect(page.locator("[data-models-value]")).toHaveText(firstName);
  const names = await page.$$eval(".grid .cab:not([hidden]) .cab-link", (links) => links.map((link) => link.firstChild.textContent));
  expect(new Set(names)).toEqual(new Set([firstName]));

  await second.locator("input").check();
  await expect(page.locator("[data-count]")).toHaveText(`${firstCount + secondCount} / ${total}`);
  await expect(page.locator("[data-models-value]")).toHaveText("2 models");

  await page.click(".models-clear");
  await expect(page.locator("[data-count]")).toHaveText(`${total} / ${total}`);
  await expect(page.locator("[data-models-value]")).toHaveText("All");
});

test("every card links to an entry page that is served", async ({ page, request }) => {
  await gallery.openGallery(page);
  const hrefs = await page.$$eval(".grid .cab-link", (links) => links.map((link) => link.getAttribute("href")));
  expect(hrefs.sort()).toEqual(gallery.META.map((entry) => `./entries/${entry.slug}.html`).sort());
  for (const href of hrefs) {
    const response = await request.get(href.replace("./", "/"));
    expect(response.status(), href).toBe(200);
    expect(response.headers()["content-type"], href).toContain("text/html");
  }
});

test("clicking a card opens its game and back returns to the gallery", async ({ page }) => {
  await gallery.openGallery(page);
  const [slug] = await gallery.shownSlugs(page);
  await page.locator(`.cab-link[href="./entries/${slug}.html"]`).click();
  await expect(page.locator(".play")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`#${slug.replace(/\./g, "\\.")}$`));
  await expect
    .poll(() => page.locator(".play-frame").evaluate((frame) => frame.contentWindow.location.pathname))
    .toMatch(new RegExp(`/entries/${slug.replace(/\./g, "\\.")}\\.html$`));

  await page.click(".play-back");
  await expect(page.locator(".play")).toBeHidden();
  await expect(page.locator(".play-frame")).toHaveCount(0);
});

test("a #slug link opens that game directly", async ({ page }) => {
  const entry = gallery.META.at(-1);
  await gallery.openGallery(page, `#${entry.slug}`);
  await expect(page.locator(".play")).toBeVisible();
  await expect
    .poll(() => page.locator(".play-frame").evaluate((frame) => frame.contentWindow.location.pathname))
    .toContain(`/entries/${entry.slug}.html`);
});

test("DETAILS on the play screen opens the run details and Escape closes only them", async ({ page }) => {
  const entry = gallery.META.find((item) => item.score != null && item.note);
  await gallery.openGallery(page, `#${entry.slug}`);
  await expect(page.locator(".play")).toBeVisible();

  await page.click(".play-details-toggle");
  const details = page.locator(".details");
  await expect(details).toBeVisible();
  await expect(details.locator(".details-harness")).toHaveText(entry.harness);
  await expect(details.locator(".cab-why .cab-panel-head")).toContainText(`SCORE ${entry.score}/100`);
  await expect(details.locator(".cab-detail-list")).toContainText(entry.harness);
  await expect(details.locator(".details-notes")).toContainText(entry.note.slice(0, 40));

  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
  await expect(page.locator(".play")).toBeVisible();
  await expect(page.locator(".play-details-toggle")).toBeFocused();

  await page.click(".play-stats");
  await expect(details).toBeVisible();
  await page.click(".details-close");
  await expect(details).toBeHidden();

  await page.keyboard.press("Escape");
  await expect(page.locator(".play")).toBeHidden();
});

test("switching games under an open DETAILS dialog closes it", async ({ page }) => {
  const [first, second] = gallery.META;
  await gallery.openGallery(page, `#${first.slug}`);
  await page.evaluate((slug) => { location.hash = slug; }, second.slug);
  await expect(page.locator(".play-name")).toHaveText(/./);
  await page.click(".play-details-toggle");
  await expect(page.locator(".details")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`#${first.slug.replace(/\./g, "\\.")}$`));
  await expect(page.locator(".details")).toBeHidden();
});

test("on a phone the model name keeps the first row of the play bar", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "phone layout only");
  const entry = gallery.META.find((item) => item.display_model.length > 14);
  await gallery.openGallery(page, `#${entry.slug}`);
  const name = await page.locator(".play-name").boundingBox();
  const stats = await page.locator(".play-stats").boundingBox();
  const toggle = await page.locator(".play-details-toggle").boundingBox();
  expect(name.width).toBeGreaterThan(150);
  expect(stats.y).toBeGreaterThan(name.y + name.height - 1);
  expect(Math.abs(toggle.y + toggle.height / 2 - (stats.y + stats.height / 2))).toBeLessThan(12);
});

test("likeness stays out of the gallery page: no card line, no sort, no card-panel list", async ({ page }) => {
  await gallery.openGallery(page);
  await expect(page.locator('[data-sort="like"]')).toHaveCount(0);
  await expect(page.locator(".grid .like-section")).toHaveCount(0);
  const card = page.locator(".grid .cab").first();
  await expect(card).not.toContainText("MOST LIKE");
  await card.locator(".cab-details-toggle").click();
  await expect(card.locator(".cab-details-toggle")).toHaveText("SCORE + RUN DATA");
  await expect(card.locator(".like-section")).toHaveCount(0);
});

test("DETAILS lists the five closest models as levels, not numbers, and a name opens that game", async ({ page }) => {
  const entry = gallery.NEWEST;
  const closest = gallery.SIMILARITY.closest[entry.slug];
  const { very_close: veryClose, close } = gallery.SIMILARITY.levels;
  const level = (likeness) => (likeness >= veryClose ? "Very close" : likeness >= close ? "Close" : "Typical");
  await gallery.openGallery(page, `#${entry.slug}`);
  await page.click(".play-details-toggle");
  const like = page.locator(".details .details-like");
  await expect(like.locator(".like-row")).toHaveCount(5);
  await expect(like.locator(".like-level-label")).toHaveText(closest.map((match) => level(match.likeness)));
  await expect(like.locator(".like-row").first()).not.toContainText(String(closest[0].likeness));
  // Each layer sentence names exactly the layers at 80+ as alike and those under 55 as differing.
  const sentences = await like.locator(".like-layers").allTextContents();
  closest.forEach((match, i) => {
    for (const [key, label] of [["code", "code"], ["style", "style"], ["decisions", "design choices"]]) {
      const [alike, differ] = sentences[i].toLowerCase().split(";");
      expect(alike.includes(label), `${match.slug} ${key} alike`).toBe(match[key] >= 80);
      expect((differ ?? "").includes(label), `${match.slug} ${key} differs`).toBe(match[key] < 55);
    }
  });
  const firstNames = closest[0].names.slice(0, 3);
  if (firstNames.length) await expect(like.locator(".like-row").first().locator(".like-evidence code")).toHaveText(firstNames);

  await like.locator(".how-scored-toggle").click();
  await expect(like.locator(".how-scored-tip")).toContainText(`${gallery.SIMILARITY.validation.closest_is_sibling} of ${gallery.SIMILARITY.validation.models}`);

  await like.locator(".like-name").first().click();
  await expect(page.locator(".details")).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`#${closest[0].slug.replace(/\./g, "\\.")}$`));
});

test("on a phone every DETAILS lookalike row fits the screen", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "phone layout only");
  // The entry whose closest matches have the longest names.
  const longest = (slug) => Math.max(...gallery.SIMILARITY.closest[slug].map((match) => gallery.BY_SLUG.get(match.slug).display_model.length));
  const entry = [...gallery.META].sort((a, b) => longest(b.slug) - longest(a.slug))[0];
  await gallery.openGallery(page, `#${entry.slug}`);
  await page.click(".play-details-toggle");
  const rows = page.locator(".details .like-top");
  await expect(rows).toHaveCount(5);
  for (const row of await rows.all()) {
    const [rowBox, levelBox] = [await row.boundingBox(), await row.locator(".like-level").boundingBox()];
    expect(levelBox.x + levelBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 1);
  }
});

test("opening a lookalike from DETAILS keeps Back returning focus to the original card", async ({ page }) => {
  await gallery.openGallery(page);
  const entry = gallery.NEWEST;
  const cardLink = page.locator(`.cab-link[href="./entries/${entry.slug}.html"]`);
  await cardLink.click();
  await page.click(".play-details-toggle");
  await page.locator(".details .details-like .like-name").first().click();
  await expect(page.locator(".details")).toBeHidden();
  await expect(page.locator(".play-back")).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`#${entry.slug.replace(/\./g, "\\.")}$`));
  // Record where focus goes: a gallery preview game may take focus right after (a separate, older quirk).
  await page.evaluate(() => {
    window.__focused = [];
    document.addEventListener("focusin", (event) => window.__focused.push(event.target.getAttribute("href")));
  });
  await page.goBack();
  await expect(page.locator(".play")).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__focused)).toContain(`./entries/${entry.slug}.html`);
});
