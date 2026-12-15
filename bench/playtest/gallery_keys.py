"""In-gallery keyboard check.

Usage: python3 bench/playtest/gallery_keys.py slug1,slug2 [--base URL] [--engine chromium|webkit] [--headed]

--base is the gallery URL (default the dev preview); use https://wooten-labs.com/pacman-bench/ for prod
or http://127.0.0.1:PORT/ for a local server. Exits 1 if any card fails.

run.py drives each game as a top-level page, where the page already has keyboard focus. Players meet it
inside the gallery's play view, in an iframe: a game that cancels pointerdown (preventDefault) never gets
focus from a click there, so its arrow keys went nowhere and Enter closed the play view. Opening a card
through #slug, this checks that
  1. with no click, ArrowUp reaches the game frame (the gallery moves focus into it on open);
  2. after focus is moved to BACK and the game is clicked, ArrowLeft reaches the game again;
  3. Enter goes to the game and does not close the play view.
A card that fails 1 or 2 on a gallery that has the focus fix is the game's fault: mark Controls major.
"""
import argparse, json, sys
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("slugs")
ap.add_argument("--base", default="https://jonclegg.github.io/pacman-bakeoff/dev/")
ap.add_argument("--engine", default="chromium", choices=["chromium", "webkit"])
ap.add_argument("--headed", action="store_true")
args = ap.parse_args()
base = args.base if args.base.endswith("/") else args.base + "/"

RECORD = "() => { window.__keys = []; addEventListener('keydown', e => window.__keys.push(e.key), true); }"

def game_frame(page, slug):
    for f in page.frames:
        if f != page.main_frame and f"/entries/{slug}" in f.url:
            return f
    return None

def keys(page, slug):
    # [] once the game frame is gone (Enter on BACK closes the play view)
    f = game_frame(page, slug)
    return f.evaluate("window.__keys") if f else []

def tap(page, key):
    page.keyboard.down(key); page.wait_for_timeout(80); page.keyboard.up(key); page.wait_for_timeout(120)

def check(browser, slug):
    page = browser.new_page(viewport={"width": 1280, "height": 1000})
    out = {"slug": slug}
    try:
        page.goto(f"{base}#{slug}")
        page.wait_for_selector(".play:not([hidden])", timeout=15000)
        page.wait_for_function(
            "(s) => [...document.querySelectorAll('iframe.play-frame')].some(f => f.contentWindow.location.href.includes('/entries/' + s))",
            arg=slug, timeout=15000)
        page.wait_for_timeout(1500)
        game_frame(page, slug).evaluate(RECORD)
        tap(page, "ArrowUp")
        out["open_arrow_up"] = "ArrowUp" in keys(page, slug)
        page.focus(".play-back")
        box = page.locator("iframe.play-frame").bounding_box()
        page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] * 0.45)
        page.wait_for_timeout(300)
        game_frame(page, slug).evaluate("window.__keys.length = 0")
        tap(page, "ArrowLeft")
        out["click_arrow_left"] = "ArrowLeft" in keys(page, slug)
        tap(page, "Enter")
        out["enter_to_game"] = "Enter" in keys(page, slug)
        out["play_still_open"] = page.locator(".play").is_visible()
    except Exception as err:
        out["error"] = str(err)[:160]
    page.close()
    out["ok"] = all(out.get(k) for k in ("open_arrow_up", "click_arrow_left", "enter_to_game", "play_still_open"))
    return out

with sync_playwright() as p:
    browser = getattr(p, args.engine).launch(headless=not args.headed)
    results = [check(browser, s) for s in args.slugs.split(",") if s]
    browser.close()
for r in results:
    print(json.dumps(r))
bad = [r["slug"] for r in results if not r["ok"]]
print(f"{args.engine}: {len(results) - len(bad)}/{len(results)} ok" + (f", FAILED: {', '.join(bad)}" if bad else ""))
sys.exit(1 if bad else 0)
