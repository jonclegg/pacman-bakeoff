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
  prelude: "OpenEuroLLM",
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
const SCORE_BY = "Scored by Opus 5.5 from reviewing the live games on this site (2026-09-28), not by the models themselves. Since 2026-10-13 (v3), minor Controls and Sound issues cost less. v4 (also 2026-10-13) adds visual accuracy and arcade extras. v5 (2026-12-04) measures whether Pac-Man and the ghosts fit the corridors.";
const SCORE_RUBRIC = `100 points: ${SCORE_CHECKS.map(([, label, points]) => `${label} ${points}`).join(" · ")}.`;
const LIKE_LAYERS = [
  ["code", "code"],
  ["style", "style"],
  ["decisions", "design choices"],
];
const SCORE_V4 = "v4, for games with no major issue: minus up to 22 for looking unlike the 1980 arcade game (maze 6 · ghosts 6 · Pac-Man 4 · HUD 4 · dots 2, judged blind from screenshots; since v5 a Pac-Man wider than the corridor (fit above 1.0) or a ghost a little wider (above 1.05), measured from the screenshots, costs at least the minor deduction for that check, or the major one above 1.15 (Pac-Man) or 1.2 (ghosts), and a Pac-Man or ghost under 1.2 dot spacings across (the arcade's are about 1.6 and 1.75) costs the minor one), plus up to 8 for verified arcade extras (bonus fruit 3 · attract screen 2 · pixel-art 1 · level-clear flash 1 · intermission 1). Capped at 100.";

const state = { query: "", models: new Set(), sort: "score", descending: true };
// entries/similarity.json, written by bench/similarity.py: each entry's five closest matches.
const similarity = { closest: null, levels: null, validation: null };
const entriesBySlug = new Map();
const SORT_VALUE = {
  score: (entry) => entry.score,
  cost: (entry) => entry.cost_usd,
  time: (entry) => entry.duration_ms,
  tokens: (entry) => stripToken(entry).value,
  released: (entry) => (entry.released == null ? null : Date.parse(entry.released)),
};
// The direction a sort key starts in when first picked: the most useful end first.
const SORT_DESCENDING_FIRST = { score: true, cost: false, time: false, tokens: false, released: true };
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
  assertOneCardPerModel(entries);
  for (const entry of entries) entriesBySlug.set(entry.slug, entry);
  const similarityResponse = await fetch("./entries/similarity.json");
  if (!similarityResponse.ok) throw new Error(`similarity.json: HTTP ${similarityResponse.status}`);
  loadSimilarity(await similarityResponse.json(), entries);

  const harnesses = [...new Set(entries.map(cardHarness))];
  const colors = new Map(harnesses.map((harness, i) => [harness, HARNESS_COLORS[i % HARNESS_COLORS.length]]));

  cards = entries.map((entry, i) => buildCard(entry, i, colors.get(cardHarness(entry))));
  ui.grid.append(...cards.map((card) => card.el));
  buildModelFilter();
  ui.modelBoxes = [...ui.modelsList.querySelectorAll("input")];
  bindEvents();
  applyFilters();
  const playing = cardFromHash();
  if (playing) showPlay(playing.entry);
}

// The card names only the agent harness ("Gemini API (proxy) / Claude Code" shows as "Claude Code");
// the full route stays in the details panel.
function cardHarness(entry) {
  return entry.harness.split(" / ").at(-1);
}

function buildCard(entry, index, color) {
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
  harness.append(ghostIcon(), document.createTextNode(cardHarness(entry)));
  const scored = entry.score != null;
  const score = h("span", "cab-score");
  score.setAttribute("aria-label", scored ? `Score ${entry.score} of 100` : "Not scored yet");
  score.append(h("b", "", scored ? String(entry.score) : "—"), document.createTextNode("/100"));
  top.append(harness, score);

  const link = h("a", "cab-link", name);
  link.href = entryUrl(entry);
  link.append(h("span", "visually-hidden", ` (${entry.harness}, play)`));
  link.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openPlay(entry, link);
  });
  const title = h("h3", "cab-model");
  title.append(link);

  const body = h("div", "cab-body");
  body.append(top, title);

  const tags = h("div", "cab-tags");
  if (entry.phase != null) tags.append(h("span", "cab-tag", `PHASE ${entry.phase}`));
  tags.append(h("span", "cab-tag", formatBytes(entry.html_bytes)));

  const details = h("details", "cab-details");
  const panel = h("div", "cab-detail-panel");
  if (scored) panel.append(scoreWhy(entry, "card"));
  panel.append(h("p", "cab-panel-head", "RUN DATA"), statList("cab-detail-list", detailRows(entry)));
  details.append(h("summary", "cab-details-toggle", "SCORE + RUN DATA"), panel);

  body.append(tags, statList("cab-stats", stripRows(entry)), details);
  el.append(screen, body);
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

  const haystack = [name, entry.display_model, entry.requested, entry.actual, entry.harness, entry.slug, entry.run]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return { el, entry, model: name, haystack };
}

function loadSimilarity(data, entries) {
  const slugs = entries.map((entry) => entry.slug).sort();
  if (JSON.stringify([...data.slugs].sort()) !== JSON.stringify(slugs)) {
    throw new Error("similarity.json does not match meta.json: run python3 bench/similarity.py");
  }
  similarity.closest = data.closest;
  similarity.levels = data.levels;
  similarity.validation = data.validation;
}

// A level instead of the raw percentile: a model's best match is nearly always near the top of all pairs,
// so the number reads as "almost identical". The levels are set by pairs of models from one company.
function likeLevel(likeness) {
  const { very_close: veryClose, close } = similarity.levels;
  if (likeness >= veryClose) return [3, "Very close"];
  if (likeness >= close) return [2, "Close"];
  return [1, "Typical"];
}

function likeMeter(likeness) {
  const [dots, label] = likeLevel(likeness);
  const meter = h("span", `like-level is-${dots}`);
  const pips = h("span", "like-pips");
  pips.setAttribute("aria-hidden", "true");
  for (let i = 1; i <= 3; i++) pips.append(h("i", i <= dots ? "is-on" : ""));
  meter.append(pips, h("span", "like-level-label", label));
  return meter;
}

// Which of the three layers agree, in one sentence.
function likeLayers(match) {
  const join = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]);
  const alike = LIKE_LAYERS.filter(([key]) => match[key] >= 80).map(([, label]) => label);
  const differ = LIKE_LAYERS.filter(([key]) => match[key] < 55).map(([, label]) => label);
  if (!alike.length) return differ.length ? `Partly alike; ${join(differ)} differ` : "Somewhat alike in everything, strongly in nothing";
  const sentence = `${join(alike)} alike`;
  return `${sentence[0].toUpperCase()}${sentence.slice(1)}${differ.length ? `; ${join(differ)} differ` : ""}`;
}

// The strongest piece of evidence: names only these two coined, else a rare shared choice, else shared habits.
// Some pairs have none of these; their row shows only the layer sentence.
function likeEvidence(match) {
  if (match.names.length) {
    const shown = match.names.slice(0, 3);
    const line = h("p", "like-evidence", "Both coin ");
    shown.forEach((name, i) => line.append(i ? ", " : "", h("code", "", name)));
    if (match.names.length > shown.length) line.append(` +${match.names.length - shown.length}`);
    return line;
  }
  if (match.choices.length) return h("p", "like-evidence", `Both: ${match.choices.slice(0, 2).join(", ")}`);
  if (match.traits.length) return h("p", "like-evidence", `Same habits: ${match.traits.join(", ")}`);
  return null;
}

function likeSection(entry) {
  const { levels, validation } = similarity;
  const section = h("section", "like-section");
  const head = h("div", "cab-why-head");
  head.append(h("p", "cab-panel-head", "MOST LIKE"));
  const button = h("button", "how-scored-toggle", "How measured?");
  button.type = "button";
  button.setAttribute("aria-expanded", "false");
  const tip = h("div", "how-scored-tip");
  tip.id = `like-${entry.slug}`;
  button.setAttribute("aria-controls", tip.id);
  tip.append(
    h("p", "", "Likeness compares the source of two games on three layers. Code: shared code sequences and names. Style: habits such as var or const, comments, quotes and line length. Design choices: how the maze is stored, the game loop, keys, sound, fonts and colours."),
    h("p", "", `Very close: closer than 9 in 10 pairs of models from the same company (likeness ${levels.very_close}+). Close: at least as close as such pairs usually are (${levels.close}+). Typical: less close than most same-company pairs. Likeness is the average of the three layers, each a percentile among all pairs of games here.`),
    h("p", "", `Check: a model's closest match comes from its own company for ${validation.closest_is_sibling} of ${validation.models} models; chance would give about ${validation.by_chance}. Most models ran in Claude Code, which pulls every game a little toward Claude's style, and each model has one game, so treat a match as a hint, not proof.`)
  );
  tip.hidden = true;
  button.addEventListener("click", () => {
    const open = tip.hidden;
    tip.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  });
  head.append(button, tip);
  section.append(head);

  const list = h("ol", "like-list");
  for (const match of similarity.closest[entry.slug]) {
    const target = entriesBySlug.get(match.slug);
    const row = h("li", "like-row");
    const top = h("div", "like-top");
    const link = h("a", "like-name", displayName(target));
    link.href = entryUrl(target);
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openPlay(target, link);
    });
    top.append(link, h("span", "like-company", companyOf(displayName(target))), likeMeter(match.likeness));
    row.append(top, h("p", "like-layers", likeLayers(match)));
    const evidence = likeEvidence(match);
    if (evidence) row.append(evidence);
    list.append(row);
  }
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

// One card per model, run at high effort: a second effort or harness of the same model is noise.
function assertOneCardPerModel(entries) {
  const seen = new Map();
  for (const entry of entries) {
    const name = displayName(entry);
    const prior = seen.get(name);
    if (prior) throw new Error(`Duplicate model ${name}: ${prior} and ${entry.slug}`);
    seen.set(name, entry.slug);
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
  const like = likeSection(entry);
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

function syncSort() {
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
  // A fresh open hands the keyboard to the game; switching games keeps focus on BACK (see mountPlayFrame).
  const freshOpen = ui.play.hidden;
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
    mountPlayFrame(src, `${name} game`, freshOpen);
    // Wooten Labs' tracker (wooten-labs.com/w.js), added to this page when it is published there.
    window.wl?.track("play_entry", { entry_slug: entry.slug, entry_name: name });
  }
  for (const screen of [...mountedScreens]) unmountPreview(screen);
  ui.playBack.focus();
}

function mountPlayFrame(src, title, focusOnLoad = false) {
  ui.playFrame?.remove();
  const frame = document.createElement("iframe");
  frame.className = "play-frame";
  frame.title = title;
  frame.dataset.src = src;
  frame.addEventListener("load", () => {
    const win = frame.contentWindow;
    // Chrome fires a load for the initial about:blank document; wait for the game's own page.
    if (ui.playFrame !== frame || !win || win.location.href === "about:blank") return;
    keepPlayFrameFocusable(frame);
    if (focusOnLoad) focusPlayFrame(frame);
  });
  ui.play.append(frame);
  // Replace the frame's initial document so this load is not its own
  // session-history entry. Assigning iframe.src pushes one, and the
  // matching src="about:blank" on close turns the gallery white on iOS.
  frame.contentWindow.location.replace(new URL(src, location.href).href);
  ui.playFrame = frame;
}

// Gives the keyboard to the game, but only while focus is still on BACK (or nowhere): a
// reader who has already moved on, to DETAILS or a Tab stop, keeps their place.
function focusPlayFrame(frame) {
  const active = document.activeElement;
  if (active && active !== document.body && active !== ui.playBack) return;
  frame.focus({ preventScroll: true });
  frame.contentWindow?.focus();
}

// Some games cancel pointerdown on their own screen, which also cancels the browser's focus
// change, so a click would leave focus on BACK and the arrow keys would never reach the game.
// A capture listener on the game's window refocuses the frame before the game sees the click.
function keepPlayFrameFocusable(frame) {
  const win = frame.contentWindow;
  win.addEventListener(
    "pointerdown",
    () => {
      if (document.activeElement !== frame) frame.focus({ preventScroll: true });
      win.focus();
    },
    true
  );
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
