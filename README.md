# Pac-Man bake-off

Models and harnesses recreate Pac-Man from one short prompt. Compare entries by model, harness, cost, time, tokens, and HTML size.

**Live site:** [https://wooten-labs.com/pacman-bench/](https://wooten-labs.com/pacman-bench/) (also at [https://jonclegg.github.io/pacman-bakeoff/](https://jonclegg.github.io/pacman-bakeoff/))

**Dev preview:** [https://jonclegg.github.io/pacman-bakeoff/dev/](https://jonclegg.github.io/pacman-bakeoff/dev/) (serves the `dev` branch; GitHub Pages only)

Each card opens a playable HTML entry. On the play screen, DETAILS (or a click on the stats) shows the score breakdown, run data and run notes. The gallery has one card per model, run at high effort; the effort shows only under Run data. `bench/add_entry.py` refuses a run at any other effort. Stats come from harness transcripts where available (wall time, tokens, cost estimates). A dash means that run did not record the number.

Scores (out of 100) come from Opus 5.5's 2026-09-28 re-test of the live games on this site: a 90 s automated play test plus a source and maze audit. The rubric is Controls 20, Ghosts 25, Pac-Man stuck 20, Maze 20, Sound 15. Since 2026-10-13 the v3 rule (`bench/scoring/v3.md`) adds 2 points back for each minor Controls or Sound mark on cards with no major mark. The v4 rule (`bench/scoring/v4.md`) then, on the same cards, deducts up to 22 points for visual differences from the 1980 arcade game (maze, ghosts, Pac-Man, dots, HUD; judged blind from screenshots) and adds up to 8 for verified arcade extras (bonus fruit, attract screen, pixel-art rendering, level-clear flash, intermission), capped at 100. Since 2026-12-04 the v5 rule (`bench/scoring/v5.md`) also measures whether Pac-Man and the ghosts fit the corridors: A Pac-Man wider than the corridor (fit above 1.0) or a ghost a little wider (above 1.05), measured from the screenshots, costs at least the minor deduction for that check, or the major one above 1.15 (Pac-Man) or 1.2 (ghosts), and a Pac-Man or ghost under 1.2 dot spacings across (the arcade's are about 1.6 and 1.75) costs the minor one. Each entry's `score` and per-check `score_notes` live in `entries/meta.json`. The gallery sorts by score, highest first (or by cost, time, tokens or model release date), and shows the per-check notes under a card's details.

Likeness says which models write their game most alike. `bench/similarity.py` compares every pair of games on three layers: code (shared code sequences and names), style (habits such as `var` vs `const`, comments, quotes, line length) and design decisions (maze encoding, game loop, keys, sound, fonts, colours). Each layer is a percentile among all pairs, and likeness is their average. As a check, a model's closest match comes from its own company for 23 of the 49 models that have a sibling here, against about 5 by chance. Only the play screen's DETAILS shows it: the five closest models, each as a level rather than a number, because a model's best match nearly always ranks near the top of all pairs and a raw 87 reads as "almost identical". The levels come from pairs of models from the same company: **Very close** is closer than 9 in 10 of them (likeness 95+), **Close** is at least their median (73+), and anything lower is **Typical**. Each row also says which layers agree and, when there is one, gives a piece of evidence (names only those two games coined, a rare shared choice, or shared habits). Most models ran in Claude Code, which pulls every game a little toward Claude's style, and each model has one game, so a single match is a hint, not proof. The numbers live in `entries/similarity.json`.

`gpt-6-astra`, `gpt-6-sol`, and `gpt-6-luna` are Codex reruns with API-key auth, not the earlier ChatGPT Plus sessions. `cost_usd` is OpenAI's published Standard rate card applied to each response's captured usage.

`gpt-5.6-sol` and `muse-spark-1.3` are fresh blind Cursor Cloud reruns. Card titles drop the effort suffix; the requested spawn slugs `gpt-5.6-sol-high` and `muse-spark-1.3-high` stay under Run data. A 2026-09-28 rescan of the Ultra usage export still has no events for those agent ids, and the cell transcripts have no token counts, so tokens and cost stay blank. Nearby charges on the orchestrator that spawned them were not copied.

`claude-sonnet-5-5` is an OpenRouter Claude Code run. The card title is `claude-sonnet-5.5`. Requested `anthropic/claude-sonnet-5.5`; OpenRouter served `anthropic/claude-sonnet-5.5-20260928`, which stays under Run data. It is not the first-party `claude-sonnet-5` card.

`claude-fable-5-2` is not a Pac-Man clone. In its first-party Claude Code fair cell the model declined to recreate the game's name, characters, maze and look, and built an original maze chase with the same mechanics instead (Glimmer Grove: a firefly, four spiders and a hedge maze). The card is that game, unedited. It scores well on the mechanics checks and takes the full v4 visual deduction, since nothing on screen is drawn as the arcade game.

## Dev preview

`.github/workflows/pages.yml` deploys GitHub Pages on every push to `main` or `dev`. Each deploy publishes `main` at the site root and `dev` under `/dev/`, so the preview never replaces production.

To preview a branch, push it to `dev` and wait for the "Deploy Pages" run to finish:

```sh
git push --force origin my-branch:dev
```

Check the gallery at `/dev/`, then merge the branch to `main` as usual. To reset the preview to production, run `git push --force origin main:dev`.

One-time setup (repo admin):

1. Create the branch: `git push origin main:dev`.
2. Settings → Environments → `github-pages` → Deployment branches: add `dev`.
3. Settings → Pages → Source: **GitHub Actions**.
4. Actions → "Deploy Pages" → Run workflow on `main`.

## wooten-labs.com

Every push to `main` also uploads the gallery to [wooten-labs.com/pacman-bench/](https://wooten-labs.com/pacman-bench/): `.github/workflows/wooten-labs.yml` runs the tests, then adds the site's `/w.js` analytics tag to `index.html`, syncs `index.html`, `arcade.css`, `arcade.js` and `entries/` to `s3://wooten-labs-site-423173602168/pacman-bench/` (deleting files no longer in `main`), and clears that path in CloudFront distribution `E3NNL0QRWXIH24`. It signs in to AWS (account 423173602168) as the IAM role `GitHubActions-PacmanBench`, which only this repo's `main` branch can assume (the repo sends GitHub's ID-based token subject, so the trust policy names `repo:jonclegg@5744185/pacman-bakeoff@1391736701:ref:refs/heads/main`) and which can only write under `pacman-bench/` and clear that distribution's cache. The `dev` preview stays on GitHub Pages only.

## Adding a model

Agents (Claude Code, Grok bot, others): start with `AGENTS.md`.

In Claude Code, point at the model (name, API id, or announcement link) and ask to add it. The project skill `.claude/skills/add-model/SKILL.md` runs the whole loop: fair-cell run, entry, dev deploy, v2 scoring, analysis, then asks before promoting to `main`.

The pieces, if you run them by hand:

- `bench/run_cell.py` runs one harness and model in a fresh sandboxed cell with `bench/prompts/pacman.md` and writes `~/.pacbake/runs/<run_name>/`.
- `bench/or_proxy.py` pins OpenRouter requests to the vendor's own provider (run with `PACBAKE_OR_BASE_URL`).
- `bench/add_entry.py` reads that run's transcript for time, tokens and cost, copies the HTML to `entries/`, upserts `entries/meta.json`, and reruns `bench/similarity.py`.
- `bench/similarity.py` rewrites `entries/similarity.json` (each entry's five closest matches and the level cut-offs) and prints its sibling check. `--check` fails when the file is out of date; the tests run it.
- `bench/playtest/run.py` is the 90 s automated play test and `bench/playtest/gallery_keys.py` checks the keyboard from inside the gallery's play view. `bench/scoring/audit.md` is the source and maze audit brief. `bench/scoring/v2.md` is the rubric and calibration table. `bench/scoring/v3.md` is the minor Controls/Sound adjustment applied on top of it, `bench/scoring/v4.md` is the visual-accuracy and arcade-extras layer on top of that, and `bench/scoring/v5.md` adds the measured sprite fit to it. `bench/playtest/screenshots.py` takes the screenshots for the visual check, and `bench/playtest/fit.py` measures sprite fit from them and saves close-ups for the judges.

## Repo layout

- `AGENTS.md` — notes for any agent: what to do when a new model appears, and where the site is published
- `index.html`, `arcade.css`, `arcade.js` — gallery UI
- `entries/` — one HTML file per run plus `meta.json`
- `.nojekyll` — serve static assets as-is on GitHub Pages
- `.github/workflows/pages.yml` — deploys `main` to the site root and `dev` to `/dev/` on GitHub Pages
- `.github/workflows/wooten-labs.yml` — deploys `main` to wooten-labs.com/pacman-bench/
- `bench/` — runner, entry publisher, play test and scoring docs (not used by the gallery)
- `.claude/skills/add-model/` — the add-a-model playbook
