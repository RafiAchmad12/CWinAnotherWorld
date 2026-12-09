"""Data-driven 16-bit integer-grid pixel rasterizer for articulated skeletal rigs."""

from __future__ import annotations

import math
from typing import Dict, List, Optional, Tuple

from studio.character import CharacterPack, StampDef, load_character
from studio.palette import RGBA
from studio.rig_engine import RigFrame, Vec2

TokenCanvas = List[List[Optional[str]]]


def _new_canvas(w: int, h: int) -> TokenCanvas:
    return [[None for _ in range(w)] for _ in range(h)]


def _set_px(canvas: TokenCanvas, x: int, y: int, token: str) -> None:
    if 0 <= y < len(canvas) and 0 <= x < len(canvas[0]) and token != "transparent":
        canvas[y][x] = token


def _stamp_part(
    canvas: TokenCanvas,
    stamp_def: StampDef,
    char_to_token: Dict[str, str],
    world_anchor: Vec2,
    remap: Optional[Dict[str, str]] = None,
) -> None:
    (ax, ay), rows = stamp_def
    base_x = int(round(world_anchor[0])) - ax
    base_y = int(round(world_anchor[1])) - ay
    for sy, row in enumerate(rows):
        for sx, ch in enumerate(row):
            tok = char_to_token.get(ch, "transparent")
            if tok == "transparent":
                continue
            if remap and tok in remap:
                tok = remap[tok]
            _set_px(canvas, base_x + sx, base_y + sy, tok)


def _dist_to_segment(px: float, py: float, a: Vec2, b: Vec2) -> Tuple[float, float, float, float]:
    """Return (distance, t_along_segment, normal_x, normal_y)."""
    ax, ay = a
    bx, by = b
    vx, vy = bx - ax, by - ay
    seg_len2 = vx * vx + vy * vy
    if seg_len2 < 1e-6:
        dx, dy = px - ax, py - ay
        d = math.hypot(dx, dy)
        return d, 0.0, (dx / d if d > 1e-5 else 0.0), (dy / d if d > 1e-5 else -1.0)
    t = max(0.0, min(1.0, ((px - ax) * vx + (py - ay) * vy) / seg_len2))
    cx, cy = ax + t * vx, ay + t * vy
    dx, dy = px - cx, py - cy
    d = math.hypot(dx, dy)
    if d > 1e-5:
        return d, t, dx / d, dy / d
    inv = 1.0 / math.sqrt(seg_len2)
    return 0.0, t, -vy * inv, vx * inv


def _draw_capsule(
    canvas: TokenCanvas,
    a: Vec2,
    b: Vec2,
    r_start: float,
    r_end: float,
    ramp: Tuple[str, str, str],
) -> None:
    """Rasterize a crisp 3-tone directional-shaded pixel capsule without anti-aliasing."""
    hi_tok, base_tok, shd_tok = ramp
    pad = int(math.ceil(max(r_start, r_end) + 2))
    min_x = max(0, int(math.floor(min(a[0], b[0]))) - pad)
    max_x = min(len(canvas[0]) - 1, int(math.ceil(max(a[0], b[0]))) + pad)
    min_y = max(0, int(math.floor(min(a[1], b[1]))) - pad)
    max_y = min(len(canvas) - 1, int(math.ceil(max(a[1], b[1]))) + pad)

    for py in range(min_y, max_y + 1):
        for px in range(min_x, max_x + 1):
            d, t, nx, ny = _dist_to_segment(float(px), float(py), a, b)
            radius = r_start + (r_end - r_start) * t
            if d <= radius:
                light = nx * -0.707 + ny * -0.707
                if light > 0.28 and hi_tok != base_tok:
                    _set_px(canvas, px, py, hi_tok)
                elif light < -0.25:
                    _set_px(canvas, px, py, shd_tok)
                else:
                    _set_px(canvas, px, py, base_tok)


def _draw_accessory_chain(
    canvas: TokenCanvas,
    chain: List[Vec2],
    radii: List[float],
    ramp: Tuple[str, str, str],
) -> None:
    """Rasterize dynamic trailing cloth/scarf segments tapering toward tail tip."""
    for i in range(len(chain) - 1):
        _draw_capsule(canvas, chain[i], chain[i + 1], radii[i], radii[i + 1], ramp)


def _apply_outline_pass(canvas: TokenCanvas, outline_token: str) -> TokenCanvas:
    """Apply clean 1-pixel 4-connected exterior outline around character silhouette."""
    h = len(canvas)
    w = len(canvas[0])
    out = [row[:] for row in canvas]
    for y in range(h):
        for x in range(w):
            if canvas[y][x] is not None:
                continue
            has_opaque_neighbor = (
                (x > 0 and canvas[y][x - 1] is not None)
                or (x + 1 < w and canvas[y][x + 1] is not None)
                or (y > 0 and canvas[y - 1][x] is not None)
                or (y + 1 < h and canvas[y + 1][x] is not None)
            )
            if has_opaque_neighbor:
                out[y][x] = outline_token
    return out


def render_rig_frame(
    rig: RigFrame,
    character: CharacterPack,
    width: Optional[int] = None,
    height: Optional[int] = None,
) -> List[List[RGBA]]:
    """Render one RigFrame onto a crisp integer 16-bit RGBA pixel grid for any CharacterPack."""
    pack = character
    w = width if width is not None else pack.cell_size[0]
    h = height if height is not None else pack.cell_size[1]
    c = _new_canvas(w, h)
    j = rig.joints
    ls = pack.limb_styles
    cmap = pack.stamps.char_to_token
    remap = pack.palette.back_limb_remap

    def limb(name: str, a_key: str, b_key: str) -> None:
        st = ls[name]
        _draw_capsule(c, j[a_key], j[b_key], st.r_start, st.r_end, st.ramp)

    # 1. Far arm (L) behind body, depth-darkened
    limb("upper_arm_l", "shoulder_l", "elbow_l")
    limb("forearm_l", "elbow_l", "wrist_l")
    _stamp_part(c, pack.stamps.fists["back"], cmap, j["wrist_l"], remap=remap)

    # 2. Trailing secondary cloth/scarf behind near shoulder & torso
    if pack.accessory_chain and pack.accessory_chain.enabled and rig.scarf_chain:
        _draw_accessory_chain(c, rig.scarf_chain, pack.accessory_chain.radii, pack.accessory_chain.ramp)

    # 3. Far leg (L) behind pelvis, depth-darkened
    limb("thigh_l", "hip_l", "knee_l")
    limb("shin_l", "knee_l", "ankle_l")
    _stamp_part(c, pack.stamps.boots[rig.boot_pose_l], cmap, j["ankle_l"], remap=remap)

    # 4. Near leg (R) in front with crisp highlights
    limb("thigh_r", "hip_r", "knee_r")
    limb("shin_r", "knee_r", "ankle_r")
    _stamp_part(c, pack.stamps.boots[rig.boot_pose_r], cmap, j["ankle_r"])

    # 5. Torso & 6. Head
    _stamp_part(c, pack.stamps.torsos[rig.torso_pose], cmap, j["pelvis"])
    _stamp_part(c, pack.stamps.heads[rig.head_pose], cmap, j["neck"])

    # 7. Near arm (R) in foreground
    limb("upper_arm_r", "shoulder_r", "elbow_r")
    limb("forearm_r", "elbow_r", "wrist_r")
    _stamp_part(c, pack.stamps.fists["front"], cmap, j["wrist_r"])

    # 8. Clean 1-pixel exterior silhouette outline
    outlined = _apply_outline_pass(c, pack.palette.outline_token)

    colors = pack.palette.colors
    transparent = colors["transparent"]
    return [[colors[tok] if tok is not None else transparent for tok in row] for row in outlined]
