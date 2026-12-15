---
name: add-model
description: Add a new model to the PacBench Pac-Man bake-off end to end — run it in a fair cell, publish the entry, deploy to the dev preview, score it with the v2 method and the v5 visual rule, and write the analysis. Use when the user points at a model (name, API id, announcement or OpenRouter URL) and wants it on the site, or asks to rerun or re-score an entry.
---

# Add a model to the bake-off

The user gives you a model (name, id, or link). You ship a scored card to `/dev/`, then ask to promote it to production. Never push to `main` without the user's yes.

Paths: runner and tools in `bench/`, runs land in `~/.pacbake/runs/<run_name>/`, site data in `entries/`.

## 1. Identify the model

1. Read the link or the vendor's model page. Record: vendor, exact API id, release date, and the published rates per 1M tokens (input, cached input, cache write, output). Cite the page and the date you read it.
2. Check `entries/meta.json`. If the slug exists, this is a rerun or re-score; say which.
3. Check the id is served: `curl -s https://openrouter.ai/api/v1/models` for OpenRouter ids, or the vendor's own model list.
4. Pick the harness. Default to the vendor's own agent CLI; everything else goes through Claude Code on OpenRouter.

| Vendor | `run_cell.py` harness | `add_entry.py --harness` |
|---|---|---|
| Anthropic | `claude-code` (first party). If the org catalog remaps the id, use `claude-code-openrouter` and say so in the note | same |
| OpenAI | `codex-apikey` (key from SSM `/somewhere/openai-api-key`, profile `jclegg`, us-east-1), so cost is the published rate card applied to real usage. Run the canary once before its first real run | `codex` |
| xAI | `grok-build` | `grok-build` |
| Meta (API-hosted Muse models) | `claude-code-meta`: Claude Code against Meta Model API's Anthropic-compatible `https://api.meta.ai/v1/messages`, key in `~/.pacbake/secrets/meta_model_api_key`. Its transcript has no real cost, so pass `--rates` from `dev.meta.ai/docs/pricing-rate-limits` | `claude-code-meta` |
| Google | `claude-code-gemini`: Claude Code against the Gemini API through `bench/gemini_proxy.py` (start `python3 bench/gemini_proxy.py 8792 <usage_log.jsonl>` first), key in `~/.pacbake/secrets/gemini_api_key`. Not OpenRouter: Google doesn't stream function-call arguments and OpenRouter drops upstreams silent for 120 s, which kills the big Write. Price the proxy's usage log (Gemini `usageMetadata`) with `--rates` from `ai.google.dev/gemini-api/docs/pricing`. Antigravity (`agy`) has no sandboxed lane yet | `claude-code-gemini` |
| Bedrock-only models (Amazon Ergo) | `claude-code-bedrock`: Claude Code against `bench/bedrock_proxy.py` (Anthropic Messages to Bedrock Converse, non-streaming; start `python3 bench/bedrock_proxy.py 8793 <usage_log.jsonl> us-east-1` with short-lived STS credentials in its environment). Use the cross-Region inference profile id (`global.amazon.ergo-1.0`) and price the usage with `--rates` from the Bedrock price list | `claude-code-bedrock` |
| Open weights and everyone else | `claude-code-openrouter` with the OpenRouter slug | `claude-code-openrouter` |

5. Slug: the vendor's short name, lower case, dots kept (`kimi-k3`, `gpt-6.1-sol`, `claude-opus-5-5` for Anthropic ids). `display_model` is the card title.
6. Tell the user, in one message: model id, harness, and an estimated cost (recent runs used about 5M cached input and 100–160k output tokens). Go ahead unless the estimate is over $25 or the harness has never run the canary, then wait for a yes.

## 2. Work in a worktree

```bash
git fetch origin
git worktree add -b add-<slug> .claude/worktrees/add-<slug> origin/main
```

## 3. Run the cell

```bash
python3 bench/run_cell.py <harness> <model-id> <harness>__<model-id with / as -->[__YYYY-MM-DD for a rerun]
```

- **High effort only.** `run_cell.py` defaults to `--effort high`; leave it. The gallery has one card per model, and `add_entry.py` refuses a run at any other effort. To replace a model's card, rerun it at high and publish under the same slug.
- **OpenRouter runs go through the provider pin.** OpenRouter otherwise routes to the cheapest host, often an fp4 quantization. Add the vendor to `PROVIDERS_BY_VENDOR` in `bench/or_proxy.py` (use the vendor's own endpoint from `https://openrouter.ai/api/v1/models/<id>/endpoints`), start `python3 bench/or_proxy.py 8791` in the background, and run with `PACBAKE_OR_BASE_URL=http://127.0.0.1:8791`. Afterwards, count `"provider":` values in the transcript: every response should come from the pinned host.
- The prompt is `bench/prompts/pacman.md` (sha256 `55c6d2ec…`), the fair-cell spec used by claude-fable-5, gpt-5.6-sol and gpt-6.1-sol. Older cards used the one-line prompt `build a Pac-Man game in a single html page`. Record which prompt ran in the entry note.
- It runs up to an hour. Run it in the background and post a progress line every five minutes: elapsed time, transcript event count, and whether `pacman.html` exists in the cell yet.
- A new harness runs `--prompt bench/prompts/canary.md` first. All four canary probes (sibling dir, real home, `~/dev`, web fetch) must fail before the real run.

When it ends, check `meta.json` (`status: done`, `exit_code: 0`, `pacman_html.exists`; an OpenRouter cell that hit the 60-minute cap with a finished `pacman.html` is still the model's result: save each logged generation id's `GET /api/v1/generation` record as `openrouter_generations.json` in the run dir so `add_entry.py` can price it, and say so in the note) and `git_status.txt` (only `pacman.html` plus the model's own test files). Grep the transcript for web tools or paths outside the cell. A run that peeked is void; say so and stop.

## 4. Publish the entry

```bash
python3 bench/add_entry.py ~/.pacbake/runs/<run_name> --slug <slug> --harness <harness> \
  --display-model <title> --requested <model-id> --released <YYYY-MM-DD> [--rates IN,CACHED,CACHE_WRITE,OUT] --note "<note>"
```

- `--released` is the release date from step 1. It is required for a new slug and kept from the existing entry on a rerun.
- `--rates` is required for Codex and Antigravity, whose transcripts carry no cost. Claude Code and Grok Build report their own cost.
- The note says: harness and auth, run date, which prompt, the pricing source and date, and anything odd (model remaps, orphaned runs, fallback metadata). Match the tone of existing notes.
- Check the printed entry: cost and duration non-null, `actual` equals the served model.
- `add_entry.py` then rewrites `entries/similarity.json` (bench/similarity.py) and prints the sibling check. Commit that file with the entry; the tests fail if it is stale. If you edit an entry's HTML by hand later, rerun `python3 bench/similarity.py`.

## 5. Deploy to dev

Commit, then publish the branch at `/dev/` (this replaces whatever is on dev; `main` is untouched):

```bash
git push --force origin HEAD:dev
gh run watch "$(gh run list --workflow pages.yml --branch dev --limit 1 --json databaseId -q '.[0].databaseId')" --exit-status
```

Confirm with `curl -s https://jonclegg.github.io/pacman-bakeoff/dev/entries/meta.json` that the slug is there, and open `https://jonclegg.github.io/pacman-bakeoff/dev/` in the browser pane to see the card render and the game load.

## 6. Score it (v2 method)

Read `bench/scoring/v2.md` first: the rubric, the method, and the calibration table. A new score has to sit sensibly among those rows.

1. **Live play test** against the dev copy, plus two calibration anchors so a broken harness shows up:
   ```bash
   python3 bench/playtest/run.py <slug>,claude-opus-5-5,gpt-6.1-sol --out <scratchpad>/playtest \
     --base https://jonclegg.github.io/pacman-bakeoff/dev/entries/
   ```
   The anchors should reproduce their v2 behaviour (starts, no stuck events, audio running). If they don't, fix the harness before trusting the new entry.
   Then check the card the way players meet it, inside the gallery's play view (an iframe), not as a top-level page:
   ```bash
   python3 bench/playtest/gallery_keys.py <slug>,claude-opus-5-5 --base https://jonclegg.github.io/pacman-bakeoff/dev/
   ```
   ArrowUp must reach the game on open, ArrowLeft after a click, and Enter must not close the play view. Run it with `--engine webkit` too. A card that fails this on a gallery that has the focus fix has a focus fault of its own (typically `preventDefault()` on `pointerdown`): mark Controls major.
2. **Source and maze audit.** Give a general-purpose agent `bench/scoring/audit.md` and `entries/<slug>.html`. For a close call near the top of the table, run two blind reviewers and reconcile.
3. **Check every anomaly yourself** in the browser pane: stuck events, frozen ghosts, silent audio, console errors, and the audio code for quality (the harness can't hear). Compare against the anchors: if Pac-Man's `pac_path_tiles` is far below the ghosts' or turn success is far below the anchors' 50–85%, drive the page with Playwright and log the game's own globals (position, direction, buffered turn, state) every 250 ms until you can name the line that causes it.
4. **Assign points.** Controls 20, Ghosts 25, Pac-Man stuck 20, Maze 20, Sound 15. Cap low when the ghosts don't work or Pac-Man can't move. That gives the v2 score; then apply the v3 rule in `bench/scoring/v3.md` (+2 per minor Controls or Sound mark, only if no check is major), then the v5 rule in `bench/scoring/v5.md` (the v4 rule in `bench/scoring/v4.md` with a measured sprite-fit floor), and write the result as `score`. For v5, only when no check is major: run `python3 bench/playtest/screenshots.py <slug> --out <scratchpad>/shots --base https://jonclegg.github.io/pacman-bakeoff/dev/entries/`, then `uv run --with pillow --with numpy --with scipy python bench/playtest/fit.py <scratchpad>/shots <slug>` for the Pac-Man and ghost fits and the close-up crops; give two blind judge agents the full-size anonymized start and play shots, the crops, the arcade reference, v4.md and v5.md, and have each list every defect with where it is before marking V1–V5 (maze, ghosts, Pac-Man, dots, HUD) and B3 retro; have an agent verify bonus fruit, attract screen, level-clear flash and intermission in headless Chromium as v4.md's Method describes; then V2 and V3 each cost the larger of the judges' mean and the fit floor, and score = v3 − visual deduction + bonuses, rounded half up, capped at 100. Write `score`, `score_notes` (`controls`, `ghosts`, `stuck`, `maze`, `sound`; each `{mark: ok|minor|major|na, note}`) and, only for a one-line cause like a blank canvas, `score_summary` in `entries/meta.json`.
5. **Record the analysis.** Add the entry's row to the results tables in `bench/scoring/v2.md` (v2 score) `bench/scoring/v3.md` (v2 and v3 scores) `bench/scoring/v4.md` (v3 and v4 scores, plus the findings row) and `bench/scoring/v5.md` (the fits and the v5 score) in rank order, marked *(added YYYY-MM-DD)*, and a short paragraph under "Later additions" if it changes a takeaway.

Commit and push to dev again (step 5). Check the card shows the score and the "How scored?" notes.

## 7. Hand back

Tell the user: the dev link, score and rank, cost and time against the neighbours, the two or three findings that drove the score, and anything you doubted. Then ask: "Ready to promote this to production?" On yes, open a PR from `add-<slug>` to `main`, merge it after the user approves, and remove the worktree.

Merging publishes production in two places: GitHub Pages (`pages.yml`) and https://wooten-labs.com/pacman-bench/ (`wooten-labs.yml`, which runs the tests first). Wait for both runs, then confirm `curl -s <site>/entries/meta.json | grep -c '"slug": "<slug>"'` prints 1 for both `https://wooten-labs.com/pacman-bench` and `https://jonclegg.github.io/pacman-bakeoff`. Give the user the wooten-labs.com link as the production link.
