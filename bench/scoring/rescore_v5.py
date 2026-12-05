"""Apply the v5 rule (bench/scoring/v5.md) to the judge marks and the measured checks.

Usage: python3 bench/scoring/rescore_v5.py FIT_JSON [--write]

FIT_JSON is what bench/playtest/fit.py wrote. Judge marks come from bench/scoring/v5_judges.json for
the cards re-judged the v5 way, and from the v4 findings table for the rest. Prints one Markdown row per card (v4, the
measured fits, the floors they set, v5) in v5 rank order. With --write it sets `score` in
entries/meta.json for every card the rule applies to.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
V4 = (ROOT / "bench/scoring/v4.md").read_text()
MEASURED = json.loads(Path(sys.argv[1]).read_text())
WRITE = "--write" in sys.argv[2:]
# slug: {"V1".."V5": "judge1/judge2" marks as in v4.md (ok, mi, MA), "retro": "yes/no"}
REJUDGED = json.loads((ROOT / "bench/scoring/v5_judges.json").read_text())

COST = {"V1": (3, 6), "V2": (3, 6), "V3": (2, 4), "V4": (1, 2), "V5": (2, 4)}
PACMAN_FIT = (1.0, 1.15)     # minor above the first, major above the second
GHOST_FIT = (1.05, 1.2)
TOO_SMALL = 1.2              # sprite under this many dot spacings (arcade: Pac-Man 1.6, ghosts 1.75): minor


def entry(cell):
    return re.sub(r"\s*\*\(.*?\)\*", "", cell).strip()


def rows(heading):
    section = V4.split(heading, 1)[1]
    found = []
    for line in section.splitlines():
        if line.startswith("## "):
            break
        if line.startswith("| ") and not line.startswith("| ---") and not line.startswith("|---"):
            found.append([c.strip() for c in line.strip("|").split("|")])
    return found[1:]


def judged(mark, check):
    """Mean deduction of the two judges' marks, e.g. 'mi/MA' on the maze is 4.5."""
    if "/" not in mark:
        return 0.0
    total = 0
    for one in mark.split("/"):
        total += {"ok": 0, "na": 0, "n": 0, "mi": COST[check][0], "MA": COST[check][1]}.get(one, 0)
    return total / 2


def floor(value, thresholds, check):
    """The deduction a measured fit sets as the least a check can cost."""
    if value is None:
        return 0
    minor, major = thresholds
    return COST[check][1] if value > major else COST[check][0] if value > minor else 0


def small(value, check):
    """The minor deduction when a sprite is drawn well under arcade size."""
    return COST[check][0] if value is not None and value < TOO_SMALL else 0


def shown(measured, key):
    """A fit for the table, to 2 places; the floors use the unrounded value."""
    if not measured.get("measured"):
        return "–"
    return "none seen" if measured[key] is None else f"{measured[key]:.2f}"


def main():
    results = {r[1] if r[0][0].isdigit() else r[0]: r for r in rows("## Results")}
    findings = {entry(r[0]): r for r in rows("## Findings per card")}
    lines = []
    for name_cell, result in results.items():
        name = entry(name_cell)
        v3, v4 = int(result[2]), int(result[5].strip("*"))
        applied = not result[3].startswith("(")
        measured = MEASURED.get(name, {"measured": False})
        marks = findings.get(name)
        if not applied or not marks or not measured.get("measured"):
            lines.append((v4, name, v4, measured, None, "rule not applied" if not applied else "not measured"))
            continue
        bonus = int(result[4].strip("+()"))
        if name in REJUDGED:
            # B3 needs both judges' yes; swap v4's B3 point for the re-judge's.
            bonus += (REJUDGED[name]["retro"] == "yes/yes") - (marks[9] == "yes/yes")
            marks = [marks[0]] + [REJUDGED[name][check] for check in COST] + marks[6:]
        judges = {check: judged(marks[i], check) for i, check in enumerate(COST, start=1)}
        floors = {
            "V2": max(floor(measured["ghost_fit"], GHOST_FIT, "V2"), small(measured["ghost_tiles"], "V2")),
            "V3": max(floor(measured["pacman_fit"], PACMAN_FIT, "V3"), small(measured["pacman_tiles"], "V3")),
        }
        visual = sum(max(judges[c], floors.get(c, 0)) for c in COST)
        v5 = min(100, int(v3 - visual + bonus + 0.5))
        lines.append((v5, name, v4, measured, (visual, floors, bonus), None))
    lines.sort(key=lambda line: -line[0])
    print("| Entry | v4 | Pac-Man fit | Ghost fit | Pac-Man tiles | Ghost tiles | Floor V2/V3 | −Visual | Bonus | v5 | Δ |")
    print("|---|---|---|---|---|---|---|---|---|---|---|")
    meta = json.loads((ROOT / "entries/meta.json").read_text())
    for v5, name, v4, measured, detail, why in lines:
        pac, ghost, pac_tiles, ghost_tiles = (shown(measured, k) for k in ("pacman_fit", "ghost_fit", "pacman_tiles", "ghost_tiles"))
        if detail:
            visual, floors, bonus = detail
            print(f"| {name} | {v4} | {pac} | {ghost} | {pac_tiles} | {ghost_tiles} | {floors['V2']}/{floors['V3']} "
                  f"| −{visual:g} | +{bonus} | **{v5}** | {v5 - v4:+d} |")
            for card in meta:
                if card["slug"] == name:
                    card["score"] = v5
        else:
            print(f"| {name} | {v4} | {pac} | {ghost} | {pac_tiles} | {ghost_tiles} | ({why}) | | | **{v5}** | +0 |")
    if WRITE:
        (ROOT / "entries/meta.json").write_text(json.dumps(meta, indent=2) + "\n")


main()
