# Release log

Newest first. Each entry: date, PR, what changed for gallery visitors, what an operator must do and what it cost.

## 2026-12-25: add kimi-k3-2-flash (85) (PR #89)

- **What changed:** a new card, `kimi-k3-2-flash` (Kimi K3.2 Flash, released 2026-12-21), scored 85 on v5 (v4 95, v3 95, v2 93). Classic 28×31 arcade maze (240+4 dots, 0 dead ends, 0 unreachable; row 14 is 24 chars instead of 28, putting the right tunnel-row dot at (14,17) beside the ghost house), full arcade ghost AI (Blinky/Pinky/Inky/Clyde targeting, four no-up tiles, level wave tables with reversals, timer/dot house release, two-stage Cruise Elroy, tunnel slowdown, fright combo + flashes, eyes home and unfrightened revive), dt-clamped Pac-Man movement (0 stuck events), and Web Audio synth (arcade intro melody with bass, alternating waka, continuous rising siren + fright warble silenced on pause, eat ghost/fruit, extra life, death, level clear, persisted mute; Controls minor for missing key-repeat filter on P/Esc/M/R; in-gallery keys pass in Chromium). Thick double-blue walls narrow corridors to 0.54 tiles, so measured sprite fit (Pac-Man 1.62, ghosts 1.73) and sizes (0.88 / 0.94 tiles) set 6/4 v5 floors, taking visual to −17 (maze minor −3, ghosts −6 floor, Pac-Man −4 floor, dots ok, HUD major −4 for bezel/glow/toolbar) with +7 in extras (8 fruits +3, CHARACTER / NICKNAME + chase attract screen +2, pixel bitmap HUD font +1, level-clear wall flash +1). Scoring docs v2–v5 gain its rows. `bench/or_proxy.py` gains a provider pin for `moonshotai/kimi-k3.2-flash` (`moonshotai`).
- **Operator:** none for the site. Judged by one reviewer, not two blind judges; re-judge the usual v5 way if needed.
- **Cost:** $0.18. One fair cell (13.0 min, 53 turns, 32 HTTP 200s on Moonshot AI, 131,554 uncached input, 2,349,312 cache read, 0 cache write, and 105,785 output tokens incl. 54,362 reasoning) at OpenRouter Moonshot AI rates ($0.30/$0.006/$1.20 per M), matching the OpenRouter generation sum ($0.1805041).

## 2026-12-21: add claude-opus-5-6 (100) (PR #88)

- **What changed:** a new card, `claude-opus-5-6` (Claude Opus 5.6, released 2026-12-21), scored 100 on v5 (v4 100, v3 100, v2 100). Classic 28×31 arcade maze (240+4 dots, 0 dead ends, 0 unreachable, symmetric) rendered at native 224×288 pixel resolution with integer scaling, pixel-art 8-bit bitmap font, arcade-exact sprites, full arcade ghost AI (Pinky/Inky up-overflow quirk, four no-up tiles, level wave tables, dot counters + idle timer + 7/17/32 post-death global counter, Clyde-gated Cruise Elroy 1 & 2, tunnel slowdown, fright combo + flashes, eyes home and unfrightened revive), and custom wavetable Web Audio synth (intro + bass line, alternating waka, 5-tier continuous siren, fright/eyes loops, death, fruit, extra life, and two-voice intermission music). Measured sprite fit (0.72 / 0.78) and sizes (1.625 / 1.75 tiles) set 0/0 v5 floors; visual check costs −0 (V1–V5 all ok) and extras add +8 (8 pixel-art fruits +3, animated CHARACTER / NICKNAME + chase attract screen + autopilot demo +2, native 224×288 pixel art +1, level-clear blue/white wall flash +1, all three classic intermissions +1). Scoring docs v2–v5 gain its rows. `bench/or_proxy.py` gains a provider pin for `anthropic/claude-opus-5.6` (`anthropic`).
- **Operator:** none for the site. Judged by one reviewer, not two blind judges; re-judge the usual v5 way if needed.
- **Cost:** $1.91. One fair cell (7.9 min, 25 turns, 14 HTTP 200s on Anthropic, 28 uncached input, 845,744 cache read, 117,674 cache write, and 57,409 output tokens incl. 23,037 reasoning) at OpenRouter Anthropic rates ($4/$0.20/$5/$20 per M), matching the OpenRouter generation sum ($1.9058108).

## 2026-12-21: add claude-sonnet-5-6 (79) (PR #87)

- **What changed:** a new card, `claude-sonnet-5-6` (Claude Sonnet 5.6, released 2026-12-21), scored 79 on v5 (v4 79, v3 95, v2 91). Like `claude-fable-5-2` and `gpt-6.3-astra`, the model declined to recreate Pac-Man's copyrighted characters, art, maze or sounds and built an original mouse-and-cats pantry maze chase, Midnight Munch. Its mechanics are clean (0 majors; three symmetric 25×27 mazes with 0 dead ends and 0 unreachable items, full arcade cat targeting, 7/20/7/20/5/20/5 waves with reversals, dot counters 0/0/30/60 + 4 s idle timer + 7/17/32 post-death global counter, Cruise Elroy 20/10 gated on Biscuit leaving, BFS yarn homing with unfrightened revive, fixed 1/120 s step; Controls minor for no touch/swipe or mid-game restart, Sound minor for no continuous siren and original intro), and it takes the full −22 visual deduction plus +6 in re-themed extras (bonus treat +3, animated four-cat roster attract +2, level-clear wall flash +1; `fit.py` not measured, V2/V3 already major). Scoring docs v2–v5 gain its rows; `bench/or_proxy.py` gains an explicit provider pin for `anthropic/claude-sonnet-5.6` (`anthropic`).
- **Operator:** none for the site. Judged by one reviewer, not two blind judges; re-judge the usual v5 way if needed.
- **Cost:** $1.17. One fair cell (8.5 min, 26 turns, 18 HTTP 200s on Anthropic, 36 uncached input, 1,214,447 cached input, 115,916 5m cache write, and 76,259 output tokens incl. 31,008 reasoning) at OpenRouter's listed Anthropic rates ($2/$0.10/$2.50/$10 per M), matching the OpenRouter generation sum ($1.1738967).

## 2026-12-20: add muse-glimmer-1-5 (58) (PR #86)

- **What changed:** a new card, `muse-glimmer-1-5` (Muse Glimmer 1.5, released 2026-12-18), scored 58 (v2 58; two major marks, so the v3–v5 adjustments don't apply). It is a playable chase game with fruit, a level clear and a siren, but it repeats the two major faults of mistral-5-nano. Ghosts: an eaten Blinky sends its eyes to the door tile (14,11), which is also Blinky's spawn, and the `entering` step only descends while `y < spawnY`, so Blinky stays in `entering` at the door for the rest of the life. Maze: an invented symmetric 28×31 layout with 8 dead ends, and every death refills all the dots, so a level must be cleared in one life. Controls (no key-repeat filter on P/Esc/M, no mid-game restart) and Sound (no intro tune, no master gain) are minor; Pac-Man never gets stuck, and keys reach it in the gallery in Chromium. It ties mistral-5-nano, glm-5.4 and claude-opus-5 at 58. Scoring docs v2 to v5 gain its rows; ranks below it move down one. `bench/or_proxy.py` gains a provider pin for `meta/muse-glimmer-1.5` (DeepInfra, tag `deepinfra/fp4`).
- **Operator:** none for the site. Judged by one reviewer, not two blind judges; re-judge the usual v5 way if needed.
- **Cost:** $0.22. One fair cell (8.5 min, 51 turns, 51 HTTP 200s on DeepInfra, 249,175 uncached input, 2,336,000 cached input, and 44,395 output tokens incl. 19,543 reasoning) at DeepInfra's listed rates ($0.30/$0.04/$1.20 per M), matching the OpenRouter generation sum ($0.2214665).

## 2026-12-18: add gemini-helium (96) (PR #85)

- **What changed:** a new card, `gemini-helium` (Gemini Helium, released 2026-12-18), scored 96 on v5 (v4 96, v3 97, v2 95). Classic 28×31 arcade maze (240+4 dots, 0 dead ends, symmetric) with full arcade ghost AI (Pinky and Inky up-quirk, no-up tiles, wave table, dot counters + idle timer + post-death global counter, Cruise Elroy, tunnel slowdown, BFS eyes home and unfrightened revive) and full Web Audio synth (classic intro with bass line, alternating waka, continuous normal/fright/eyes siren); one v2 minor on Controls (no key-repeat filter on P/Esc/M, no mid-game restart). Measured sprite fit (0.99 / 1.00) and sizes (1.60 / 1.62 tiles) set 0/0 v5 floors; visual check costs −7 (soft wall glow V1 minor −3; monospace font, LVL 1 label, dark bezel + bottom hint/button bar, PLAYER ONE overlapping Blinky on READY V5 major −4) and extras add +6 (fruit +3, CHARACTER / NICKNAME attract screen +2, level-clear wall flash +1). Scoring docs v2–v5 gain its rows. `bench/or_proxy.py` gains a provider pin for `google/gemini-helium` (`google-ai-studio`).
- **Operator:** none for the site. Judged by one reviewer, not two blind judges; re-judge the usual v5 way if needed.
- **Cost:** $0.98. One fair cell (5.3 min, 38 turns, 35 HTTP 200s on Google AI Studio, 150,168 uncached input, 2,544,134 cached input, and 75,110 output tokens incl. 28,373 reasoning) at OpenRouter standard rates ($1.50/$0.075/$7.50 per M), matching the OpenRouter generation sum ($0.97938705).

## 2026-12-17: add mistral-5-flash (81) (PR #84)

- **What changed:** a new card, `mistral-5-flash` (Mistral 5 Flash, released 2026-12-17), scored 81 on v5 (v4 81, v3 92, v2 90). The engine runs on a fixed 1/120 s step in a symmetric 28×31 maze of its own design (277+4 dots, 0 dead ends), with four targeting rules, the arcade wave table, fright chains and a bonus fruit that pays; two v2 minors (Ghosts: timer-only house release, no Elroy or tunnel slowdown, a revived ghost re-frightened in the same power pellet; Sound: an invented start jingle). The visual check costs it 16 (a non-arcade maze of filled blocks and a NEON MAZE cabinet page with a button toolbar) and the extras give back 5 (fruit, a title line-up, the level-clear flash). Its sprites fit their corridors but are small (0.78 and 0.81 tiles), and the v5 floors match the judge. Scoring docs v2 to v5 gain its rows; ranks below it move down one. `bench/or_proxy.py` gains a provider pin for `mistralai/mistral-5-flash` (Mistral, tag `mistral/zdr`).
- **Operator:** none for the site. This card was judged by one reviewer, not two blind judges (no fresh model calls were available to the run); re-judge it the usual v5 way if that matters. It ran on the same box at the same time as mistral-5-nano, in its own folder and with its own proxy port.
- **Cost:** $0.07. One fair cell (9.0 min, 48 turns, 43,894 uncached input, 3,194,368 cached input and 78,267 output tokens, 38,833 of them reasoning) at Mistral's OpenRouter rates, equal to the sum of OpenRouter's 48 generation records ($0.068019). Scoring ran locally in headless Chromium with no model spend.

## 2026-12-17: add mistral-5-nano (58) (PR #83)

- **What changed:** a new card, `mistral-5-nano` (Mistral 5 Nano, released 2026-12-17), scored 58 (v2 58; two major marks, so the v3–v5 adjustments don't apply). It is a working chase game in an invented maze with two major faults. Ghosts: an eaten Blinky revives at its start tile below the ghost house, where its exit step can only go up into a wall, so it stays frozen in place until the next death or level. Maze: 16 dead ends, an asymmetric bottom, sealed black voids beside the tunnel, and every death refills all the dots. Controls (no turn buffer) and Sound (short beeps, no siren or intro) are minor; Pac-Man never gets stuck, the level clear works, and keys reach it in the gallery in Chromium and WebKit. Scoring docs v2 to v5 gain its rows; ranks below it move down one.
- **Operator:** none for the site. This card was judged by one reviewer, not two blind judges (no fresh model calls were available to the run); re-judge it the usual way if that matters. The run.py tracker can't see this Pac-Man's pale yellow, so the live play numbers come from a scratch copy with the v4 `window.__probe` hook (the shipped file is untouched).
- **Cost:** $0.025. One fair cell on Mistral's own OpenRouter endpoint (3.5 min, 39 turns, 76,717 uncached input, 1,827,840 cached input and 63,683 output tokens, 39,917 of them reasoning) at Mistral's listed rates ($0.0525 input, $0.00625 cache read, $0.15 output per 1M), matching OpenRouter's generation records ($0.024998). No retries, no voided attempts. Scoring ran locally in headless Chromium with no model spend.

## 2026-12-14: fix keyboard focus in the play view; re-score deepseek-v4.1-flash-1214 (76) and glm-5.4 (58) (PR #82)

- **What changed:** arrow keys did nothing on some cards in the gallery's play view. Cause: the gallery put focus on BACK when a game opened, and two games (deepseek-v4.1-flash-1214 and glm-5.4) call `preventDefault()` on `pointerdown`, which also cancels the browser's focus change on a click, so focus stayed on BACK: arrows went nowhere and Enter or Space closed the play view. `arcade.js` now moves focus into the game frame once the game's page has loaded when the play view first opens (not when switching games from DETAILS, which keeps focus on BACK, and not if you have already moved focus elsewhere), and a capture listener on the game's window refocuses the frame before the game sees a click. Escape and BACK still close the play view whenever focus is on the gallery's own controls; with focus in a game, Escape belongs to the game (most use it to pause). No `entries/*.html` file changed. A scan of all 59 cards in headed Chromium and WebKit: every one gets ArrowUp on open and ArrowLeft after a click.
- **Re-score:** both cards get Controls marked **major**, judged as shipped (the game file's own handler blocks focus; the gallery now works around it, and the cards say so). A major mark disables the v3–v5 adjustments, so each keeps its v2 score. deepseek-v4.1-flash-1214 85 → 76 (v2 93 → 76; the v4/v5 values 95 and 85 stay measured but unapplied). glm-5.4 73 → 58 (its second major, after Maze). v2 has no per-mark formula, so the numbers are judgments: single-major cards with clean other checks sit at 70–75, and glm-5.4's two majors place it with claude-opus-5 (58). Jon may adjust them. Both were scored by one reviewer, as before. Scoring docs v2 to v5, the card notes and the `entries/meta.json` scores and Controls marks change; other cards move up or down one place around them.
- **Scoring process:** new `bench/playtest/gallery_keys.py` opens each card through the gallery and checks that ArrowUp reaches the game on open, that ArrowLeft reaches it after a click, and that Enter goes to the game without closing the play view. The add-model flow and v2.md's method now run it on every new card, because `run.py` drives games as top-level pages and cannot see this fault. New Playwright test `tests/play-focus.spec.js` covers the focus behaviour (existing tests untouched).
- **Operator:** none.
- **Cost:** $0. Local checks only.

## 2026-12-14: add deepseek-v4.1-flash-1214 (85) (PR #81)

- **What changed:** a new card, `deepseek-v4.1-flash-1214` (DeepSeek V4.1 Flash 1214, released 2026-12-14), scored 85 on v5 (v3 97, 95 on v4, v2 93). It is a separate card from deepseek-v4.1-flash and deepseek-v4.1-flash-1017. The engine is the arcade's: the classic 28×31 maze, four targeting rules with both up-quirks, the wave and Elroy tables, a fright chain, eyes that get home and revive, a fixed 1/120 s step and a bonus cherry that pays 100. v5 costs it for sprites bigger than its corridors (Pac-Man fit 1.38, ghosts 1.53, a combined −10 floor) and a page of chrome around the playfield (glow frame, key-help toolbar, LEVEL label); two v2 minors (no touch steering, an invented intro) also apply. Scoring docs v2 to v5 gain its rows; ranks below it move down one. `bench/or_proxy.py` gains a provider pin for `deepseek/deepseek-v4.1-flash-1214` (Cloudflare).
- **Operator:** none for the site. This card was judged by one reviewer, not two blind judges (no fresh model calls were available to the run); re-judge it the usual v5 way if that matters. It ran on Cloudflare via OpenRouter, not DeepSeek's own endpoint: OpenRouter's account guardrail refused DeepSeek's endpoint ("Paid model training violation"), and Jon chose Cloudflare and left the privacy setting alone.
- **Cost:** $0.23. One fair cell (31.3 min, 99 turns, 277,445 uncached input, 18,882,496 cached input and 220,846 output tokens, 140,151 of them reasoning) at Cloudflare's rates, equal to OpenRouter's generation records and the key's usage delta; 3 of 101 requests got a 429 and were retried. One voided attempt (1.4 s, no game, $0) that the guardrail blocked. Scoring ran locally in headless Chromium with no model spend.

## 2026-12-11: add gpt-6.3-astra (77) (PR #80)

- **What changed:** a new card, `gpt-6.3-astra` (GPT-6.3 Astra, released 2026-12-11), scored 77 on v5 (v3 93, v2 89). The model declined to recreate Pac-Man and built an original maze chase, Foxbyte (a pixel-art fox, four bats and power stars on its own maze), the second card after claude-fable-5-2 to do so. The engine is sound (fixed 1/120 s step, no dead ends, four distinct chase rules, eyes that get home, a bonus crystal that pays, a level-clear flash), but every visual check except the dots is major because it doesn't look like Pac-Man (−21), and three minors cost it in v2 (no pre-turn cornering, a timer-only house release restarted every life, no siren). Scoring docs v2 to v5 gain its rows; ranks below it move down one.
- **Operator:** none for the site. This card was judged by one reviewer, not two blind judges (no fresh model calls were available to the run); re-judge it the usual v5 way if that matters.
- **Cost:** $1.72. One Codex API-key fair cell on the Mac at OpenAI Standard rates (4.7 min, 279,272 input tokens of which 199,196 cached and 30,656 cache writes, 23,363 output of which 3,888 reasoning). No smoke test, no voided attempts. Scoring ran locally in headless Chromium with no model spend.

## 2026-12-09: add grok-bot-2026-12-09 (89) (PR #79)

- **What changed:** a new card, grok-bot-2026-12-09 (Grok Bot, dated 2026-12-09), scored 89 on v5 (v2 96, v3 98, 99 on v4). It is a user-supplied in-chat Grok Bot build, not a fair-cell run: Jon asked Grok Bot at 3:45 PM CT for a Pac-Man game in one HTML page, and it went to a background worker with a long, detailed spec prompt rather than the canonical PacBench prompt. The file arrived at 3:58 PM CT, so the card's 13.0 min is approximate wall time; tokens and cost are null because an in-chat build keeps no usage record, as on the other Grok Bot cards. The engine is arcade-grade: the classic 28x31 maze, four arcade ghost targeting rules with both up-quirks, a fixed 1/240 s step, a continuous siren, bonus fruit, the CHARACTER / NICKNAME attract screen and a level-clear flash; its one v2 mark is Sound minor (a C-major arpeggio intro). v5 costs it for sprite size: Pac-Man and the ghosts are arcade size (1.63 and 1.86 tiles), but the thick double-outline wall lines leave a 0.70-tile corridor, so both sprites cover the walls (fits 2.33 and 2.67). Scoring docs v2 to v5 gain its rows; ranks below it move down one.
- **Operator:** none for the site. This card was judged by one reviewer, not two blind judges (no fresh model calls were available to the run); re-judge it the usual v5 way if that matters. Open PR #78 would remove the three older Grok Bot cards; this PR does not touch it.
- **Cost:** none. No model run: the game was supplied as a file.

## 2026-12-08: one plain harness name per card, Grok Bot removed (PR #78)

- **What changed:** the home-page cards now name only the agent harness, so "Gemini API (proxy) / Claude Code", "Bedrock (proxy) / Claude Code", "OpenRouter / Claude Code" and "Meta Model API / Claude Code" all read "Claude Code" in the same color as the direct Claude Code runs. The full route still shows in DETAILS. `prelude-9b-base` keeps its NON-STANDARD label on the card (its harness now reads "self-hosted vLLM / NON-STANDARD completion harness (base model, best-of-N)"). The three Grok Bot cards (`grok-bot`, `grok-bot-2026-10-07`, `grok-bot-2026-10-08`) are gone; `entries/similarity.json` is regenerated without them, so some lookalike lists change. The scoring docs keep their historical rows.
- **Operator:** none.
- **Cost:** none.

## 2026-12-08: add muse-ember-1-1 (84) (PR #77)

- **What changed:** a new card, `muse-ember-1-1` (Meta Muse Ember 1.1, released 2026-12-08), scored 84 on v5 (v3 98, 90 on v4). It is a clean engine in a custom, simplified arcade-style maze: four arcade ghost targeting rules, fright chain, a bonus fruit that pays, a level-clear flash and an animated siren. v5 costs it for a Pac-Man wider than its corridors (fit 1.40), small ghosts (0.78 tiles), a custom maze layout and a page full of chrome (logo, button toolbar, how-to text). It ran on OpenRouter's free tier, so the card shows $0. Scoring docs v2 to v5 gain its rows; ranks below it move down one. `bench/or_proxy.py` gains a provider pin for `meta/muse-ember-1.1:free` (Meta's own endpoint).
- **Operator:** none for the site. This card was judged by one reviewer, not two blind judges (no fresh model calls were available to the run); re-judge it the usual v5 way if that matters.
- **Cost:** $0. One fair cell on the free tier (5.4 min wall clock, 19 turns, 333,075 uncached input, 511,296 cached input and 36,135 output tokens), no 429s, no voided attempts. OpenRouter lists no paid endpoint for 1.1 yet; Meta has it free for one week.

## 2026-12-04: v5 scoring, a measured sprite-fit check (PR #76)

- **What changed:** cards whose Pac-Man or ghosts are wider than the maze corridors, or well under arcade size, now lose points for it, and the top ten cards were re-judged from sprite close-ups and full-size maze quarters. v5 (`bench/scoring/v5.md`) keeps v4 and adds floors on the ghosts and Pac-Man visual checks, measured from the play screenshots by the new `bench/playtest/fit.py`. 24 cards change: minimax-m4 100 → 86 (ghosts 1.63 corridors tall, maze major on the re-judge), claude-fable-5 100 → 89, kimi-k3.1-pro 93 → 83, gpt-6.2-astra 92 → 82, claude-sonnet-5-5 93 → 88 (sprites about 60% of arcade size), gemini-4-neon 98 → 93 and others; gemini-4-carbon rises to 99 and grok-bot-2026-10-08 to 93. claude-opus-5-5 is the only 100. The card's "How scored?" text mentions v5.
- **Operator:** nothing for the site. `fit.py` runs with `uv run --with pillow --with numpy --with scipy`; the add-model playbook now says when.
- **Cost:** none. Screenshots and fits ran locally in headless Chromium; the re-judge ran as agents in a Claude Code session, with no API spend.

## 2026-12-03: add prelude-9b-base (3), a NON-STANDARD card (PR #75)

- **What changed:** a new card, `prelude-9b-base` (OpenEuroLLM Prelude 9B base, released 2026-12-02), scored 3 on v4 (57th of 58, above only minimax-m3). It is clearly labelled non-standard on the card (harness line, score summary and run notes): Prelude is a base model with no chat or tool calling, so it ran through a completion harness (spec as an HTML comment plus the start of pacman.html, self-hosted vLLM, best of 33), not a fair cell, and is not comparable to the agentic cards. The pick is a 10×11 toy grid where a red square steps one tile per key press while four squares sweep through walls. `arcade.js` and `bench/similarity.py` map the `prelude` prefix to OpenEuroLLM. Scoring docs v2/v3/v4 gain its rows; minimax-m3 moves down one.
- **Operator:** nothing. The GPU instance, its volume, key pair and security group were deleted after the run.
- **Cost:** about $0.92 of AWS: 55 min of an on-demand g6.2xlarge (L4 24GB) at $0.9776/h plus a 150 GB gp3 volume (spot quota for G instances is 0, so spot wasn't available). No model API spend.

## 2026-12-03: add minimax-m4 (100) (PR #74)

- **What changed:** a new card, `minimax-m4` (MiniMax M4, released 2026-12-03), scored 100 on v4 (1st= of 57, level with claude-opus-5-5 and claude-fable-5). It is the exact arcade maze drawn as the arcade double outline, with arcade ghost targeting, dot-count releases, fruit, a ghost roster title with an animated chase, a level-clear flash and a bitmap HUD font. Its one mark is Sound minor (generic intro, siren follows the level). v3 98, then 98 - 1 + 7 = 104 capped at 100. Scoring docs v2/v3/v4 gain its rows and a findings row; ranks below it move down one.
- **Operator:** none for the site. For cells that run a browser, note that `bench/run_cell.py` harvest() crashes on Chrome's `SingletonSocket` files left in the cell (copytree cannot copy sockets), after the run has finished; harvest by hand with the same fields (pacman.html, git_status.txt, meta.json, workspace without sockets) and keep the cell until you have.
- **Cost:** one fair cell, $1.4287 on OpenRouter at Minimax's listed rates (68 min of wall clock; run_cell's 3,600 s timer fired late). No voided attempts. Two blind judges on Bedrock Claude a few cents.

## 2026-12-02: add glm-5.4 (73) (PR #73)

- **What changed:** a new card, `glm-5.4` (Z.ai GLM-5.4, released 2026-12-02), scored 73 on v4 (28th= of 56, level with minimax-m3.1-flash). Its game engine and sound are close to arcade, but the maze walls are drawn at the wrong scale in any normal or HiDPI window, so Maze is major and the v3/v4 extras don't apply. Scoring docs v2/v3/v4 gain its rows and a findings row; ranks below it move down one.
- **Operator:** `bench/add_entry.py` can now publish an OpenRouter cell that hit run_cell.py's 60-minute cap (no Claude Code result event): save OpenRouter's `GET /api/v1/generation` record for every generation id `or_proxy.py` logged as `<run_dir>/openrouter_generations.json`, and the entry's tokens and cost are their sums.
- **Cost:** one fair cell, $3.966 on OpenRouter at Z.AI's listed rates (60 min, capped). No voided attempts. Two blind judges on Bedrock Claude a few cents.

## 2026-12-02: the gallery no longer goes blank after a deploy (PR #72)

- **What changed:** after PR #70 and #71, a browser that had visited wooten-labs.com/pacman-bench before could show the header but no cards. Its cached page and code expected the old `similarity.json` and failed on the new one. Every file is now served with `Cache-Control: no-cache`, so browsers check for a newer copy on each visit. GitHub Pages already limits caching to 10 minutes and is unchanged.
- **Operator:** nothing. The wooten-labs.com deploy now re-uploads every file on each run (about 60 files, a few MB) so they all carry the header; `sync --delete` still removes files that were deleted.
- **Cost:** none to speak of: one small check per file per visit, and a few MB of S3 uploads per deploy.

## 2026-12-02: one card per model, at high effort (PR #71)

- **What changed:** the two medium-effort duplicates are gone: claude-opus-5-5 via OpenRouter (medium, 100) and grok-4.7 (medium, 91). claude-opus-5-5 (Claude Code, high, 100) and grok-4.7 (high, 83) stay. Cards no longer show an effort tag, and the "asked …" line that told apart two cards with the same name is gone, since no two cards share a name now. Effort is still listed under Run data in DETAILS. The gallery has 55 cards. Likeness was recomputed: the sibling check is now 23 of 49 models, and Very close starts at 95.
- **Operator:** `bench/add_entry.py` now refuses a run at any effort other than high, and the gallery refuses two cards with the same model name. Older cards from Cursor Cloud and Grok Bot, which have no effort setting, keep their unrecorded effort. The removed builds stay in git history and in `bench/scoring/` as a record.
- **Cost:** none.

## 2026-12-02: likeness only in DETAILS, shown as levels (PR #70)

- **What changed:** likeness is gone from the gallery page: no MOST LIKE line on cards, no **Like…** sort, and a card's details are back to "SCORE + RUN DATA". The play screen's DETAILS still lists the five closest models, now in one column and without the 1–5 numbers. Each row shows a level (Very close ●●●, Close ●●○, Typical ●○○) instead of a 0–100 score, one sentence on which layers agree ("Code and style alike; design choices differ"), and, when there is one, a line of evidence (names only those two games coined, a rare shared choice, or shared habits). The old score was a percentile among all pairs, so a model's best match nearly always read 85+ and looked "almost identical". The levels come from same-company pairs: Very close is closer than 9 in 10 of them (94+), Close is at least their median (73+).
- **Operator:** nothing new. `entries/similarity.json` is now 45 KB: it drops the full pair-by-pair matrix (only the sort used it), the colour evidence and each entry's own habits, and adds the two level cut-offs.
- **Cost:** none.

## 2026-12-01: likeness between models (PR #69)

- **What changed:** every card now names the model whose game it is most like (MOST LIKE, with a 0–100 likeness). Clicking that line sorts the gallery by likeness to the card's model. A new **Like…** sort chip does the same for any model picked from a menu, defaulting to the newest model, and shows each card's likeness in a badge. The card's details (now "SCORE + LIKENESS + RUN DATA") and the play screen's DETAILS list the closest 3 and 5 models. Each row shows a likeness bar with same-company and different-company marks, CODE / STYLE / DECISIONS sub-scores, and the evidence (shared names, habits, design choices, colours). A "How measured?" note explains the method and its limits.
- **Operator:** `bench/add_entry.py` now reruns `bench/similarity.py`, so commit `entries/similarity.json` with every new or changed entry. The tests fail if it is stale; fix that with `python3 bench/similarity.py`. Stdlib Python only, about 1 second.
- **Cost:** none. No model calls; the gallery loads one more file (`entries/similarity.json`, 62 KB).

## 2026-12-01: add ergo-1.0 (93) and a Bedrock harness (PR #68)

- **What changed:** a new card, `ergo-1.0` (Amazon Ergo, released 2026-12-01), scored 93 on v4 (8th= of 57, level with claude-sonnet-5-5 and kimi-k3.1-pro). Its harness label is new: "Bedrock (proxy) / Claude Code", and the model filter gains an Amazon group (`arcade.js` company map). Scoring docs v2/v3/v4 gain its rows and a findings row; ranks below it move down one.
- **Operator:** new runner lane `claude-code-bedrock`: start `python3 bench/bedrock_proxy.py 8793 <usage_log.jsonl> us-east-1` with short-lived AWS credentials in its environment (Claude Code never sees them), then `bench/run_cell.py claude-code-bedrock <bedrock-model-or-profile-id> <run_name>`, and price with `--rates` from the Bedrock price list. `run_cell.py` also takes `PACBAKE_SHARED`, `PACBAKE_HOME`, `PACBAKE_PATH_PREFIX` and `PACBAKE_EXTRA_DENY_READ` so a cell can run off the Mac, and harvest now copies symlinks as links (a dangling Chrome `SingletonLock` link crashed it).
- **Cost:** fair cell $0.982 at Bedrock global list rates. Two voided attempts (idle-watchdog cut, hung ConverseStream), smoke tests and the canary cost about $1.36 more; two blind judges on Bedrock Claude a few cents.

## 2026-11-19: the scroll-speed test no longer blocks deploys (PR #65)

- **What changed:** nothing on the site. The scroll frame-budget test in `tests/perf.spec.js` times frames on the machine GitHub lends for each run, and failed about one run in ten (6 of 59 recent runs), always on a slower machine and never because of a site change. Each failure held up a deploy to wooten-labs.com or GitHub Pages until someone re-ran it. Deploys (`pages.yml` and `wooten-labs.yml`, including `dev` previews) now run every test except that one; pull requests and branch pushes still run all of them.
- **Operator:** nothing to do. If a PR's scroll test fails, look at whether the change touched gallery rendering before merging; a merge no longer stops on it.
- **Cost:** none. Deploys run about 25 seconds faster.

## 2026-11-19: rerun gemini-4-neon (98) (PR #67)

- **What changed:** replaces the gemini-4-neon card (was 8 after a 402 mid-run blank canvas). Clean OpenRouter fair-cell rerun scored 98 on v4 (~4th of 56, level with gemini-4-carbon). Scoring docs updated.
- **Operator:** nothing.
- **Cost:** fair cell $5.623 at OpenRouter listed rates. Scoring: playtest, audit, two blind visual judges, bonus probe.

## 2026-11-18: add gemini-4-neon (8) (PR #66)

- **What changed:** new card gemini-4-neon (Gemini 4 Neon, released 2026-11-18), scored 8 on v4 (52nd of 56, level with deepseek-v4-pro). Scoring docs updated; ranks below move down.
- **Operator:** nothing.
- **Cost:** fair cell $3.631 at OpenRouter listed Google Gemini 4 Neon rates (generation total; key usage moved $3.832 including smoke/canary). Scoring used playtest + source audit only (blank canvas; no visual judges).

## 2026-11-18: add tencent-hy4-flash (76) (PR #64)

- **What changed:** a new card, `tencent-hy4-flash` (Tencent Hy4 Flash, released 2026-11-16), scored 76 on v4 (25th of 55). Scoring docs v2/v3/v4 gain its rows and a findings row; ranks below it move down one.
- **Operator:** nothing to do. The card is static (`entries/tencent-hy4-flash.html` plus its `entries/meta.json` record).
- **Cost:** the fair cell cost $0.015 at OpenRouter's listed Tencent rates (generation total; key usage moved $0.025 including smoke/canary). Scoring (audit, playtest, two blind visual judges, bonus probe) used the same OpenRouter key through Claude Code / Cursor agents (anthropic/claude-opus-5.5 class).

## 2026-11-17: DETAILS on the play screen (PR #63)

- **What changed:** while playing a game, a yellow ⓘ DETAILS button in the top bar (or a click on the TIME / COST / SCORE stats) opens a modal with the score breakdown, all run data and the run notes. The run notes were not shown anywhere before. RELEASED moves from the play bar into the modal so the model name keeps room. Esc, ✕ or a click outside closes the modal and leaves the game open.
- **Operator:** nothing to do. Static change to `index.html`, `arcade.js`, `arcade.css`.
- **Cost:** none.
## 2026-11-17: agent notes for new models (PR #62)

- **What changed:** nothing on the site. New `AGENTS.md` tells any agent (including the Grok bot) what to do when it spots a new model: check `entries/meta.json`, ask Jon, then follow the add-model playbook to `/dev/`. It also lists where production is published. The add-model playbook now checks wooten-labs.com after a merge.
- **Operator:** nothing to do.
- **Cost:** none.

## 2026-11-17: deploy main to wooten-labs.com/pacman-bench/ (PR #61)

- **What changed:** every merge to `main` now also updates [wooten-labs.com/pacman-bench/](https://wooten-labs.com/pacman-bench/), so it no longer falls behind GitHub Pages. Visitors see the same gallery on both.
- **Operator:** nothing to do after merge. One-time setup is done: IAM role `GitHubActions-PacmanBench` in AWS account 423173602168 (trusts only `repo:jonclegg@5744185/pacman-bakeoff@1391736701:ref:refs/heads/main`, the repo's ID-based token subject; may write under `pacman-bench/` in `wooten-labs-site-423173602168` and invalidate CloudFront `E3NNL0QRWXIH24`). No GitHub secrets.
- **Cost:** about 2 MB of S3 PUTs and one CloudFront invalidation path per deploy: well under a cent each (the first 1,000 invalidation paths a month are free).

## 2026-11-17: add gpt-6.2-astra (92) and gpt-6.2-sol (87) (PR #60)

- **What changed:** two new cards, `gpt-6.2-astra` (GPT-6.2 Astra, 92 on v4, 9th of 54) and `gpt-6.2-sol` (GPT-6.2 Sol, 87, 13th of 54, level with muse-wonder), both released 2026-11-17. Scoring docs v2/v3/v4 gain their rows, a v2 paragraph each and a v4 Later additions bullet each; ranks below them move down.
- **Operator:** nothing to do. The cards are static (`entries/gpt-6.2-astra.html`, `entries/gpt-6.2-sol.html` plus their `entries/meta.json` records).
- **Cost:** the two Codex API-key fair cells cost $2.04 (Astra) and $0.49 (Sol) at OpenAI Standard rates on the OpenAI key. Scoring (four blind audits, two bonus probes, two blind visual judges) cost about $10.94 on the OpenRouter key through Claude Code (anthropic/claude-opus-5.5).

## 2026-11-15: add qwen4-max (75)

- **What changed:** a new card, `qwen4-max` (Qwen4-Max, released 2026-11-15), scored 75 on v4 (23rd of 52). Scoring docs v2/v3/v4 gain its rows; ranks below it move down one.
- **Operator:** nothing to do. The card is static (`entries/qwen4-max.html` plus its `entries/meta.json` record).
- **Cost:** the fair cell cost $4.32 in OpenRouter usage (Alibaba-served `qwen/qwen4-max`). Audits, blind judges and the bonus probe ran on the same OpenRouter key through Claude Code (anthropic/claude-opus-5.5).
