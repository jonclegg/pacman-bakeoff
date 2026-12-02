#!/usr/bin/env python3
"""Measure how alike every pair of entries is, and write entries/similarity.json for the gallery.

Each pair gets three scores, each a percentile among all pairs (90 = more alike than 90% of pairs):
  code       TF-IDF cosine over JavaScript token 3-grams. Strings and numbers are masked; names are kept,
             because naming is a model habit.
  style      cosine over z-scored surface habits: var/let/const, arrows, comments, quotes, line shape, naming.
  decisions  weighted Jaccard over design choices: render tech, maze encoding, loop, keys, sound, fonts,
             colours. Rarer shared choices weigh more; choices only one entry makes are ignored.
Likeness is the mean of the three. The report checks the measure: for each model with a same-company
sibling, is its closest match a sibling? Stdlib only, deterministic, about 3 seconds.

  python3 bench/similarity.py           # rewrite entries/similarity.json and print the report
  python3 bench/similarity.py --check   # exit 1 if entries/similarity.json is out of date
"""
import argparse
import json
import math
import pathlib
import re
import sys
from collections import Counter

REPO = pathlib.Path(__file__).resolve().parent.parent
ENTRIES = REPO / "entries"
OUTPUT = ENTRIES / "similarity.json"
NEIGHBOURS = 5

# Same prefixes as COMPANIES in arcade.js; used only for the sibling check in the report.
COMPANY_PREFIXES = {
    "amazon": "Amazon", "ergo": "Amazon", "beam": "Reflection AI", "claude": "Anthropic", "cursor": "Cursor",
    "deepseek": "DeepSeek", "gemini": "Google", "glm": "Z.ai", "gpt": "OpenAI", "grok": "xAI",
    "kimi": "Moonshot AI", "mercury": "Inception", "minimax": "MiniMax", "mistral": "Mistral AI", "muse": "Meta",
    "qwen": "Alibaba", "recursive": "Recursive", "tencent": "Tencent",
}

TOKEN = re.compile(r"[A-Za-z_$][\w$]*|0x[0-9a-fA-F]+|\d+\.?\d*|===|!==|=>|\+\+|--|&&|\|\||[{}()\[\];,.<>=+\-*/%!?:&|^~]")
STRING = re.compile(r"'(?:\\.|[^'\\\n])*'|\"(?:\\.|[^\"\\\n])*\"|`(?:\\.|[^`\\])*`")
COMMENT = re.compile(r"/\*.*?\*/|//[^\n]*", re.S)
NUMBER = re.compile(r"0x[0-9a-fA-F]+|\d+\.?\d*")
# A name that looks coined (camelCase, snake_case or UPPER_CASE), not a plain word like "depth".
COINED_NAME = re.compile(r"[a-z][a-z0-9]*[A-Z]\w*|\w+_\w+|[A-Z][A-Z0-9]{3,}")

# Style feature -> (phrase when far above the field, phrase when far below). None: not worth saying.
STYLE_PHRASES = {
    "var_share": ("declares everything with var", None), "const_share": ("const-first", "almost no const"),
    "let_share": ("let-heavy", None), "arrow_rate": ("lots of arrow functions", "few arrow functions"),
    "function_keyword_rate": ("classic function declarations", None), "class_rate": ("built from classes", None),
    "this_rate": ("object-oriented (this.*)", None), "average_line_length": ("long, dense lines", "short lines"),
    "long_line_share": ("many 120+ character lines", None), "semicolons_per_line": ("several statements per line", None),
    "comment_share": ("heavily commented", "barely commented"), "banner_comments": ("section banner comments", None),
    "jsdoc_share": ("JSDoc comments", None), "double_quote_share": ("double quotes", "single quotes"),
    "template_share": ("template strings", None), "upper_constant_share": ("UPPER_CASE constants", None),
    "snake_share": ("snake_case names", None), "short_name_share": ("terse 1-2 letter names", "long descriptive names"),
    "ternary_rate": ("ternary-heavy", None), "css_share": ("styled page around the game", "bare canvas page"),
    "log_size": ("large file", "small file"), "tab_indent": ("tab indents", None), "indent_unit": ("wide indents", None),
}

# Design choice -> (regex over the whole page, label shown as evidence or None to keep it out of the evidence).
CHOICE_PATTERNS = {
    "audio:webaudio": (r"AudioContext", None), "audio:oscillator": (r"createOscillator", None),
    "audio:noise_buffer": (r"createBuffer", "noise-buffer sound"), "audio:siren": (r"siren", None),
    "storage:localstorage": (r"localStorage", None), "input:wasd": (r"['\"](?:KeyW|w)['\"]", "WASD keys"),
    "input:pause_p": (r"['\"](?:KeyP|p)['\"]", "P to pause"), "input:mute_m": (r"['\"](?:KeyM|m)['\"]", "M to mute"),
    "input:touch": (r"touchstart|pointerdown", None), "input:swipe": (r"swipe|touchend|pointerup", "swipe controls"),
    "input:onscreen_pad": (r"<button[^>]*(?:dir|arrow|left|up)", "on-screen d-pad"),
    "ghost:elroy": (r"elroy", "Cruise Elroy"), "ghost:scatter": (r"scatter", None), "ghost:eyes": (r"eyes", None),
    "ghost:frightened": (r"fright", None), "ghost:dot_counter": (r"dotCounter|dot_counter|dotLimit", "dot-counter ghost release"),
    "fruit": (r"cherr|fruit", None), "intermission": (r"intermission|cutscene", "intermission"),
    "attract": (r"attract|demo mode", "attract mode"), "extra_life": (r"extra ?life|10000", None),
    "debug_hook": (r"window\.(?:__|game|debug|pac)", "debug hook on window"), "dpr_scaling": (r"devicePixelRatio", None),
    "pixel_sprites": (r"sprite|bitmap|pixel", "pixel sprites"), "level_flash": (r"flash", None),
    "ready_text": (r"READY!", None), "game_over_text": (r"GAME\s*OVER", None),
    "press_start_text": (r"PRESS|INSERT COIN|PUSH START", None), "font:press_start": (r"Press Start 2P", "Press Start 2P font"),
    "font:courier": (r"Courier", "Courier font"), "font:monospace": (r"monospace", None),
    "page:chrome": (r"<header|<aside|<footer|<section", "page chrome (header/aside)"),
    "glow": (r"shadowBlur|box-shadow|drop-shadow", "glow effects"),
    "rounded_walls": (r"arcTo|quadraticCurveTo|lineJoin\s*=\s*['\"]round", "rounded walls"),
    "classes": (r"\bclass\s+[A-Z]", "ES classes"), "high_score": (r"high ?score|hiscore|hi-score|best", None),
    "pause_overlay": (r"PAUSED", "PAUSED overlay"), "speed_table": (r"0\.75|0\.8\b|0\.85|0\.9\b|0\.95", None),
    "tunnel_slow": (r"tunnel", "tunnel slow-down"),
}
STRUCTURE_LABELS = {
    "render:svg": "SVG rendering", "render:dom": "DOM rendering", "wrapper:iife": "wrapped in one function",
    "use_strict": "'use strict'", "maze:number_grid": "maze as number grid", "loop:fixed_step": "fixed-step loop",
    "loop:variable_dt": "variable-dt loop",
}
CHOICE_LABELS = {**STRUCTURE_LABELS, **{key: label for key, (_, label) in CHOICE_PATTERNS.items() if label}}


def company(slug):
    prefix = re.match(r"[a-z]+", slug).group(0)
    if prefix not in COMPANY_PREFIXES:
        sys.exit(f"{slug}: no company for prefix {prefix!r}; add it to COMPANY_PREFIXES")
    return COMPANY_PREFIXES[prefix]


def scripts(html):
    return "\n".join(re.findall(r"<script[^>]*>(.*?)</script>", html, re.S | re.I))


def tokens(javascript):
    javascript = STRING.sub(" STR ", COMMENT.sub(" ", javascript))
    return ["NUM" if NUMBER.fullmatch(token) else token for token in TOKEN.findall(javascript)]


def code_vectors(token_lists):
    grams = {slug: Counter(zip(seq, seq[1:], seq[2:])) for slug, seq in token_lists.items()}
    document_frequency = Counter(gram for counter in grams.values() for gram in counter)
    count = len(grams)
    vectors = {}
    for slug, counter in grams.items():
        vector = {gram: (1 + math.log(n)) * (math.log((1 + count) / (1 + document_frequency[gram])) + 1) for gram, n in counter.items()}
        norm = math.sqrt(sum(v * v for v in vector.values()))
        vectors[slug] = {gram: v / norm for gram, v in vector.items()}
    return vectors


def sparse_cosine(a, b):
    if len(a) > len(b):
        a, b = b, a
    return sum(v * b.get(k, 0) for k, v in a.items())


def style_features(html, token_list):
    javascript = scripts(html)
    lines = [line for line in javascript.split("\n") if line.strip()]
    line_count = len(lines)
    token_count = len(token_list)
    names = [t for t in token_list if re.fullmatch(r"[A-Za-z_$][\w$]*", t)]
    comments = COMMENT.findall(javascript)
    quotes = Counter(s[0] for s in STRING.findall(javascript))
    quote_count = max(sum(quotes.values()), 1)
    indents = [len(line) - len(line.lstrip(" ")) for line in lines if line.startswith(" ")]
    declarations = Counter(t for t in token_list if t in ("var", "let", "const"))
    declaration_count = max(sum(declarations.values()), 1)
    css = "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", html, re.S | re.I))
    return {
        "var_share": declarations["var"] / declaration_count,
        "let_share": declarations["let"] / declaration_count,
        "const_share": declarations["const"] / declaration_count,
        "arrow_rate": token_list.count("=>") / token_count * 100,
        "function_keyword_rate": token_list.count("function") / token_count * 100,
        "class_rate": token_list.count("class") / token_count * 1000,
        "this_rate": token_list.count("this") / token_count * 100,
        "strict_equality_share": token_list.count("===") / max(token_list.count("===") + token_list.count("=="), 1),
        "semicolons_per_line": token_list.count(";") / line_count,
        "average_line_length": sum(len(line) for line in lines) / line_count,
        "long_line_share": sum(len(line) > 120 for line in lines) / line_count,
        "comment_share": sum(len(c) for c in comments) / len(javascript),
        "banner_comments": sum(bool(re.search(r"(={4,}|-{6,}|\*{6,}|#{4,})", c)) for c in comments) / line_count * 100,
        "jsdoc_share": sum(c.startswith("/**") for c in comments) / max(len(comments), 1),
        "double_quote_share": quotes['"'] / quote_count,
        "template_share": quotes["`"] / quote_count,
        "indent_unit": min([i for i in indents if i > 0], default=0),
        "tab_indent": sum(line.startswith("\t") for line in lines) / line_count,
        "upper_constant_share": sum(bool(re.fullmatch(r"[A-Z][A-Z0-9_]{2,}", t)) for t in names) / len(names),
        "snake_share": sum("_" in t.strip("_") and t != t.upper() for t in names) / len(names),
        "short_name_share": sum(len(t) <= 2 for t in names) / len(names),
        "average_name_length": sum(map(len, names)) / len(names),
        "ternary_rate": token_list.count("?") / token_count * 100,
        "css_share": len(css) / len(html),
        "log_size": math.log(len(html)),
    }


def zscores(features):
    keys = list(next(iter(features.values())))
    count = len(features)
    means = {k: sum(f[k] for f in features.values()) / count for k in keys}
    deviations = {k: math.sqrt(sum((f[k] - means[k]) ** 2 for f in features.values()) / count) or 1 for k in keys}
    return keys, {slug: [(f[k] - means[k]) / deviations[k] for k in keys] for slug, f in features.items()}


def dense_cosine(a, b):
    return sum(x * y for x, y in zip(a, b)) / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))


def decisions(html):
    javascript = scripts(html)
    found = set()
    if re.search(r"getContext\(\s*['\"]2d", javascript):
        found.add("render:canvas")
    else:
        found.add("render:svg" if re.search(r"<svg|createElementNS", html, re.I) else "render:dom")
    if re.search(r"^\s*\(\s*(function|\(\)\s*=>)", javascript, re.M):
        found.add("wrapper:iife")
    else:
        found.add("wrapper:module" if re.search(r"type=['\"]module", html) else "wrapper:global")
    if re.search(r"['\"]use strict['\"]", javascript):
        found.add("use_strict")
    maze_rows = re.findall(r"['\"`]([#.oO*=\-| _A-Za-z0-9]{26,30})['\"`]", javascript)
    if maze_rows:
        found.add("maze:string_rows")
        characters = Counter("".join(maze_rows))
        found.add("maze_wall_char:" + characters.most_common(1)[0][0])
        found.update("maze_energizer_char:" + symbol for symbol in "oO*" if characters[symbol] >= 4)
    else:
        found.add("maze:number_grid" if re.search(r"\[\s*(?:[0-9],\s*){20,}", javascript) else "maze:other")
    tile = re.search(r"\b(?:TILE|TILE_SIZE|TS|T|CELL|CELL_SIZE|tile|tileSize)\s*=\s*(\d+)", javascript)
    found.add("tile:" + (tile.group(1) if tile else "?"))
    if re.search(r"accum|STEP\s*=|FIXED|1000\s*/\s*60|1\s*/\s*60", javascript, re.I):
        found.add("loop:fixed_step")
    else:
        found.add("loop:variable_dt" if re.search(r"\bdt\b", javascript) else "loop:per_frame")
    found.update(key for key, (pattern, _) in CHOICE_PATTERNS.items() if re.search(pattern, html, re.I))
    found.update("color:" + c.lower() for c in re.findall(r"#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b", html))
    title = re.search(r"<title>(.*?)</title>", html, re.S | re.I)
    found.add("title:" + (title.group(1).strip().lower() if title else ""))
    return found


def percentile_ranks(values):
    ordered = sorted(values.values())
    rank = {}
    for i, value in enumerate(ordered):
        rank[value] = (i + 1) / len(ordered)  # ties take the highest rank
    return {pair: rank[value] for pair, value in values.items()}


def build():
    entries = json.loads((ENTRIES / "meta.json").read_text())
    slugs = sorted(entry["slug"] for entry in entries)
    sources = {slug: (ENTRIES / f"{slug}.html").read_text() for slug in slugs}
    count = len(slugs)
    token_lists = {slug: tokens(scripts(html)) for slug, html in sources.items()}
    for slug, token_list in token_lists.items():
        if len(token_list) < 3:
            sys.exit(f"{slug}: no inline <script> code to compare; bench/similarity.py needs the game's JavaScript in the page")

    vectors = code_vectors(token_lists)
    style_keys, style = zscores({slug: style_features(sources[slug], token_lists[slug]) for slug in slugs})
    choice_sets = {slug: decisions(html) for slug, html in sources.items()}
    choice_frequency = Counter(choice for choices in choice_sets.values() for choice in choices)
    weight = {choice: math.log(count / n) + 0.1 for choice, n in choice_frequency.items()}

    def weighted_jaccard(a, b):
        union = [c for c in a | b if choice_frequency[c] > 1]
        return sum(weight[c] for c in a & b if choice_frequency[c] > 1) / sum(weight[c] for c in union)

    pairs = [(a, b) for a in slugs for b in slugs if a != b]
    layers = {
        "code": percentile_ranks({(a, b): sparse_cosine(vectors[a], vectors[b]) for a, b in pairs}),
        "style": percentile_ranks({(a, b): dense_cosine(style[a], style[b]) for a, b in pairs}),
        "decisions": percentile_ranks({(a, b): weighted_jaccard(choice_sets[a], choice_sets[b]) for a, b in pairs}),
    }
    likeness = {pair: sum(layer[pair] for layer in layers.values()) / len(layers) for pair in pairs}

    def closest(slug, k):
        return sorted((b for b in slugs if b != slug), key=lambda b: (-likeness[(slug, b)], b))[:k]

    def traits(slug):
        picked = []
        for key, z in sorted(zip(style_keys, style[slug]), key=lambda item: -abs(item[1])):
            phrase = STYLE_PHRASES.get(key, (None, None))[0 if z > 0 else 1]
            if abs(z) >= 1.0 and phrase and phrase not in picked:
                picked.append(phrase)
        return picked[:3]

    names = {slug: set(re.findall(r"\b[A-Za-z_$][\w$]{3,}\b", COMMENT.sub(" ", scripts(html)))) for slug, html in sources.items()}
    name_frequency = Counter(name for found in names.values() for name in found)
    trait_sets = {slug: traits(slug) for slug in slugs}

    def evidence(a, b):
        shared_choices = choice_sets[a] & choice_sets[b]
        return {
            "names": sorted(n for n in names[a] & names[b] if name_frequency[n] == 2 and COINED_NAME.fullmatch(n))[:5],
            "traits": sorted(set(trait_sets[a]) & set(trait_sets[b])),
            "choices": [CHOICE_LABELS[c] for c in sorted((c for c in shared_choices if c in CHOICE_LABELS and choice_frequency[c] <= count * 0.35),
                                                         key=lambda c: (choice_frequency[c], c))[:4]],
            "colors": [c[len("color:"):] for c in sorted((c for c in shared_choices if c.startswith("color:") and choice_frequency[c] <= 3),
                                                         key=lambda c: (choice_frequency[c], c))[:6]],
        }

    as_score = lambda value: round(value * 100)
    with_sibling = [s for s in slugs if any(company(o) == company(s) for o in slugs if o != s)]
    chance = sum(sum(company(o) == company(s) for o in slugs if o != s) / (count - 1) for s in with_sibling)
    same_company = sorted(v for (a, b), v in likeness.items() if company(a) == company(b))
    other_company = sorted(v for (a, b), v in likeness.items() if company(a) != company(b))
    return {
        "method": "bench/similarity.py",
        "validation": {
            "models": len(with_sibling),
            "closest_is_sibling": sum(company(closest(s, 1)[0]) == company(s) for s in with_sibling),
            "sibling_in_top_3": sum(any(company(b) == company(s) for b in closest(s, 3)) for s in with_sibling),
            "by_chance": round(chance),
        },
        "scale": {
            "same_company_median": as_score(same_company[len(same_company) // 2]),
            "other_company_median": as_score(other_company[len(other_company) // 2]),
        },
        "slugs": slugs,
        "likeness": [[None if a == b else as_score(likeness[(a, b)]) for b in slugs] for a in slugs],
        "entries": {
            slug: {
                "traits": trait_sets[slug],
                "closest": [
                    {"slug": b, "likeness": as_score(likeness[(slug, b)]),
                     **{name: as_score(layer[(slug, b)]) for name, layer in layers.items()}, **evidence(slug, b)}
                    for b in closest(slug, NEIGHBOURS)
                ],
            }
            for slug in slugs
        },
    }


def serialize(result):
    # One line per entry and per matrix row keeps the file small and its diffs readable.
    compact = lambda value: json.dumps(value, separators=(",", ":"))
    head = ",\n".join(f" {json.dumps(key)}: {compact(result[key])}" for key in ("method", "validation", "scale", "slugs"))
    entries = ",\n".join(f"  {json.dumps(slug)}: {compact(entry)}" for slug, entry in result["entries"].items())
    rows = ",\n".join(f"  {compact(row)}" for row in result["likeness"])
    return f'{{\n{head},\n "entries": {{\n{entries}\n }},\n "likeness": [\n{rows}\n ]\n}}\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="exit 1 if entries/similarity.json is out of date")
    args = parser.parse_args()
    if args.check:
        if not OUTPUT.exists() or OUTPUT.read_text() != serialize(build()):
            sys.exit(f"{OUTPUT.relative_to(REPO)} is out of date: run python3 bench/similarity.py")
        return
    report(write())


def write():
    result = build()
    OUTPUT.write_text(serialize(result))
    return result


def report(result):
    v, s = result["validation"], result["scale"]
    print(f"wrote {OUTPUT.relative_to(REPO)} for {len(result['slugs'])} entries")
    print(f"closest match is a same-company sibling for {v['closest_is_sibling']} of {v['models']} models "
          f"({v['sibling_in_top_3']} in top 3; chance ~{v['by_chance']})")
    print(f"median likeness: same company {s['same_company_median']}, different company {s['other_company_median']}")


if __name__ == "__main__":
    main()
