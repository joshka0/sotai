#!/usr/bin/env python3
"""Generate board export coverage from the pinned fonts' cmap tables."""

import json
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
BOARD = ROOT / "web/src/diagrams/native/fonts"
FACES = {
    "notoSans": "@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf",
    "notoArabic": "@expo-google-fonts/noto-sans-arabic/400Regular/NotoSansArabic_400Regular.ttf",
    "notoEmoji": "@expo-google-fonts/noto-emoji/400Regular/NotoEmoji_400Regular.ttf",
}


def characters(path):
    with TTFont(path, lazy=True) as font:
        return set(font.getBestCmap())


def declared_ranges(value):
    result = []
    for item in value.split(","):
        first, *rest = item.strip()[2:].split("-")
        result.append((int(first, 16), int(rest[0], 16) if rest else int(first, 16)))
    return result


def intervals(points):
    result = []
    for point in sorted(points):
        if result and point == result[-1][1] + 1:
            result[-1][1] = point
        else:
            result.append([point, point])
    return result


manifest = json.loads((BOARD / "manifest.json").read_text())
families = {}
for asset in manifest:
    points = characters(BOARD / "assets" / asset["file"])
    if asset["range"]:
        ranges = declared_ranges(asset["range"])
        points = {point for point in points if any(first <= point <= last for first, last in ranges)}
    families.setdefault(str(asset["id"]), set()).update(points)

coverage = {
    "board": {key: intervals(value) for key, value in families.items()},
    "export": {name: intervals(characters(ROOT / "node_modules" / path)) for name, path in FACES.items()},
}
(BOARD / "coverage.json").write_text(json.dumps(coverage, separators=(",", ":")) + "\n")
