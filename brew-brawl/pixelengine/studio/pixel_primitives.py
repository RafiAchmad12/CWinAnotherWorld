"""Reusable 16-bit integer-grid drawing primitives built atop pixel_raster."""

from __future__ import annotations

import math
from typing import Dict, List, Optional, Tuple

from studio.image_io import RGBA
from studio.palette import PaletteSpec
from studio.pixel_raster import (
    TokenCanvas,
    _apply_outline_pass,
    _draw_capsule,
    _new_canvas,
    _set_px,
)

Vec2 = Tuple[float, float]


def make_canvas(w: int, h: int) -> TokenCanvas:
    """Create a blank TokenCanvas of size w x h."""
    return _new_canvas(w, h)


def put_px(c: TokenCanvas, x: int, y: int, tok: Optional[str]) -> None:
    """Safely set a single pixel token if inside bounds."""
    if tok is not None:
        _set_px(c, x, y, tok)


def fill_rect(c: TokenCanvas, x: int, y: int, w: int, h: int, tok: str) -> None:
    """Fill an axis-aligned rectangle on the integer pixel grid."""
    for py in range(y, y + h):
        for px in range(x, x + w):
            _set_px(c, px, py, tok)


def fill_rounded_rect(
    c: TokenCanvas,
    x: int,
    y: int,
    w: int,
    h: int,
    radius: int,
    tok: str,
) -> None:
    """Fill a rectangle with crisp pixel-rounded corners."""
    for py in range(y, y + h):
        for px in range(x, x + w):
            lx = px - x
            ly = py - y
            skip = False
            if lx < radius and ly < radius:
                if (radius - 0.5 - lx) ** 2 + (radius - 0.5 - ly) ** 2 > radius ** 2:
                    skip = True
            elif lx >= w - radius and ly < radius:
                if (lx - (w - radius - 0.5)) ** 2 + (radius - 0.5 - ly) ** 2 > radius ** 2:
                    skip = True
            elif lx < radius and ly >= h - radius:
                if (radius - 0.5 - lx) ** 2 + (ly - (h - radius - 0.5)) ** 2 > radius ** 2:
                    skip = True
            elif lx >= w - radius and ly >= h - radius:
                if (lx - (w - radius - 0.5)) ** 2 + (ly - (h - radius - 0.5)) ** 2 > radius ** 2:
                    skip = True
            if not skip:
                _set_px(c, px, py, tok)


def fill_ellipse(
    c: TokenCanvas,
    cx: float,
    cy: float,
    rx: float,
    ry: float,
    ramp: Tuple[str, str, str],
) -> None:
    """Fill a 3-tone directional-shaded ellipse (top-left 45deg key light)."""
    hi_tok, base_tok, shd_tok = ramp
    x0 = max(0, int(math.floor(cx - rx - 1)))
    x1 = min(len(c[0]) - 1, int(math.ceil(cx + rx + 1)))
    y0 = max(0, int(math.floor(cy - ry - 1)))
    y1 = min(len(c) - 1, int(math.ceil(cy + ry + 1)))

    for py in range(y0, y1 + 1):
        for px in range(x0, x1 + 1):
            nx = (px - cx) / max(0.5, rx)
            ny = (py - cy) / max(0.5, ry)
            dist = nx * nx + ny * ny
            if dist <= 1.0:
                light = -nx * 0.707 - ny * 0.707
                if light > 0.30 and dist > 0.25:
                    _set_px(c, px, py, hi_tok)
                elif light < -0.28:
                    _set_px(c, px, py, shd_tok)
                else:
                    _set_px(c, px, py, base_tok)


def fill_capsule(
    c: TokenCanvas,
    a: Vec2,
    b: Vec2,
    r_start: float,
    r_end: float,
    ramp: Tuple[str, str, str],
) -> None:
    """Fill a 3-tone directional-shaded capsule segment."""
    _draw_capsule(c, a, b, r_start, r_end, ramp)


def fill_polygon(c: TokenCanvas, pts: List[Vec2], tok: str) -> None:
    """Scanline-fill an integer polygon."""
    if len(pts) < 3:
        return
    min_y = max(0, int(math.floor(min(p[1] for p in pts))))
    max_y = min(len(c) - 1, int(math.ceil(max(p[1] for p in pts))))
    n = len(pts)
    for y in range(min_y, max_y + 1):
        xs: List[float] = []
        yf = y + 0.5
        for i in range(n):
            x1, y1 = pts[i]
            x2, y2 = pts[(i + 1) % n]
            if (y1 <= yf < y2) or (y2 <= yf < y1):
                xs.append(x1 + (yf - y1) * (x2 - x1) / (y2 - y1))
        xs.sort()
        for i in range(0, len(xs) - 1, 2):
            sx = max(0, int(math.floor(xs[i])))
            ex = min(len(c[0]) - 1, int(math.ceil(xs[i + 1])))
            for x in range(sx, ex + 1):
                _set_px(c, x, y, tok)


def draw_line(c: TokenCanvas, x0: int, y0: int, x1: int, y1: int, tok: str, thickness: int = 1) -> None:
    """Bresenham integer pixel line with optional square brush thickness."""
    dx = abs(x1 - x0)
    dy = abs(y1 - y0)
    sx = 1 if x0 < x1 else -1
    sy = 1 if y0 < y1 else -1
    err = dx - dy
    half = thickness // 2
    while True:
        for oy in range(-half, thickness - half):
            for ox in range(-half, thickness - half):
                _set_px(c, x0 + ox, y0 + oy, tok)
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 > -dy:
            err -= dy
            x0 += sx
        if e2 < dx:
            err += dx
            y0 += sy


def stamp_ascii(
    c: TokenCanvas,
    ox: int,
    oy: int,
    rows: List[str],
    char_map: Dict[str, Optional[str]],
) -> None:
    """Stamp an ASCII pixel art grid onto canvas at (ox, oy)."""
    for ry, row in enumerate(rows):
        for rx, ch in enumerate(row):
            tok = char_map.get(ch)
            if tok:
                _set_px(c, ox + rx, oy + ry, tok)


def apply_outline(c: TokenCanvas, outline_token: str = "ink_dark") -> TokenCanvas:
    """Apply clean 1px 4-connected exterior outline pass."""
    return _apply_outline_pass(c, outline_token)


def shade_box_3tone(
    c: TokenCanvas,
    x: int,
    y: int,
    w: int,
    h: int,
    ramp: Tuple[str, str, str],
    radius: int = 2,
) -> None:
    """Fill a rounded rectangular block with crisp top-left highlight & bottom-right shadow."""
    hi_tok, base_tok, shd_tok = ramp
    fill_rounded_rect(c, x, y, w, h, radius, base_tok)
    for px in range(x + radius, x + w - radius):
        _set_px(c, px, y, hi_tok)
        _set_px(c, px, y + h - 1, shd_tok)
    for py in range(y + radius, y + h - radius):
        _set_px(c, x, py, hi_tok)
        _set_px(c, x + w - 1, py, shd_tok)


def to_rgba_grid(c: TokenCanvas, palette: PaletteSpec) -> List[List[RGBA]]:
    """Convert TokenCanvas to strict RGBA pixel matrix validated against PaletteSpec."""
    colors = palette.colors
    out: List[List[RGBA]] = []
    for row in c:
        rgba_row: List[RGBA] = []
        for tok in row:
            if tok is None:
                rgba_row.append((0, 0, 0, 0))
            else:
                if tok not in colors:
                    raise KeyError(f"Unknown palette token '{tok}' in '{palette.name}'")
                rgba_row.append(colors[tok])
        out.append(rgba_row)
    return out


def scale_rgba_nearest(pixels: List[List[RGBA]], scale: int) -> List[List[RGBA]]:
    """Integer nearest-neighbor upscale helper for 4x QA sheets."""
    if scale <= 1:
        return pixels
    h = len(pixels)
    w = len(pixels[0]) if h else 0
    out: List[List[RGBA]] = [[(0, 0, 0, 0) for _ in range(w * scale)] for _ in range(h * scale)]
    for y in range(h):
        for x in range(w):
            px = pixels[y][x]
            if px[3] == 0:
                continue
            for sy in range(scale):
                for sx in range(scale):
                    out[y * scale + sy][x * scale + sx] = px
    return out
