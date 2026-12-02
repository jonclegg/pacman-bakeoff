const MAX_LIVE = 2;
const MOUNT_GAP_MS = 120;
const HARNESS_COLORS = [
  "var(--blinky)",
  "var(--pinky)",
  "var(--inky)",
  "var(--clyde)",
  "var(--pac)",
  "var(--maze-bright)",
  "var(--mint)",
  "var(--dot)",
];
const SVG_NS = "http://www.w3.org/2000/svg";
const REQUIRED_FIELDS = ["slug", "harness", "display_model", "html_bytes", "released"];
const COMPANIES = {
  amazon: "Amazon",
  beam: "Reflection AI",
  claude: "Anthropic",
  cursor: "Cursor",
  deepseek: "DeepSeek",
  gemini: "Google",
  glm: "Z.ai",
  gpt: "OpenAI",
  grok: "xAI",
  kimi: "Moonshot AI",
  mercury: "Inception",
  minimax: "MiniMax",
  mistral: "Mistral AI",
  muse: "Meta",
  qwen: "Alibaba",
  recursive: "Recursive",
  tencent: "Tencent",
};
const byName = (a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
const SCORE_CHECKS = [
  ["controls", "Controls", 20],
  ["ghosts", "Ghosts", 25],
  ["stuck", "Pac-Man stuck", 20],
  ["maze", "Maze", 20],
  ["sound", "Sound", 15],
];
const SCORE_MARKS = {
  ok: ["✓", "OK"],
  minor: ["!", "Minor issue"],
  major: ["✗", "Major issue"],
  na: ["—", "Not testable"],
};
const SCORE_BY = "Scored by Opus 5.5 from reviewing the live games on this site (2026-09-28), not by the models themselves. Since 2026-10-13 (v3), minor Controls and Sound issues cost less. v4 (also 2026-10-13) adds visual accuracy and arcade extras.";
const SCORE_RUBRIC = `100 points: ${SCORE_CHECKS.map(([, label, points]) => `${label} ${points}`).join(" · ")}.`;
const LIKE_LAYERS = [
  ["code", "CODE"],
  ["style", "STYLE"],
  ["decisions", "DECISIONS"],
];
const SCORE_V4 = "v4, for games with no major issue: minus up to 22 for looking unlike the 1980 arcade game (maze 6 · ghosts 6 · Pac-Man 4 · HUD 4 · dots 2, judged blind from screenshots), plus up to 8 for verified arcade extras (bonus fruit 3 · attract screen 2 · pixel-art 1 · level-clear flash 1 · intermission 1). Capped at 100.";

const state = { query: "", models: new Set(), sort: "score", descending: true, likeTo: null };
// entries/similarity.json, written by bench/similarity.py; likeness.get(a).get(b) is 0-100.
const similarity = { entries: null, likeness: new Map(), validation: null, scale: null };
const entriesBySlug = new Map();
const SORT_VALUE = {
  score: (entry) => entry.score,
  cost: (entry) => entry.cost_usd,
  time: (entry) => entry.duration_ms,
  tokens: (entry) => stripToken(entry).value,
  released: (entry) => (entry.released == null ? null : Date.parse(entry.released)),
  // The model being compared against stays first in either direction.
  like: (entry) => {
    if (entry.slug === state.likeTo) return state.descending ? 101 : -1;
    return similarity.likeness.get(state.likeTo).get(entry.slug);
  },
};
// The direction a sort key starts in when first picked: the most useful end first.
const SORT_DESCENDING_FIRST = { score: true, cost: false, time: false, tokens: false, released: true, like: true };
const SORT_DIR = {
  score: [
    ["↑ Low", "Lowest score first"],
    ["↓ High", "Highest score first"],
  ],
  cost: [
    ["↑ Cheap", "Lowest cost first"],
    ["↓ Pricey", "Highest cost first"],
  ],
  time: [
    ["↑ Fast", "Fastest first"],
    ["↓ Slow", "Slowest first"],
  ],
  tokens: [
    ["↑ Few", "Fewest tokens first"],
    ["↓ Most", "Most tokens first"],
  ],
  released: [
    ["↑ Oldest", "Oldest release first"],
    ["↓ Newest", "Newest release first"],
  ],
  like: [
    ["↑ Least", "Least alike first"],
    ["↓ Most", "Most alike first"],
  ],
};
const ui = {};
let cards = [];
const visibleScreens = new Map();
const mountedScreens = new Set();
let hoveredScreen = null;
let playReturn = null;
let scrolling = false;
let scrollTimer = 0;
let mountTimer = 0;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const previewObserver = new IntersectionObserver(
  (records) => {
    for (const record of records) {
      record.target.classList.toggle("is-onscreen", record.isIntersecting);
      if (record.isIntersecting) visibleScreens.set(record.target, record.intersectionRatio);
      else visibleScreens.delete(record.target);
    }
    schedulePreviews();
  },
  { threshold: [0, 0.25, 0.5, 0.75, 1] }
);

addEventListener(
  "scroll",
  () => {
    if (!scrolling) {
      scrolling = true;
      for (const screen of mountedScreens) freezePreview(screen);
    }
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      scrolling = false;
      schedulePreviews();
    }, 140);
  },
  { passive: true }
);

reducedMotion.addEventListener("change", schedulePreviews);

init();

async function init() {
  ui.grid = document.querySelector(".grid");
  ui.models = document.querySelector(".models");
  ui.modelsToggle = ui.models.querySelector(".models-toggle");
  ui.modelsValue = ui.models.querySelector("[data-models-value]");
  ui.modelsPanel = ui.models.querySelector(".models-panel");
  ui.modelsList = ui.models.querySelector(".models-list");
  ui.modelsClear = ui.models.querySelector(".models-clear");
  ui.search = document.querySelector("#search");
  ui.count = document.querySelector("[data-count]");
  ui.gameOver = document.querySelector(".game-over");
  ui.sortKeys = document.querySelector(".sort-keys");
  ui.sortKeyButtons = [...ui.sortKeys.querySelectorAll("[data-sort]")];
  ui.likeSelect = document.querySelector(".like-select");
  ui.likeBanner = document.querySelector(".like-banner");
  ui.play = document.querySelector(".play");
  ui.playBack = document.querySelector(".play-back");
  ui.playName = document.querySelector(".play-name");
  ui.playStats = document.querySelector(".play-stats");
  ui.detailsToggle = document.querySelector(".play-details-toggle");
  ui.details = document.querySelector(".details");
  ui.detailsName = document.querySelector(".details-name");
  ui.detailsHarness = document.querySelector(".details-harness");
  ui.detailsBody = document.querySelector(".details-body");
  ui.playEntry = null;
  ui.playFrame = null;
  ui.gallery = [
    document.querySelector(".skip-link"),
    document.querySelector(".intro"),
    document.querySelector(".arcade"),
    document.querySelector(".footer"),
  ];

  const response = await fetch("./entries/meta.json");
  if (!response.ok) throw new Error(`meta.json: HTTP ${response.status}`);
  const entries = await response.json();
  for (const entry of entries) assertEntry(entry);
  assertOneCardPerModelAndEffort(entries);
  for (const entry of entries) entriesBySlug.set(entry.slug, entry);
  const similarityResponse = await fetch("./entries/similarity.json");
  if (!similarityResponse.ok) throw new Error(`similarity.json: HTTP ${similarityResponse.status}`);
  loadSimilarity(await similarityResponse.json(), entries);

  const harnesses = [...new Set(entries.map((entry) => entry.harness))];
  const colors = new Map(harnesses.map((harness, i) => [harness, HARNESS_COLORS[i % HARNESS_COLORS.length]]));

  const labels = collisionLabels(entries);
  ui.labels = labels;
  cards = entries.map((entry, i) => buildCard(entry, i, colors.get(entry.harness), labels.get(entry)));
  ui.grid.append(...cards.map((card) => card.el));
  buildModelFilter();
  buildLikeSelect(entries);
  ui.modelBoxes = [...ui.modelsList.querySelectorAll("input")];
  bindEvents();
  applyFilters();
  const playing = cardFromHash();
  if (playing) showPlay(playing.entry);
}

function buildCard(entry, index, color, asked) {
  const name = displayName(entry);
  const el = h("article", "cab");
  el.style.setProperty("--c", color);
  el.style.setProperty("--i", index);

  const screen = h("div", "cab-screen");
  screen.inert = true;
  screen.setAttribute("aria-hidden", "true");
  screen.dataset.src = entryUrl(entry);
  screen.dataset.title = `${name} preview`;
  screen.append(h("span", "cab-coin", "INSERT COIN"), h("span", "cab-start", "▶ PRESS START"));

  const top = h("div", "cab-top");
  const harness = h("span", "cab-harness");
  harness.append(ghostIcon(), document.createTextNode(entry.harness));
  const scored = entry.score != null;
  const score = h("span", "cab-score");
  score.setAttribute("aria-label", scored ? `Score ${entry.score} of 100` : "Not scored yet");
  score.append(h("b", "", scored ? String(entry.score) : "—"), document.createTextNode("/100"));
  top.append(harness, score);

  const link = h("a", "cab-link", name);
  link.href = entryUrl(entry);
  const qualifier = asked ? `, ${asked}` : "";
  link.append(h("span", "visually-hidden", ` (${entry.harness}${qualifier}, play)`));
  link.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openPlay(entry, link);
  });
  const title = h("h3", "cab-model");
  title.append(link);

  const body = h("div", "cab-body");
  body.append(top, title);
  if (asked) body.append(h("p", "cab-asked", asked));

  const tags = h("div", "cab-tags");
  if (entry.phase != null) tags.append(h("span", "cab-tag", `PHASE ${entry.phase}`));
  if (entry.effort) tags.append(h("span", "cab-tag", `${entry.effort} effort`));
  tags.append(h("span", "cab-tag", formatBytes(entry.html_bytes)));

  const details = h("details", "cab-details");
  const panel = h("div", "cab-detail-panel");
  if (scored) panel.append(scoreWhy(entry, "card"));
  const runHead = h("p", "cab-panel-head", "RUN DATA");
  panel.append(runHead, statList("cab-detail-list", detailRows(entry)));
  details.append(h("summary", "cab-details-toggle", "SCORE + LIKENESS + RUN DATA"), panel);
  // Built on first open: 57 cards' worth of hidden lookalike lists slows scrolling on phones.
  details.addEventListener("toggle", () => {
    if (details.open && !panel.querySelector(".like-section")) runHead.before(likeSection(entry, 3, "card"));
  });

  const best = similarity.entries[entry.slug].closest[0];
  const like = h("p", "cab-like");
  const likeButton = h("button", "cab-like-button");
  likeButton.type = "button";
  likeButton.setAttribute("aria-label", `Most like ${modelLabel(entriesBySlug.get(best.slug))}, likeness ${best.likeness}. Sort the gallery by likeness to ${name}.`);
  likeButton.append(
    h("span", "cab-like-label", "MOST LIKE"),
    h("span", "cab-like-name", modelLabel(entriesBySlug.get(best.slug))),
    h("span", "cab-like-num", String(best.likeness))
  );
  likeButton.title = `Sort the gallery by likeness to ${name}`;
  likeButton.addEventListener("click", () => sortLikeTo(entry.slug));
  like.append(likeButton);
  const badge = h("span", "cab-likeness");

  body.append(tags, like, statList("cab-stats", stripRows(entry)), details);
  el.append(screen, body, badge);
  el.addEventListener("pointerenter", () => holdPreview(screen));
  el.addEventListener("pointerleave", () => releasePreview(screen));
  el.addEventListener("focusin", () => holdPreview(screen));
  el.addEventListener("focusout", (event) => {
    if (!el.contains(event.relatedTarget)) releasePreview(screen);
  });
  el.addEventListener("animationend", () => {
    el.style.animation = "none";
  }, { once: true });
  previewObserver.observe(screen);

  const haystack = [name, entry.display_model, entry.requested, entry.actual, entry.harness, entry.slug, entry.run, asked]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return { el, entry, model: name, haystack, badge };
}

function loadSimilarity(data, entries) {
  const slugs = entries.map((entry) => entry.slug).sort();
  if (JSON.stringify([...data.slugs].sort()) !== JSON.stringify(slugs)) {
    throw new Error("similarity.json does not match meta.json: run python3 bench/similarity.py");
  }
  data.slugs.forEach((a, i) => similarity.likeness.set(a, new Map(data.slugs.map((b, j) => [b, data.likeness[i][j]]))));
  similarity.entries = data.entries;
  similarity.validation = data.validation;
  similarity.scale = data.scale;
  // Until a visitor picks one, compare against the newest model: the one people come to ask about.
  const dated = entries.filter((entry) => entry.released != null);
  state.likeTo = dated.reduce((newest, entry) => (Date.parse(entry.released) > Date.parse(newest.released) ? entry : newest)).slug;
}

// The card title plus the qualifier that tells apart two cards with the same title.
function modelLabel(entry) {
  const qualifier = ui.labels.get(entry);
  return qualifier ? `${displayName(entry)} (${qualifier})` : displayName(entry);
}

function buildLikeSelect(entries) {
  const sorted = [...entries].sort((a, b) => byName(modelLabel(a), modelLabel(b)));
  for (const entry of sorted) {
    const option = h("option", "", modelLabel(entry));
    option.value = entry.slug;
    ui.likeSelect.append(option);
  }
  ui.likeSelect.addEventListener("change", () => sortLikeTo(ui.likeSelect.value));
}

function sortLikeTo(slug) {
  state.likeTo = slug;
  state.sort = "like";
  state.descending = true;
  applyFilters();
  ui.likeBanner.scrollIntoView({ block: "nearest", behavior: reducedMotion.matches ? "auto" : "smooth" });
}

function likeSection(entry, limit, scope) {
  const { scale, validation } = similarity;
  const section = h("section", "like-section");
  const head = h("div", "cab-why-head");
  head.append(h("p", "cab-panel-head", "MOST LIKE"));
  const button = h("button", "how-scored-toggle", "How measured?");
  button.type = "button";
  button.setAttribute("aria-expanded", "false");
  const tip = h("div", "how-scored-tip");
  tip.id = `like-${scope}-${entry.slug}`;
  button.setAttribute("aria-controls", tip.id);
  tip.append(
    h("p", "", "Likeness compares the source of two games on three layers. CODE: shared code sequences and names. STYLE: habits such as var or const, comments, quotes and line length. DECISIONS: design choices such as how the maze is stored, the game loop, keys, sound, fonts and colours."),
    h("p", "", "Each layer is a percentile among all pairs of games here: 90 means more alike than 90% of pairs. Likeness is the average of the three."),
    h("p", "", `Check: a model's closest match comes from its own company for ${validation.closest_is_sibling} of ${validation.models} models (${validation.sibling_in_top_3} have one in their top 3); chance would give about ${validation.by_chance}.`),
    h("p", "", `Scale: two models from the same company typically score ${scale.same_company_median}, two from different companies ${scale.other_company_median}. Most models here ran in Claude Code, which pulls every game a little toward Claude's style. Each model has one game, so treat a single match as a hint, not proof.`)
  );
  tip.hidden = true;
  button.addEventListener("click", () => {
    const open = tip.hidden;
    tip.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  });
  head.append(button, tip);
  section.append(head);

  const own = similarity.entries[entry.slug].traits;
  if (own.length) {
    const traits = h("p", "like-traits", "Habits: ");
    own.forEach((trait, i) => traits.append(i ? " · " : "", h("b", "", trait)));
    section.append(traits);
  }
  const legend = h("p", "like-legend");
  legend.append(h("span", "is-same", `same company ${scale.same_company_median}`), h("span", "", `different company ${scale.other_company_median}`));
  section.append(legend);

  const list = h("ol", "like-list");
  similarity.entries[entry.slug].closest.slice(0, limit).forEach((match, i) => {
    const target = entriesBySlug.get(match.slug);
    const row = h("li", "like-row");
    const name = h("span", "like-who");
    const link = h("a", "like-name", modelLabel(target));
    link.href = entryUrl(target);
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openPlay(target, link);
    });
    name.append(link, h("span", "like-company", companyOf(displayName(target))));
    const bar = h("div", "like-bar");
    bar.setAttribute("aria-hidden", "true");
    const fill = h("i");
    fill.style.width = `${match.likeness}%`;
    const same = h("b", "like-tick is-same");
    same.style.left = `${scale.same_company_median}%`;
    const other = h("b", "like-tick");
    other.style.left = `${scale.other_company_median}%`;
    bar.append(fill, same, other);
    const score = h("span", "like-num", String(match.likeness));
    score.setAttribute("aria-label", `likeness ${match.likeness}`);
    row.append(h("span", "like-rank", String(i + 1)), name, score, bar, statList("like-layers", LIKE_LAYERS.map(([key, label]) => [label, String(match[key])])));
    const why = h("div", "like-why");
    for (const shared of match.names) why.append(h("code", "like-chip is-name", shared));
    for (const trait of match.traits) why.append(h("span", "like-chip is-trait", trait));
    for (const choice of match.choices) why.append(h("span", "like-chip is-choice", choice));
    for (const color of match.colors) {
      const swatch = h("span", "like-swatch");
      swatch.style.background = color;
      swatch.title = `both use ${color}`;
      swatch.setAttribute("role", "img");
      swatch.setAttribute("aria-label", `both use colour ${color}`);
      why.append(swatch);
    }
    if (why.childElementCount) row.append(why);
    list.append(row);
  });
  section.append(list);
  return section;
}

function displayName(entry) {
  let name = shortName(entry.display_model).replace(/-(?:19|20)\d{6}$/, "").replace(/-build$/, "");
  name = name.replace(/-(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/, "");
  const effort = entry.effort ? `-${entry.effort}` : "";
  if (effort && name.endsWith(effort)) name = name.slice(0, -effort.length);
  if (!name) throw new Error(`Empty display name for ${entry.slug}`);
  return name;
}

function assertOneCardPerModelAndEffort(entries) {
  const seen = new Map();
  for (const entry of entries) {
    const key = `${displayName(entry)} ${entry.effort ?? "-"} effort`;
    const prior = seen.get(key);
    if (prior) throw new Error(`Duplicate model ${key}: ${prior} and ${entry.slug}`);
    seen.set(key, entry.slug);
  }
}

function assertEntry(entry) {
  for (const field of REQUIRED_FIELDS) {
    if (!(field in entry)) throw new Error(`${entry.slug}: missing ${field} in meta.json`);
  }
  if (!Number.isInteger(entry.html_bytes)) throw new Error(`${entry.slug}: html_bytes is not an integer`);
  if (entry.released !== null && Number.isNaN(Date.parse(entry.released))) {
    throw new Error(`${entry.slug}: released ${entry.released} is not a date`);
  }
  companyOf(displayName(entry));
  if (entry.score == null) return;
  for (const [key] of SCORE_CHECKS) {
    if (!SCORE_MARKS[entry.score_notes[key].mark]) throw new Error(`${entry.slug}: bad score_notes.${key}.mark`);
  }
}

function shortName(name) {
  return name.replace(/^[\w.-]+\//, "");
}

function collisionLabels(entries) {
  const counts = new Map();
  for (const entry of entries) counts.set(entry.display_model, (counts.get(entry.display_model) ?? 0) + 1);

  const labels = new Map();
  for (const entry of entries) {
    if (counts.get(entry.display_model) < 2) continue;
    const asked = entry.requested && shortName(entry.requested);
    if (entry.actual && asked && asked !== shortName(entry.display_model)) labels.set(entry, `asked ${asked}`);
  }

  const stillTied = new Map();
  for (const entry of entries) {
    if (counts.get(entry.display_model) < 2 || labels.has(entry)) continue;
    stillTied.set(entry.display_model, (stillTied.get(entry.display_model) ?? 0) + 1);
  }
  for (const entry of entries) {
    if (labels.has(entry)) continue;
    if ((stillTied.get(entry.display_model) ?? 0) > 1) labels.set(entry, entry.effort ? `${entry.effort} effort` : entry.slug);
  }
  return labels;
}

function companyOf(model) {
  const prefix = model.toLowerCase().match(/^[a-z]+/)?.[0];
  const company = COMPANIES[prefix];
  if (!company) throw new Error(`No company mapped for model ${model}`);
  return company;
}

function stripRows(entry) {
  const tokens = stripToken(entry);
  return [
    ["TIME", show(entry.duration_ms, formatDuration)],
    [tokens.label, show(tokens.value, formatCount)],
    ["THINK", show(entry.thinking_tokens, formatCount)],
    ["COST", show(entry.cost_usd, formatCost)],
  ];
}

function playRows(entry) {
  const rows = [
    ["TIME", show(entry.duration_ms, formatDuration)],
    ["COST", show(entry.cost_usd, formatCost)],
  ];
  if (entry.score != null) rows.push(["SCORE", `${entry.score}/100`, "score"]);
  return rows;
}

function stripToken(entry) {
  const total = entry.output_tokens == null && entry.tokens_total != null;
  return {
    label: total ? "TOTAL" : "OUT",
    value: total ? entry.tokens_total : entry.output_tokens,
  };
}

function detailRows(entry) {
  return [
    ["HARNESS", entry.harness],
    ["RELEASED", show(entry.released, formatReleased)],
    ["PHASE", show(entry.phase, String)],
    ["RUN", show(entry.run, String)],
    ["EFFORT", show(entry.effort, String)],
    ["REQUESTED", show(entry.requested, String)],
    ["ACTUAL", show(entry.actual, String)],
    ["WALL TIME", show(entry.duration_ms, formatDurationLong)],
    ["INPUT", show(entry.input_tokens, formatFull)],
    ...(entry.cached_input_tokens == null ? [] : [["CACHED", formatFull(entry.cached_input_tokens)]]),
    ...(entry.cache_write_tokens == null ? [] : [["CACHE WRITE", formatFull(entry.cache_write_tokens)]]),
    ["OUTPUT", show(entry.output_tokens, formatFull)],
    ["THINKING", show(entry.thinking_tokens, formatFull)],
    ["TOTAL", show(entry.tokens_total, formatFull)],
    ["COST", show(entry.cost_usd, formatCost)],
    ["HTML SIZE", formatBytes(entry.html_bytes)],
  ];
}

function scoreWhy(entry, scope) {
  const section = h("section", "cab-why");
  const head = h("div", "cab-why-head");
  const title = h("p", "cab-panel-head", `SCORE ${entry.score}/100`);
  if (entry.score_summary) title.append(h("span", "cab-why-summary", entry.score_summary));
  head.append(title);
  appendHowScored(head, `how-${scope}-${entry.slug}`);
  const list = h("ul", "cab-checks");
  for (const [key, label, points] of SCORE_CHECKS) {
    const { mark, note } = entry.score_notes[key];
    const [glyph, fallback] = SCORE_MARKS[mark];
    const item = h("li", `cab-check is-${mark}`);
    const name = h("span", "cab-check-name", label);
    name.append(h("span", "cab-check-pts", ` /${points}`));
    const markEl = h("span", "cab-check-mark", glyph);
    markEl.setAttribute("role", "img");
    markEl.setAttribute("aria-label", fallback);
    item.append(markEl, name, h("span", "cab-check-note", note || fallback));
    list.append(item);
  }
  section.append(head, list);
  return section;
}

function appendHowScored(head, tipId) {
  const button = h("button", "how-scored-toggle", "How scored?");
  button.type = "button";
  button.setAttribute("aria-expanded", "false");
  const tip = h("div", "how-scored-tip");
  tip.id = tipId;
  button.setAttribute("aria-controls", tip.id);
  const [before, after] = SCORE_BY.split("Opus 5.5");
  const credit = h("p");
  credit.append(before, h("strong", "", "Opus 5.5"), after);
  tip.append(
    credit,
    h("p", "", "Method: a 90 s automated play test plus a source and maze audit of each game."),
    h("p", "", SCORE_RUBRIC),
    h("p", "", SCORE_V4)
  );
  tip.hidden = true;
  button.addEventListener("click", () => {
    const open = tip.hidden;
    tip.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  });
  head.append(button, tip);
}

function detailsContent(entry) {
  const content = h("div", "details-content");
  const score = h("div", "details-score");
  if (entry.score != null) score.append(scoreWhy(entry, "play"));
  else score.append(h("p", "cab-panel-head", "NOT SCORED YET"));
  const run = h("div", "details-run");
  run.append(h("p", "cab-panel-head", "RUN DATA"), statList("cab-detail-list", detailRows(entry)));
  const like = likeSection(entry, 5, "play");
  like.classList.add("details-like");
  content.append(score, run, like);
  if (entry.note) {
    const notes = h("div", "details-notes");
    notes.append(h("p", "cab-panel-head", "RUN NOTES"), h("p", "", entry.note));
    content.append(notes);
  }
  return content;
}

function openDetails() {
  const entry = ui.playEntry;
  ui.detailsName.textContent = displayName(entry);
  ui.detailsHarness.textContent = entry.harness;
  ui.detailsBody.replaceChildren(detailsContent(entry));
  ui.details.showModal();
  ui.details.querySelector(".details-close").focus();
}

function statList(className, rows) {
  const list = h("dl", className);
  for (const [label, value, field] of rows) {
    const cell = h("div", "cab-stat");
    const dd = h("dd", value == null ? "is-empty" : "", value ?? "—");
    if (field) dd.dataset.field = field;
    cell.append(h("dt", "", label), dd);
    list.append(cell);
  }
  return list;
}

function buildModelFilter() {
  const counts = new Map();
  for (const card of cards) counts.set(card.model, (counts.get(card.model) ?? 0) + 1);

  const groups = new Map();
  for (const model of [...counts.keys()].sort(byName)) {
    const company = companyOf(model);
    if (!groups.has(company)) groups.set(company, []);
    groups.get(company).push(model);
  }

  for (const company of [...groups.keys()].sort(byName)) {
    const group = h("fieldset", "models-group");
    group.append(h("legend", "models-company", company));
    for (const model of groups.get(company)) {
      const box = h("input");
      box.type = "checkbox";
      box.value = model;
      const option = h("label", "models-option");
      option.append(box, h("span", "models-name", model), h("span", "models-count", String(counts.get(model))));
      group.append(option);
    }
    ui.modelsList.append(group);
  }
}

function setModelsOpen(open) {
  ui.modelsPanel.hidden = !open;
  ui.modelsToggle.setAttribute("aria-expanded", String(open));
  if (!open) return;
  const top = ui.modelsPanel.getBoundingClientRect().top;
  ui.modelsPanel.style.maxHeight = `${Math.max(160, window.innerHeight - top - 12)}px`;
}

function bindEvents() {
  ui.search.addEventListener("input", () => {
    state.query = ui.search.value;
    applyFilters();
  });

  ui.modelsToggle.addEventListener("click", () => setModelsOpen(ui.modelsPanel.hidden));

  ui.modelsList.addEventListener("change", (event) => {
    const box = event.target;
    if (box.checked) state.models.add(box.value);
    else state.models.delete(box.value);
    applyFilters();
  });

  ui.modelsClear.addEventListener("click", () => {
    state.models.clear();
    applyFilters();
  });

  ui.models.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || ui.modelsPanel.hidden) return;
    setModelsOpen(false);
    ui.modelsToggle.focus();
  });

  document.addEventListener("click", (event) => {
    if (!ui.models.contains(event.target)) setModelsOpen(false);
  });

  ui.sortKeys.addEventListener("click", (event) => {
    const button = event.target.closest("[data-sort]");
    if (!button) return;
    const key = button.dataset.sort;
    if (key === state.sort) state.descending = !state.descending;
    else {
      state.sort = key;
      state.descending = SORT_DESCENDING_FIRST[key];
    }
    applyFilters();
  });

  document.querySelector(".game-over-reset").addEventListener("click", () => {
    ui.search.value = "";
    state.query = "";
    state.models.clear();
    applyFilters();
    ui.search.focus();
  });

  ui.playBack.addEventListener("click", requestClosePlay);
  ui.detailsToggle.addEventListener("click", openDetails);
  ui.details.querySelector(".details-close").addEventListener("click", () => ui.details.close());
  // Browsers restore focus unreliably here (WebKit leaves it on the hidden close button).
  // Skip it when the close came from switching games, which already focused BACK.
  ui.details.addEventListener("close", () => {
    const focus = document.activeElement;
    if (focus === document.body || ui.details.contains(focus)) ui.detailsToggle.focus();
  });
  // A click on the dialog itself, not its box, is a click on the backdrop.
  ui.details.addEventListener("click", (event) => {
    if (event.target === ui.details) ui.details.close();
  });

  addEventListener("popstate", syncPlayFromHash);

  document.addEventListener("keydown", (event) => {
    // Escape in the details dialog closes only the dialog (the browser does that).
    if (event.key === "Escape" && !ui.play.hidden && !ui.details.open) {
      event.preventDefault();
      requestClosePlay();
      return;
    }
    if (event.key !== "/" || event.target.closest("input, textarea, [contenteditable]")) return;
    event.preventDefault();
    ui.search.focus();
  });
}

function applyFilters() {
  const terms = state.query.toLowerCase().split(/\s+/).filter(Boolean);
  const ordered = sortedCards();
  orderGrid(ordered);

  let shown = 0;
  for (const card of ordered) {
    const visible = cardMatches(card, terms);
    card.el.hidden = !visible;
    if (visible) shown += 1;
  }

  syncModels();
  syncSort();
  ui.count.textContent = `${shown} / ${cards.length}`;
  ui.gameOver.hidden = shown > 0;
  schedulePreviews();
}

function orderGrid(ordered) {
  const kids = ui.grid.children;
  if (ordered.length === kids.length && ordered.every((card, i) => card.el === kids[i])) return;
  ui.grid.append(...ordered.map((card) => card.el));
}

function cardMatches(card, terms) {
  const modelOk = !state.models.size || state.models.has(card.model);
  return modelOk && terms.every((term) => card.haystack.includes(term));
}

function syncModels() {
  for (const box of ui.modelBoxes) box.checked = state.models.has(box.value);
  const picked = [...state.models];
  if (!picked.length) ui.modelsValue.textContent = "All";
  else if (picked.length === 1) ui.modelsValue.textContent = picked[0];
  else ui.modelsValue.textContent = `${picked.length} models`;
  ui.modelsToggle.classList.toggle("is-active", picked.length > 0);
  ui.modelsClear.disabled = !picked.length;
}

function sortedCards() {
  const valueOf = SORT_VALUE[state.sort];
  const direction = state.descending ? -1 : 1;
  return cards
    .map((card, index) => ({ card, index, value: valueOf(card.entry) }))
    .sort((a, b) => compareMetric(a, b, direction))
    .map((item) => item.card);
}

function compareMetric(a, b, direction) {
  const aMissing = a.value == null;
  const bMissing = b.value == null;
  if (aMissing || bMissing) {
    if (aMissing && bMissing) return a.index - b.index;
    return aMissing ? 1 : -1;
  }
  if (a.value !== b.value) return (a.value - b.value) * direction;
  return a.index - b.index;
}

function syncLike() {
  const on = state.sort === "like";
  document.documentElement.classList.toggle("is-like-sort", on);
  ui.likeSelect.hidden = !on;
  ui.likeBanner.hidden = !on;
  if (!on) return;
  ui.likeSelect.value = state.likeTo;
  const name = modelLabel(entriesBySlug.get(state.likeTo));
  const { same_company_median: same, other_company_median: other } = similarity.scale;
  ui.likeBanner.replaceChildren(
    "Sorted by how alike each game's code, style and design choices are to ",
    h("strong", "", name),
    `. For scale, two models from the same company typically score ${same} and two from different companies ${other}.`
  );
  const anchorCard = cards.find((card) => card.entry.slug === state.likeTo);
  if (anchorCard.el.hidden) ui.likeBanner.append(` ${name}'s own card is hidden by the current search or model filter.`);
  for (const card of cards) {
    const anchor = card.entry.slug === state.likeTo;
    card.el.classList.toggle("is-like-anchor", anchor);
    card.badge.replaceChildren(anchor ? h("b", "", "★") : h("b", "", String(similarity.likeness.get(state.likeTo).get(card.entry.slug))), anchor ? " THIS" : " LIKE");
  }
}

function syncSort() {
  syncLike();
  for (const button of ui.sortKeyButtons) {
    const key = button.dataset.sort;
    const active = key === state.sort;
    const descending = active ? state.descending : SORT_DESCENDING_FIRST[key];
    const [direction, name] = SORT_DIR[key][descending ? 1 : 0];
    button.replaceChildren(button.dataset.label);
    if (active) button.append(h("span", "chip-dir", direction));
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", active ? `${button.dataset.label}: ${name}. Press again to reverse.` : `Sort by ${button.dataset.label.toLowerCase()}: ${name}`);
  }
}

function holdPreview(screen) {
  hoveredScreen = screen;
  schedulePreviews();
}

function releasePreview(screen) {
  if (hoveredScreen !== screen) return;
  hoveredScreen = null;
  schedulePreviews();
}

function schedulePreviews() {
  if (document.documentElement.classList.contains("is-playing")) {
    for (const screen of [...mountedScreens]) unmountPreview(screen);
    return;
  }

  if (scrolling) {
    for (const screen of mountedScreens) freezePreview(screen);
    return;
  }

  const live = new Set(reducedMotion.matches ? [] : liveScreens());
  for (const screen of [...mountedScreens]) {
    if (!visibleScreens.has(screen) || screen.closest(".cab").hidden) unmountPreview(screen);
  }
  // One game per pass: each mount parses and boots a whole game, and a row of them at once drops frames.
  const waiting = [...visibleScreens.keys()]
    .filter((screen) => !screen.closest(".cab").hidden && !mountedScreens.has(screen))
    .sort((a, b) => live.has(b) - live.has(a));
  if (waiting.length) mountPreview(waiting[0]);
  clearTimeout(mountTimer);
  if (waiting.length > 1) mountTimer = setTimeout(schedulePreviews, MOUNT_GAP_MS);
  for (const screen of mountedScreens) {
    if (live.has(screen)) thawPreview(screen);
    else freezePreview(screen);
  }
}

function liveScreens() {
  const ranked = [...visibleScreens.entries()]
    .filter(([screen]) => !screen.closest(".cab").hidden)
    .sort((a, b) => b[1] - a[1]);
  const picked = [];
  const hoveredHidden = !hoveredScreen || hoveredScreen.closest(".cab").hidden || !visibleScreens.has(hoveredScreen);
  if (!hoveredHidden) picked.push(hoveredScreen);
  for (const [screen] of ranked) {
    if (picked.length >= MAX_LIVE) break;
    if (!picked.includes(screen)) picked.push(screen);
  }
  return picked;
}

function mountPreview(screen) {
  if (screen.querySelector("iframe")) return;
  const frame = document.createElement("iframe");
  frame.src = screen.dataset.src;
  frame.title = screen.dataset.title;
  frame.tabIndex = -1;
  frame.setAttribute("scrolling", "no");
  frame.addEventListener(
    "load",
    () => {
      frame.classList.add("is-live");
      installPause(frame);
      if (scrolling || reducedMotion.matches || !liveScreens().includes(screen)) freezePreview(screen);
    },
    { once: true }
  );
  mountedScreens.add(screen);
  screen.prepend(frame);
}

function unmountPreview(screen) {
  mountedScreens.delete(screen);
  screen.querySelector("iframe")?.remove();
}

function installPause(frame) {
  const win = frame.contentWindow;
  if (win.__galleryResume) return;
  const native = win.requestAnimationFrame.bind(win);
  const queue = [];
  const root = win.document.documentElement;
  const style = win.document.createElement("style");
  style.textContent = "html.gallery-paused, html.gallery-paused * { animation-play-state: paused !important; }";
  root.append(style);
  win.__galleryPaused = false;
  win.requestAnimationFrame = (callback) => {
    if (!win.__galleryPaused) return native(callback);
    queue.push(callback);
    return 0;
  };
  win.__galleryResume = () => {
    if (!win.__galleryPaused) return;
    win.__galleryPaused = false;
    root.classList.remove("gallery-paused");
    for (const callback of queue.splice(0)) native(callback);
  };
  win.__galleryPause = () => {
    win.__galleryPaused = true;
    root.classList.add("gallery-paused");
  };
}

function freezePreview(screen) {
  screen.querySelector("iframe")?.contentWindow?.__galleryPause?.();
}

function thawPreview(screen) {
  screen.querySelector("iframe")?.contentWindow?.__galleryResume?.();
}

function formatDuration(ms) {
  const seconds = ms / 1000;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = seconds / 60;
  return minutes < 10 ? `${minutes.toFixed(1)}m` : `${Math.round(minutes)}m`;
}

function formatDurationLong(ms) {
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes ? `${minutes}m ${String(seconds).padStart(2, "0")}s` : `${seconds}s`;
}

function formatCount(n) {
  if (n < 1000) return String(n);
  return n < 10000 ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n / 1000)}k`;
}

function formatFull(n) {
  return n.toLocaleString("en-US");
}

function formatCost(usd) {
  return `$${usd.toFixed(2)}`;
}

function formatReleased(date) {
  return new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function formatBytes(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function show(value, format) {
  return value == null ? null : format(value);
}

function entryUrl(entry) {
  return `./entries/${entry.slug}.html`;
}

function cardFromHash() {
  const slug = decodeURIComponent(location.hash.replace(/^#/, ""));
  if (!slug) return null;
  return cards.find((card) => card.entry.slug === slug) ?? null;
}

function openPlay(entry, returnEl) {
  // Switching games from inside the play screen keeps the gallery card Back should return to.
  if (ui.play.hidden) playReturn = returnEl;
  history.pushState({ play: entry.slug }, "", `#${entry.slug}`);
  showPlay(entry);
}

function requestClosePlay() {
  const pushed = history.state?.play;
  // Drop the game frame before history.back(). iOS Safari otherwise
  // commits the iframe's about:blank document as the top-level page.
  closePlaySurface();
  if (pushed) {
    history.back();
    return;
  }
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  finishClose();
}

function syncPlayFromHash() {
  const card = cardFromHash();
  if (card) {
    showPlay(card.entry);
    return;
  }
  closePlaySurface();
  finishClose();
}

function showPlay(entry) {
  // Back/forward can switch games under an open dialog; never show the old game's details.
  if (ui.details.open) ui.details.close();
  const name = displayName(entry);
  ui.playName.textContent = name;
  ui.playName.title = name;
  ui.playEntry = entry;
  const stats = statList("play-stats", playRows(entry));
  stats.title = "Score and run details";
  stats.addEventListener("click", openDetails);
  ui.playStats.replaceWith(stats);
  ui.playStats = stats;
  if (ui.play.hidden) ui.scrollY = window.scrollY;
  ui.play.hidden = false;
  document.documentElement.classList.add("is-playing");
  for (const el of ui.gallery) el.inert = true;
  const src = entryUrl(entry);
  if (ui.playFrame?.dataset.src !== src) {
    mountPlayFrame(src, `${name} game`);
    // Wooten Labs' tracker (wooten-labs.com/w.js), added to this page when it is published there.
    window.wl?.track("play_entry", { entry_slug: entry.slug, entry_name: name });
  }
  for (const screen of [...mountedScreens]) unmountPreview(screen);
  ui.playBack.focus();
}

function mountPlayFrame(src, title) {
  ui.playFrame?.remove();
  const frame = document.createElement("iframe");
  frame.className = "play-frame";
  frame.title = title;
  frame.dataset.src = src;
  ui.play.append(frame);
  // Replace the frame's initial document so this load is not its own
  // session-history entry. Assigning iframe.src pushes one, and the
  // matching src="about:blank" on close turns the gallery white on iOS.
  frame.contentWindow.location.replace(new URL(src, location.href).href);
  ui.playFrame = frame;
}

function closePlaySurface() {
  if (ui.details.open) ui.details.close();
  ui.play.hidden = true;
  document.documentElement.classList.remove("is-playing");
  for (const el of ui.gallery) el.inert = false;
  ui.playFrame?.remove();
  ui.playFrame = null;
}

function finishClose() {
  const returnEl = playReturn;
  playReturn = null;
  returnEl?.focus();
  if (ui.scrollY != null) {
    window.scrollTo(0, ui.scrollY);
    ui.scrollY = null;
  }
  schedulePreviews();
}

function ghostIcon() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG_NS, "use");
  use.setAttribute("href", "#ghost");
  svg.append(use);
  return svg;
}

function h(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}
