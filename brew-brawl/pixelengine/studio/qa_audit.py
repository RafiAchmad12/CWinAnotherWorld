"""Automated 16-bit Pixel Asset QA Auditor for Brew Brawl."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Dict, List

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from studio.image_io import decode_rgba_png


EXPECTED_MIN_DIMENSIONS: Dict[str, tuple[int, int]] = {
    "hero_barista": (64, 64),
    "enemy_bean_grizzly": (64, 64),
    "enemy_leaf_slime": (64, 64),
    "enemy_butter_golem": (64, 64),
    "enemy_chashu_boar": (64, 64),
    "enemy_nori_kraken": (64, 64),
    "menu_americano": (32, 32),
    "menu_matcha": (32, 32),
    "menu_croissant": (32, 32),
    "menu_tonkotsu": (32, 32),
    "menu_shoyu": (32, 32),
    "icon_portafilter": (32, 32),
    "icon_steam": (32, 32),
    "icon_tray": (32, 32),
    "icon_apron": (32, 32),
    "icon_doubleshot": (32, 32),
    "icon_quicksip": (32, 32),
    "bg_title": (180, 320),
    "bg_board": (180, 320),
    "bg_battle": (360, 275),
}


def audit_brew_brawl_assets(root: Path = ROOT) -> Dict:
    """Validate every image asset referenced in gameconfig/masterconfig.json."""
    cfg = json.loads((root / "studio.config.json").read_text(encoding="utf-8"))
    master_path = (root / cfg["master_config_path"]).resolve()
    public_dir = (root / cfg["output_public_dir"]).resolve()
    master = json.loads(master_path.read_text(encoding="utf-8"))
    images_map: Dict[str, str] = master.get("assets", {}).get("images", {})

    failures: List[str] = []
    checked: List[Dict] = []

    for key, rel_url in sorted(images_map.items()):
        rel_clean = rel_url.lstrip("./").replace("/", "\\")
        png_path = (public_dir / rel_clean).resolve()
        if not png_path.exists():
            failures.append(f"Missing PNG for '{key}': {png_path}")
            continue

        w, h, pixels = decode_rgba_png(png_path)
        semi_alpha = 0
        opaque_count = 0
        for row in pixels:
            for _, _, _, a in row:
                if 0 < a < 255:
                    semi_alpha += 1
                elif a == 255:
                    opaque_count += 1

        if semi_alpha > 0:
            failures.append(f"{key}: found {semi_alpha} semi-transparent anti-aliased pixels")
        if opaque_count == 0:
            failures.append(f"{key}: image is completely transparent")

        expected = EXPECTED_MIN_DIMENSIONS.get(key)
        if expected and (w, h) != expected:
            failures.append(f"{key}: expected {expected[0]}x{expected[1]}, got {w}x{h}")

        checked.append({"key": key, "width": w, "height": h, "opaque_pixels": opaque_count})

    return {
        "status": "PASS" if not failures else "FAIL",
        "total_images": len(images_map),
        "checked_count": len(checked),
        "failures": failures,
        "checked": checked,
    }


def main() -> int:
    report = audit_brew_brawl_assets()
    print(json.dumps({"status": report["status"], "total_images": report["total_images"], "failures": report["failures"]}, indent=2))
    return 0 if report["status"] == "PASS" else 1


if __name__ == "__main__":
    raise SystemExit(main())
