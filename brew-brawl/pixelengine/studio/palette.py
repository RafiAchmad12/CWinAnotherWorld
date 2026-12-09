"""16-bit indexed palette loader, validation, and shared image export aliases."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Tuple

from studio.image_io import RGBA, write_animated_gif, write_rgba_png

ROOT = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class PaletteSpec:
    """Validated 16-bit studio palette and back-limb depth remap."""

    name: str
    outline_token: str
    colors: Dict[str, RGBA]
    back_limb_remap: Dict[str, str]
    order: List[str]


def validate_palette(spec: PaletteSpec, max_colors: int = 32) -> None:
    """Verify 16-bit indexed budget, transparent key 0, and valid remap tokens."""
    if len(spec.colors) > max_colors:
        raise ValueError(
            f"Palette '{spec.name}' has {len(spec.colors)} entries (exceeds 16-bit cap {max_colors})"
        )
    if spec.colors.get("transparent") != (0, 0, 0, 0):
        raise ValueError(f"Palette '{spec.name}' must define 'transparent': [0, 0, 0, 0]")
    if spec.outline_token not in spec.colors:
        raise ValueError(f"Outline token '{spec.outline_token}' missing from palette '{spec.name}'")
    for src, dst in spec.back_limb_remap.items():
        if src not in spec.colors or dst not in spec.colors:
            raise ValueError(f"Invalid back_limb_remap '{src}' -> '{dst}' in '{spec.name}'")


def load_palette(path: str | Path, max_colors: int = 32) -> PaletteSpec:
    """Load and validate a palette JSON file."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    colors: Dict[str, RGBA] = {}
    for tok, vals in data["colors"].items():
        if len(vals) != 4:
            raise ValueError(f"Palette color '{tok}' must be [r, g, b, a]")
        colors[tok] = (int(vals[0]), int(vals[1]), int(vals[2]), int(vals[3]))

    spec = PaletteSpec(
        name=data.get("name", Path(path).stem),
        outline_token=data.get("outline_token", "ink_dark"),
        colors=colors,
        back_limb_remap=dict(data.get("back_limb_remap", {})),
        order=list(colors.keys()),
    )
    validate_palette(spec, max_colors=max_colors)
    return spec


# Default studio palette loaded from canonical Brew Brawl 16-bit palette
_DEFAULT_PALETTE_PATH = ROOT / "palettes" / "brew_brawl_16bit.json"
DEFAULT_PALETTE_SPEC = load_palette(_DEFAULT_PALETTE_PATH)
PALETTE: Dict[str, RGBA] = DEFAULT_PALETTE_SPEC.colors
PALETTE_ORDER: List[str] = DEFAULT_PALETTE_SPEC.order
COLOR_TO_INDEX: Dict[RGBA, int] = {rgba: idx for idx, rgba in enumerate(PALETTE.values())}

__all__ = [
    "RGBA",
    "PaletteSpec",
    "load_palette",
    "validate_palette",
    "DEFAULT_PALETTE_SPEC",
    "PALETTE",
    "PALETTE_ORDER",
    "COLOR_TO_INDEX",
    "write_rgba_png",
    "write_animated_gif",
]
