"""Brew Brawl 16-Bit Pixel Asset Compiler: builds all PNG assets directly into public/assets/."""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Dict, List, Tuple

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from studio.builders_icons import ITEM_ICON_BUILDERS, MICRO_ICON_BUILDERS
from studio.builders_sprites import CHARACTER_BUILDERS
from studio.builders_ui import UI_BUILDERS
from studio.image_io import RGBA, write_rgba_png
from studio.palette import PaletteSpec, load_palette
from studio.pixel_primitives import TokenCanvas, scale_rgba_nearest, to_rgba_grid


def _load_studio_paths(root: Path = ROOT) -> Tuple[Path, Path, PaletteSpec]:
    cfg = json.loads((root / "studio.config.json").read_text(encoding="utf-8"))
    master_path = (root / cfg["master_config_path"]).resolve()
    public_dir = (root / cfg["output_public_dir"]).resolve()
    palette = load_palette((root / cfg["palette_path"]).resolve(), max_colors=32)
    return master_path, public_dir, palette


def _assemble_contact_sheet(
    items: List[Tuple[str, List[List[RGBA]]]],
    cols: int,
    cell_w: int,
    cell_h: int,
    scale: int,
    bg_rgba: RGBA = (28, 22, 20, 255),
) -> Tuple[int, int, List[List[RGBA]]]:
    rows = max(1, math.ceil(len(items) / cols))
    pad = 4
    step_w = cell_w + pad * 2
    step_h = cell_h + pad * 2
    sheet_1x: List[List[RGBA]] = [
        [bg_rgba for _ in range(cols * step_w)] for _ in range(rows * step_h)
    ]

    for idx, (_key, px) in enumerate(items):
        col = idx % cols
        row = idx // cols
        ox = col * step_w + pad
        oy = row * step_h + pad
        h = len(px)
        w = len(px[0]) if h else 0
        dx = ox + max(0, (cell_w - w) // 2)
        dy = oy + max(0, (cell_h - h) // 2)
        for y in range(h):
            for x in range(w):
                rgba = px[y][x]
                if rgba[3] > 0:
                    sheet_1x[dy + y][dx + x] = rgba

    scaled = scale_rgba_nearest(sheet_1x, scale)
    return len(scaled[0]), len(scaled), scaled


def build_all_assets(root: Path = ROOT, write_previews: bool = True) -> Dict[str, str]:
    """Compile every asset key declared in gameconfig/masterconfig.json into public/assets/."""
    master_path, public_dir, palette = _load_studio_paths(root)
    master = json.loads(master_path.read_text(encoding="utf-8"))
    images_map: Dict[str, str] = master.get("assets", {}).get("images", {})

    all_builders: Dict[str, callable] = {
        **CHARACTER_BUILDERS,
        **ITEM_ICON_BUILDERS,
        **MICRO_ICON_BUILDERS,
        **UI_BUILDERS,
    }

    written: Dict[str, str] = {}
    char_items: List[Tuple[str, List[List[RGBA]]]] = []
    icon_items: List[Tuple[str, List[List[RGBA]]]] = []
    ui_items: List[Tuple[str, List[List[RGBA]]]] = []

    for key, rel_url in images_map.items():
        builder = all_builders.get(key)
        if builder is None:
            raise KeyError(f"No 16-bit builder registered for masterconfig image key '{key}'")

        canvas: TokenCanvas = builder()
        rgba = to_rgba_grid(canvas, palette)
        h = len(rgba)
        w = len(rgba[0]) if h else 0

        rel_clean = rel_url.lstrip("./").replace("/", "\\")
        out_path = (public_dir / rel_clean).resolve()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        write_rgba_png(out_path, w, h, rgba)
        written[key] = str(out_path)

        if key in CHARACTER_BUILDERS:
            char_items.append((key, rgba))
        elif key in ITEM_ICON_BUILDERS or key in MICRO_ICON_BUILDERS:
            icon_items.append((key, rgba))
        elif key.startswith("ui_") or key == "brand_logo":
            ui_items.append((key, rgba))

    if write_previews:
        prev_dir = root / "previews"
        prev_dir.mkdir(parents=True, exist_ok=True)

        cw, ch, cpx = _assemble_contact_sheet(char_items, cols=3, cell_w=64, cell_h=64, scale=4)
        write_rgba_png(prev_dir / "characters_4x.png", cw, ch, cpx)

        iw, ih, ipx = _assemble_contact_sheet(icon_items, cols=6, cell_w=32, cell_h=32, scale=4)
        write_rgba_png(prev_dir / "icons_4x.png", iw, ih, ipx)

        uw, uh, upx = _assemble_contact_sheet(ui_items, cols=4, cell_w=120, cell_h=56, scale=3)
        write_rgba_png(prev_dir / "ui_frames_3x.png", uw, uh, upx)

        # Also compile a 2x battle background inspection preview
        bg_rgba = to_rgba_grid(UI_BUILDERS["bg_battle"](), palette)
        bg_2x = scale_rgba_nearest(bg_rgba, 2)
        write_rgba_png(prev_dir / "bg_battle_2x.png", len(bg_2x[0]), len(bg_2x), bg_2x)

        bgt_rgba = to_rgba_grid(UI_BUILDERS["bg_title"](), palette)
        bgt_2x = scale_rgba_nearest(bgt_rgba, 2)
        write_rgba_png(prev_dir / "bg_title_2x.png", len(bgt_2x[0]), len(bgt_2x), bgt_2x)

    return written


def main() -> int:
    parser = argparse.ArgumentParser(description="Compile Brew Brawl 16-bit pixel assets")
    parser.add_argument("--no-previews", action="store_true", help="Skip 4x QA contact sheets")
    args = parser.parse_args()

    written = build_all_assets(write_previews=not args.no_previews)
    print(f"Compiled {len(written)} Brew Brawl 16-bit PNG assets into public/assets/.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
