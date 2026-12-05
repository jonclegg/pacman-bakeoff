"""Sprite-fit check for the v5 visual rule (bench/scoring/v5.md).

Usage: uv run --with pillow --with numpy --with scipy python bench/playtest/fit.py SHOTS_DIR [name1,name2]

Reads the play shots that screenshots.py wrote (SHOTS_DIR/<name>/4-play-5s.jpg and 5-play-14s.jpg) and
measures, in each shot:

- corridor: the gap between the wall lines either side of a dot, the median over every dot whose
  corridor is bounded on both sides (blue wall pixels within three dot spacings);
- Pac-Man: the largest roughly square yellow blob inside the maze;
- ghosts: the largest roughly square red, pink, cyan and orange blobs inside the maze.

A blob with another of its colour beside it on the same line is a letter (READY!, PLAYER ONE), not a
sprite, and is skipped.

The maze is the bounding box of the large wall shapes (pieces within 8 px joined); dots and sprites
are only looked for inside it, so the HUD, logos and page chrome are ignored.

A sprite's size in tiles is its size divided by the dot spacing (the arcade's 8 px tile). The arcade's
Pac-Man is 13 px, about 1.6 tiles, and its ghosts 14 px, about 1.75.

A sprite's fit is its size (larger of width and height) divided by the corridor. Above 1.0 the sprite
is wider than the corridor and covers the walls. claude-opus-5-5, which looks close to the arcade,
measures 0.86 (Pac-Man) and 0.92 (ghosts).

Prints one JSON line per entry with the largest fit seen over the shots (unrounded), writes
SHOTS_DIR/fit.json, and saves close-ups for the judges in SHOTS_DIR/<name>/crops/ (each sprite at 2x,
from the shot where it measured largest, with a corridor's width of maze round it; the maze in quarters).
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

SHOTS = Path(sys.argv[1])
NAMES = sys.argv[2].split(",") if len(sys.argv) > 2 else sorted(p.name for p in SHOTS.iterdir() if p.is_dir())
FRAMES = ["4-play-5s.jpg", "5-play-14s.jpg"]  # the start shot is mostly READY! and PLAYER ONE text
GHOST_COLOURS = {
    "red": lambda r, g, b: (r > 200) & (g < 70) & (b < 70),
    "pink": lambda r, g, b: (r > 220) & (g > 140) & (g < 200) & (b > 200),
    "cyan": lambda r, g, b: (r < 90) & (g > 200) & (b > 200),
    "orange": lambda r, g, b: (r > 220) & (g > 140) & (g < 200) & (b < 110),
}


def blobs(mask, minimum_area):
    labels, count = ndimage.label(mask)
    found = []
    for index, region in enumerate(ndimage.find_objects(labels), start=1):
        area = int((labels[region] == index).sum())
        if area >= minimum_area:
            found.append((region[0].start, region[0].stop, region[1].start, region[1].stop, area))
    return found


def sprite_shaped(blob, spacing):
    """Roughly square and between half a dot spacing and four across: drops the ghost-house door,
    frames round the maze and whole words."""
    height, width = blob[1] - blob[0], blob[3] - blob[2]
    return 0.5 * spacing <= max(height, width) <= 4 * spacing and 0.6 < height / width < 1.6


def in_a_word(blob, others, spacing):
    """A letter of READY! or PLAYER ONE: another blob of the same colour and a similar height (half to
    twice) sits beside it on the same line, less than half a dot spacing away. Sprites have no such
    neighbour; a frame round the maze is far taller, so it doesn't count."""
    height = blob[1] - blob[0]
    for other in others:
        if other is blob or not 0.5 * height <= other[1] - other[0] <= 2 * height:
            continue
        overlap = min(blob[1], other[1]) - max(blob[0], other[0])
        gap = max(other[2] - blob[3], blob[2] - other[3])
        if overlap >= 0.5 * min(height, other[1] - other[0]) and 0 <= gap < 0.5 * spacing:
            return True
    return False


def sprites(mask, spacing):
    """Sprite-shaped blobs of one colour that aren't letters. Closing joins sprites that a CRT
    scanline effect slices into stripes."""
    found = blobs(ndimage.binary_closing(mask, iterations=3), int(spacing ** 2 * 0.05))
    return [d for d in found if d[4] >= spacing ** 2 * 0.2 and sprite_shaped(d, spacing)
            and not in_a_word(d, found, spacing)]


def measure(path):
    pixels = np.asarray(Image.open(path).convert("RGB")).astype(int)
    r, g, b = pixels[..., 0], pixels[..., 1], pixels[..., 2]
    wall = (b > 150) & (r < 120) & (g < 120)
    if wall.sum() < 1000:
        return None
    # The maze is the bounding box of the large wall shapes once pieces within 8 px are joined (walls
    # drawn as separate segments, and the outer border the tunnels split in two), so the HUD, logos and
    # page chrome round it are ignored.
    shapes = blobs(ndimage.binary_dilation(wall, iterations=8), 1)
    largest = max((d[1] - d[0]) * (d[3] - d[2]) for d in shapes)
    border = [d for d in shapes if (d[1] - d[0]) * (d[3] - d[2]) >= 0.2 * largest]
    top, bottom = min(d[0] for d in border) + 8, max(d[1] for d in border) - 9
    left, right = min(d[2] for d in border) + 8, max(d[3] for d in border) - 9
    inside = np.zeros_like(wall)
    inside[top:bottom + 1, left:right + 1] = True
    # Dots: small peach blobs (slightly dilated so JPEG-split dots join) that sit on a grid, i.e. have
    # another dot straight left, right, above or below at the most common such distance.
    dot_mask = ndimage.binary_dilation((r > 190) & (g > 140) & (g < 225) & (b > 100) & (b < 210)) & inside
    dot_blobs = [d for d in blobs(dot_mask, 6) if max(d[1] - d[0], d[3] - d[2]) < 0.02 * wall.shape[0]]
    if len(dot_blobs) < 20:
        return None
    centres = np.array([((d[0] + d[1]) / 2, (d[2] + d[3]) / 2) for d in dot_blobs])
    offset = np.abs(centres[:, None, :] - centres[None, :, :])
    aligned = (np.minimum(offset[..., 0], offset[..., 1]) < 2) & (np.maximum(offset[..., 0], offset[..., 1]) > 12)
    distances = np.where(aligned, offset.max(-1), np.inf)
    nearest = distances.min(1)
    if np.isfinite(nearest).sum() < 20:
        return None
    values, counts = np.unique(2 * np.round(nearest[np.isfinite(nearest)] / 2), return_counts=True)
    spacing = float(values[counts.argmax()])
    on_grid = np.abs(nearest - spacing) <= 0.15 * spacing
    centres = centres[on_grid]
    if len(centres) < 20:
        return None
    reach = int(3 * spacing)
    gaps = []
    for y, x in centres.astype(int):
        best = None
        for step_y, step_x in ((1, 0), (0, 1)):
            ends = []
            for sign in (-1, 1):
                for distance in range(1, reach):
                    yy, xx = y + sign * step_y * distance, x + sign * step_x * distance
                    if not (0 <= yy < wall.shape[0] and 0 <= xx < wall.shape[1]):
                        break
                    if wall[yy, xx]:
                        ends.append(distance)
                        break
            if len(ends) == 2:
                gap = ends[0] + ends[1] - 1
                best = gap if best is None else min(best, gap)
        if best is not None:
            gaps.append(best)
    if len(gaps) < 20:
        return None
    corridor = float(np.median(gaps))
    found = {"pacman": max(sprites((r > 200) & (g > 200) & (b < 110) & inside, spacing), key=lambda d: d[4], default=None)}
    for colour, test in GHOST_COLOURS.items():
        found[f"ghost-{colour}"] = max(sprites(test(r, g, b) & inside, spacing), key=lambda d: d[4], default=None)
    return {
        "spacing": spacing,
        "corridor": corridor,
        "maze": (top, bottom, left, right),
        # label: (fit, blob); the fit is unrounded so thresholds aren't decided on a rounded value.
        "sprites": {label: (max(d[1] - d[0], d[3] - d[2]) / corridor, d) for label, d in found.items() if d},
    }


def save_crops(name, shots, largest):
    """Close-ups for the judges: each sprite, from the shot where it measured largest, with a corridor's
    width of maze round it; and the maze in quarters."""
    directory = SHOTS / name / "crops"
    directory.mkdir(exist_ok=True)
    for label, (frame, (_, blob)) in largest.items():
        image = Image.open(SHOTS / name / frame).convert("RGB")
        pad = int(shots[frame]["corridor"])
        crop = image.crop((max(0, blob[2] - pad), max(0, blob[0] - pad), blob[3] + pad, blob[1] + pad))
        crop.resize((crop.width * 2, crop.height * 2), Image.NEAREST).save(directory / f"{label}.png")
    frame, shot = next(iter(shots.items()))
    image = Image.open(SHOTS / name / frame).convert("RGB")
    top, bottom, left, right = shot["maze"]
    middle_y, middle_x = (top + bottom) // 2, (left + right) // 2
    quarters = {"top-left": (left, top, middle_x, middle_y), "top-right": (middle_x, top, right, middle_y),
                "bottom-left": (left, middle_y, middle_x, bottom), "bottom-right": (middle_x, middle_y, right, bottom)}
    for label, box in quarters.items():
        image.crop(box).save(directory / f"maze-{label}.png")


def main():
    results = {}
    for name in NAMES:
        shots = {f: m for f, m in ((f, measure(SHOTS / name / f)) for f in FRAMES if (SHOTS / name / f).exists()) if m}
        if not shots:
            results[name] = {"measured": False}
        else:
            largest = {}
            for frame, shot in shots.items():
                for label, measured in shot["sprites"].items():
                    if label not in largest or measured[0] > largest[label][1][0]:
                        largest[label] = (frame, measured)
            save_crops(name, shots, largest)
            ghosts = [fit for label, (_, (fit, _)) in largest.items() if label.startswith("ghost")]
            tiles = {label: (lambda blob: max(blob[1] - blob[0], blob[3] - blob[2]) / shots[frame]["spacing"])(blob)
                     for label, (frame, (_, blob)) in largest.items()}
            ghost_tiles = [size for label, size in tiles.items() if label.startswith("ghost")]
            results[name] = {
                "measured": True,
                "corridor_tiles": float(np.median([s["corridor"] / s["spacing"] for s in shots.values()])),
                "pacman_fit": largest["pacman"][1][0] if "pacman" in largest else None,
                "ghost_fit": max(ghosts) if ghosts else None,
                "pacman_tiles": tiles.get("pacman"),
                "ghost_tiles": max(ghost_tiles) if ghost_tiles else None,
            }
        print(json.dumps({"name": name, **results[name]}), flush=True)
    (SHOTS / "fit.json").write_text(json.dumps(results, indent=1))


main()
