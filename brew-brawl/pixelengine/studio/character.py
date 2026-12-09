"""Data-driven 16-bit Character Pack loader and validator."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from studio.palette import PaletteSpec, load_palette

ROOT = Path(__file__).resolve().parent.parent

StampDef = Tuple[Tuple[int, int], List[str]]


@dataclass(frozen=True)
class LimbStyle:
    r_start: float
    r_end: float
    ramp: Tuple[str, str, str]


@dataclass(frozen=True)
class AccessoryChainSpec:
    enabled: bool
    kind: str
    anchor_offset: Tuple[float, float]
    radii: List[float]
    ramp: Tuple[str, str, str]
    base_drape_deg: float
    min_walk_angle_deg: float


@dataclass(frozen=True)
class StampSet:
    char_to_token: Dict[str, str]
    heads: Dict[str, StampDef]
    torsos: Dict[str, StampDef]
    boots: Dict[str, StampDef]
    fists: Dict[str, StampDef]


@dataclass(frozen=True)
class CharacterPack:
    id: str
    display_name: str
    style: str
    cell_size: Tuple[int, int]
    pivot_px: Tuple[int, int]
    palette: PaletteSpec
    stamps: StampSet
    proportions: Dict[str, object]
    limb_styles: Dict[str, LimbStyle]
    accessory_chain: Optional[AccessoryChainSpec]


def _parse_stamp_group(
    raw_group: Dict[str, Dict],
    char_to_token: Dict[str, str],
    palette_colors: Dict[str, Tuple[int, int, int, int]],
    group_name: str,
) -> Dict[str, StampDef]:
    parsed: Dict[str, StampDef] = {}
    for name, entry in raw_group.items():
        anchor = (int(entry["anchor"][0]), int(entry["anchor"][1]))
        grid = [str(row) for row in entry["grid"]]
        for r_idx, row in enumerate(grid):
            for c_idx, ch in enumerate(row):
                tok = char_to_token.get(ch)
                if tok is None or tok not in palette_colors:
                    raise ValueError(
                        f"Stamp '{group_name}.{name}' row {r_idx} col {c_idx}: unknown char '{ch}' -> '{tok}'"
                    )
        parsed[name] = (anchor, grid)
    return parsed


def list_characters(root: Path = ROOT) -> List[str]:
    """Return sorted character IDs available under characters/."""
    chars_dir = root / "characters"
    if not chars_dir.exists():
        return []
    return sorted(p.name for p in chars_dir.iterdir() if p.is_dir() and (p / "character.json").exists())


def load_character(character_id: str, root: Path = ROOT) -> CharacterPack:
    """Load and validate a character pack from characters/<character_id>/."""
    char_dir = root / "characters" / character_id
    char_path = char_dir / "character.json"
    if not char_path.exists():
        raise FileNotFoundError(f"Character definition not found: {char_path}")

    meta = json.loads(char_path.read_text(encoding="utf-8"))
    palette_path = char_dir / meta.get("palette_file", "palette.json")
    stamps_path = char_dir / meta.get("stamps_file", "stamps.json")

    palette = load_palette(palette_path)
    stamps_raw = json.loads(stamps_path.read_text(encoding="utf-8"))
    char_to_token = dict(stamps_raw["char_to_token"])

    stamps = StampSet(
        char_to_token=char_to_token,
        heads=_parse_stamp_group(stamps_raw["heads"], char_to_token, palette.colors, "heads"),
        torsos=_parse_stamp_group(stamps_raw["torsos"], char_to_token, palette.colors, "torsos"),
        boots=_parse_stamp_group(stamps_raw["boots"], char_to_token, palette.colors, "boots"),
        fists=_parse_stamp_group(stamps_raw["fists"], char_to_token, palette.colors, "fists"),
    )

    limb_styles: Dict[str, LimbStyle] = {}
    for limb_name, cfg in meta["limb_styles"].items():
        ramp = (str(cfg["ramp"][0]), str(cfg["ramp"][1]), str(cfg["ramp"][2]))
        for tok in ramp:
            if tok not in palette.colors:
                raise ValueError(f"Limb style '{limb_name}' references unknown token '{tok}'")
        limb_styles[limb_name] = LimbStyle(
            r_start=float(cfg["r_start"]),
            r_end=float(cfg["r_end"]),
            ramp=ramp,
        )

    acc_cfg = meta.get("accessory_chain")
    accessory: Optional[AccessoryChainSpec] = None
    if acc_cfg and acc_cfg.get("enabled", False):
        ramp = (str(acc_cfg["ramp"][0]), str(acc_cfg["ramp"][1]), str(acc_cfg["ramp"][2]))
        for tok in ramp:
            if tok not in palette.colors:
                raise ValueError(f"Accessory ramp references unknown token '{tok}'")
        accessory = AccessoryChainSpec(
            enabled=True,
            kind=str(acc_cfg.get("kind", "scarf")),
            anchor_offset=(float(acc_cfg["anchor_offset"][0]), float(acc_cfg["anchor_offset"][1])),
            radii=[float(r) for r in acc_cfg["radii"]],
            ramp=ramp,
            base_drape_deg=float(acc_cfg.get("base_drape_deg", 54.0)),
            min_walk_angle_deg=float(acc_cfg.get("min_walk_angle_deg", 8.0)),
        )

    return CharacterPack(
        id=str(meta.get("id", character_id)),
        display_name=str(meta.get("display_name", character_id)),
        style=str(meta.get("style", "16-bit SNES/GBA")),
        cell_size=(int(meta["cell_size"][0]), int(meta["cell_size"][1])),
        pivot_px=(int(meta["pivot_px"][0]), int(meta["pivot_px"][1])),
        palette=palette,
        stamps=stamps,
        proportions=dict(meta["proportions"]),
        limb_styles=limb_styles,
        accessory_chain=accessory,
    )
