"""Concept-to-Palette Helper: quantizes AI concept art into a 16-bit studio palette JSON."""

from __future__ import annotations

import argparse
import json
import math
import sys
from collections import Counter
from pathlib import Path
from typing import Dict, List, Tuple

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from studio.image_io import RGBA, load_any_image_rgba
from studio.palette import load_palette

RGB = Tuple[int, int, int]


def _detect_corner_bg(pixels: List[List[RGBA]], w: int, h: int) -> RGB:
    """Estimate background color from image corners."""
    samples: List[RGB] = []
    for cy, cx in ((1, 1), (1, w - 2), (h - 2, 1), (h - 2, w - 2)):
        y = max(0, min(h - 1, cy))
        x = max(0, min(w - 1, cx))
        if pixels[y][x][3] >= 128:
            samples.append(pixels[y][x][:3])
    if not samples:
        return (0, 255, 0)
    return Counter(samples).most_common(1)[0][0]


def _is_background_pixel(rgba: RGBA, bg_mode: str, corner_bg: RGB) -> bool:
    r, g, b, a = rgba
    if a < 128:
        return True
    if bg_mode == "none":
        return False
    if bg_mode == "green" or (bg_mode == "auto" and corner_bg[1] > 180 and corner_bg[1] - max(corner_bg[0], corner_bg[2]) > 70):
        # Reject pure green chroma and dark/mid green JPEG edge fringe around outlines
        return (g > 140 and (g - max(r, b)) > 45) or (g > max(r, b) + 18 and g > r * 1.35 and g > b * 1.35)
    if bg_mode == "magenta" or (bg_mode == "auto" and corner_bg[0] > 180 and corner_bg[2] > 180 and min(corner_bg[0], corner_bg[2]) - corner_bg[1] > 70):
        return (r > 140 and b > 140 and (min(r, b) - g) > 45) or (min(r, b) > g + 18 and r > g * 1.35 and b > g * 1.35)
    if bg_mode == "auto":
        dist = math.sqrt((r - corner_bg[0]) ** 2 + (g - corner_bg[1]) ** 2 + (b - corner_bg[2]) ** 2)
        return dist < 38.0
    return False


def median_cut_quantize(color_counts: Dict[RGB, int], max_colors: int) -> List[RGB]:
    """Pure-Python weighted median-cut quantizer returning up to max_colors RGB centroids."""
    if not color_counts:
        return []
    items = list(color_counts.items())
    if len(items) <= max_colors:
        return [rgb for rgb, _ in sorted(items, key=lambda kv: -kv[1])]

    buckets: List[List[Tuple[RGB, int]]] = [items]
    while len(buckets) < max_colors:
        # Pick bucket with largest weighted RGB channel span
        best_idx = -1
        best_range = -1
        best_chan = 0
        for idx, bucket in enumerate(buckets):
            if len(bucket) < 2:
                continue
            for ch in range(3):
                vals = [rgb[ch] for rgb, _ in bucket]
                span = max(vals) - min(vals)
                if span > best_range:
                    best_range = span
                    best_idx = idx
                    best_chan = ch
        if best_idx < 0 or best_range <= 4:
            break
        bucket = sorted(buckets.pop(best_idx), key=lambda kv: kv[0][best_chan])
        total_w = sum(w for _, w in bucket)
        acc = 0
        split = len(bucket) // 2
        for i, (_, w) in enumerate(bucket):
            acc += w
            if acc >= total_w / 2 and 0 < i < len(bucket):
                split = i
                break
        buckets.append(bucket[:split])
        buckets.append(bucket[split:])

    centroids: List[RGB] = []
    for bucket in buckets:
        tw = sum(w for _, w in bucket)
        r = round(sum(rgb[0] * w for rgb, w in bucket) / tw)
        g = round(sum(rgb[1] * w for rgb, w in bucket) / tw)
        b = round(sum(rgb[2] * w for rgb, w in bucket) / tw)
        centroids.append((r, g, b))
    return centroids


def extract_16bit_palette(
    image_path: str | Path,
    palette_name: str = "extracted_16bit",
    max_colors: int = 22,
    bg_mode: str = "auto",
) -> Dict:
    """Extract a 16-bit studio palette dict from a concept image (.png/.jpg)."""
    if max_colors > 28:
        raise ValueError("max_colors must be <= 28 so ink/transparent fit within 32-color 16-bit cap")
    w, h, pixels = load_any_image_rgba(image_path)
    corner_bg = _detect_corner_bg(pixels, w, h)

    # Sample up to ~80k pixels evenly for fast quantization on high-res concept images
    step = max(1, int(math.sqrt((w * h) / 80000)))
    counts: Counter[RGB] = Counter()
    for y in range(0, h, step):
        row = pixels[y]
        for x in range(0, w, step):
            rgba = row[x]
            if not _is_background_pixel(rgba, bg_mode, corner_bg):
                counts[rgba[:3]] += 1

    raw_centroids = median_cut_quantize(dict(counts), max_colors=max_colors)

    # Deduplicate close shades and sort dark -> light for clean ramp inspection
    deduped: List[RGB] = []
    for rgb in raw_centroids:
        if all(math.dist(rgb, existing) >= 14.0 for existing in deduped):
            deduped.append(rgb)
    deduped.sort(key=lambda c: 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2])

    colors: Dict[str, List[int]] = {
        "transparent": [0, 0, 0, 0],
        "ink_dark": [20, 16, 34, 255],
        "ink_warm": [62, 30, 28, 255],
    }
    for idx, (r, g, b) in enumerate(deduped, start=1):
        colors[f"swatch_{idx:02d}"] = [r, g, b, 255]

    return {
        "name": palette_name,
        "source_concept": str(Path(image_path).name),
        "outline_token": "ink_dark",
        "colors": colors,
        "back_limb_remap": {},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract 16-bit palette JSON from a concept image.")
    parser.add_argument("image", help="Path to concept image (.png, .jpg, etc.)")
    parser.add_argument("--out", required=True, help="Output palette JSON path")
    parser.add_argument("--name", default="extracted_16bit", help="Palette identifier")
    parser.add_argument("--max-colors", type=int, default=22, help="Max quantized swatches (<=28)")
    parser.add_argument(
        "--bg",
        choices=["auto", "green", "magenta", "none"],
        default="auto",
        help="Background chroma filtering mode",
    )
    args = parser.parse_args()

    palette_dict = extract_16bit_palette(
        args.image,
        palette_name=args.name,
        max_colors=args.max_colors,
        bg_mode=args.bg,
    )
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(palette_dict, indent=2), encoding="utf-8")
    load_palette(out_path)  # Validate generated palette against studio cap
    print(f"Wrote {len(palette_dict['colors'])}-color 16-bit palette to {out_path}")


if __name__ == "__main__":
    main()
