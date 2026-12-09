"""Balatro-inspired chunky 9-slice UI frames, brand logo, and 16-bit café backdrops."""

from __future__ import annotations

from typing import Callable, Dict

from studio.pixel_primitives import (
    TokenCanvas,
    apply_outline,
    draw_line,
    fill_ellipse,
    fill_rect,
    fill_rounded_rect,
    make_canvas,
    put_px,
    shade_box_3tone,
)


def _build_balatro_nineslice(
    size: int,
    fill_tok: str,
    hi_tok: str,
    lip_tok: str,
    border_tok: str = "ink_dark",
    corner_cut: int = 2,
    border_w: int = 3,
    lip_h: int = 5,
    shadow_h: int = 3,
    serrated: bool = False,
) -> TokenCanvas:
    """Chunky arcade token / paper card 9-slice with top bevel, bottom lip & pixel drop shadow."""
    c = make_canvas(size, size)

    # 1. External bottom drop shadow (gives Balatro 2.5D tabletop lift)
    if shadow_h > 0:
        fill_rounded_rect(c, 1, shadow_h, size - 2, size - shadow_h, corner_cut + 1, border_tok)

    body_h = size - shadow_h
    # 2. Outer dark ink border
    fill_rounded_rect(c, 0, 0, size, body_h, corner_cut, border_tok)
    # 3. Inner fill
    fill_rounded_rect(
        c,
        border_w,
        border_w,
        size - border_w * 2,
        body_h - border_w * 2,
        max(1, corner_cut - 1),
        fill_tok,
    )
    # 4. Crisp top highlight bevel
    fill_rect(c, border_w + 1, border_w, size - (border_w + 1) * 2, 3, hi_tok)
    # 5. Deep 3D bottom extrusion lip
    if lip_h > 0:
        fill_rect(
            c,
            border_w,
            body_h - border_w - lip_h,
            size - border_w * 2,
            lip_h,
            lip_tok,
        )

    # Optional serrated thermal receipt edge
    if serrated:
        for x in range(6, size - 6, 6):
            for sy in range(2):
                for sx in range(3):
                    c[sy][x + sx] = None
            fill_rect(c, x, border_w, 3, 2, border_tok)
            fill_rect(c, x, body_h - border_w - 2, 3, 2, border_tok)

    return c


def build_ui_btn_primary() -> TokenCanvas:
    return _build_balatro_nineslice(48, "terra_base", "terra_hi", "terra_shd", lip_h=5, shadow_h=3)


def build_ui_btn_secondary() -> TokenCanvas:
    return _build_balatro_nineslice(48, "cream_base", "cream_hi", "cream_shd", lip_h=4, shadow_h=3)


def build_ui_btn_endturn() -> TokenCanvas:
    # Bright neutral cream-white fill so Phaser setTint() renders BOTH terracotta idle & emerald ready cleanly!
    return _build_balatro_nineslice(48, "cream_hi", "cream_hi", "cream_shd", lip_h=5, shadow_h=3)


def build_ui_btn_hud() -> TokenCanvas:
    return _build_balatro_nineslice(36, "cream_base", "cream_hi", "cream_shd", border_w=2, lip_h=3, shadow_h=2)


def build_ui_panel() -> TokenCanvas:
    c = _build_balatro_nineslice(56, "cream_base", "cream_hi", "cream_shd", border_w=3, lip_h=4, shadow_h=3)
    # Subtle brass corner rivets for RPG café signboard polish
    for rx, ry in ((7, 7), (47, 7), (7, 44), (47, 44)):
        fill_rect(c, rx, ry, 2, 2, "gold_shd")
        put_px(c, rx, ry, "gold_hi")
    return c


def build_ui_card_frame() -> TokenCanvas:
    c = _build_balatro_nineslice(48, "cream_base", "cream_hi", "cream_shd", border_w=3, lip_h=4, shadow_h=3)
    # Subtle inner border line for crisp playing-card feel
    fill_rect(c, 5, 5, 38, 1, "cream_shd")
    return c


def build_ui_receipt_paper() -> TokenCanvas:
    return _build_balatro_nineslice(52, "cream_hi", "cream_hi", "cream_shd", border_w=3, lip_h=3, shadow_h=2, serrated=True)


def build_brand_logo() -> TokenCanvas:
    """120x48 crisp pixel café portal badge emblem."""
    c = make_canvas(120, 48)
    fill_rounded_rect(c, 2, 2, 116, 44, 4, "ink_dark")
    fill_rounded_rect(c, 5, 5, 110, 38, 3, "terra_base")
    fill_rect(c, 7, 5, 106, 3, "terra_hi")
    fill_rect(c, 6, 38, 108, 4, "terra_shd")

    # Left glowing portal ring + coffee cup icon
    fill_ellipse(c, 26, 24, 14.0, 14.0, ("gold_hi", "gold_base", "gold_shd"))
    fill_ellipse(c, 26, 24, 9.0, 9.0, ("plum_base", "plum_dark", "ink_dark"))
    shade_box_3tone(c, 21, 21, 10, 9, ("cream_hi", "cream_base", "cream_shd"), radius=2)
    fill_rect(c, 23, 22, 6, 2, "coffee_base")

    # Right decorative pixel stars & coffee beans
    for bx in (52, 74, 96):
        fill_ellipse(c, bx, 24, 6.0, 4.0, ("cream_hi", "gold_hi", "gold_base"))
    return c


def build_bg_title() -> TokenCanvas:
    """180x320 cozy 16-bit café interior backdrop (scales cleanly 4x to 720x1280)."""
    w, h = 180, 320
    c = make_canvas(w, h)

    # Rich plum-espresso café wall gradient with subtle dither bands
    for y in range(h):
        band = y // 48
        if band < 2:
            tok = "plum_dark"
        elif band < 4:
            tok = "plum_base"
        else:
            tok = "coffee_shd"
        for x in range(w):
            if y % 48 == 47 and (x + y) % 2 == 0:
                put_px(c, x, y, "plum_dark")
            else:
                put_px(c, x, y, tok)

    # Wooden back shelves with jars & mugs (left & right framing the portal)
    for sy in (98, 140):
        fill_rect(c, 12, sy, 44, 4, "coffee_base")
        fill_rect(c, 12, sy + 4, 44, 2, "ink_dark")
        fill_rect(c, 124, sy, 44, 4, "coffee_base")
        fill_rect(c, 124, sy + 4, 44, 2, "ink_dark")
        # Jars & mugs on shelves
        for jx, col in ((18, "terra_base"), (32, "green_base"), (44, "cream_base")):
            shade_box_3tone(c, jx, sy - 10, 8, 10, ("cream_hi", col, "coffee_shd"), radius=1)
        for jx, col in ((130, "gold_base"), (144, "cream_base"), (156, "terra_hi")):
            shade_box_3tone(c, jx, sy - 10, 8, 10, ("cream_hi", col, "coffee_shd"), radius=1)

    # Warm hanging Edison lanterns left & right (metal cap cleanly above glowing bulb)
    for lx in (28, 152):
        draw_line(c, lx, 0, lx, 25, "ink_dark", 1)
        fill_ellipse(c, lx, 34, 8.5, 8.5, ("gold_hi", "gold_base", "terra_base"))
        fill_rect(c, lx - 3, 23, 6, 4, "coffee_shd")

    # Café wooden counter across lower-middle stage
    fill_rect(c, 0, 206, w, 12, "terra_base")
    fill_rect(c, 0, 206, w, 3, "terra_hi")
    fill_rect(c, 0, 218, w, 3, "ink_dark")
    fill_rect(c, 0, 221, w, 34, "coffee_base")

    # Warm wooden floor planks all the way down (NO ugly cream cutoff!)
    fill_rect(c, 0, 255, w, h - 255, "coffee_shd")
    fill_rect(c, 0, 255, w, 2, "ink_dark")
    for py in range(268, h, 14):
        fill_rect(c, 0, py, w, 1, "ink_dark")
        offset = (py // 14) % 2 * 24
        for px in range(offset, w, 48):
            fill_rect(c, px, py - 13, 1, 13, "ink_dark")

    return c


def build_bg_board() -> TokenCanvas:
    """180x320 warm espresso-wood order board backdrop."""
    w, h = 180, 320
    c = make_canvas(w, h)
    fill_rect(c, 0, 0, w, h, "coffee_shd")

    # Subtle vertical wood plank seams & warm subtle studs
    for x in range(0, w, 30):
        fill_rect(c, x, 0, 2, h, "ink_dark")
        fill_rect(c, x + 2, 0, 1, h, "coffee_base")
    for y in range(24, h, 64):
        for x in range(15, w, 30):
            if (x + y) % 60 == 9:
                put_px(c, x, y, "coffee_base")

    # Subtle dark vignette top & sides
    fill_rect(c, 0, 0, 4, h, "plum_dark")
    fill_rect(c, w - 4, 0, 4, h, "plum_dark")
    return c


def build_bg_battle() -> TokenCanvas:
    """360x275 atmospheric café-dungeon stage backdrop (2x scale -> 720x550)."""
    w, h = 360, 275
    c = make_canvas(w, h)

    # 1. Moody plum-roast evening wall with crisp horizontal dither step
    for y in range(200):
        if y < 70:
            tok = "plum_dark"
        elif y < 145:
            tok = "plum_base"
        else:
            tok = "coffee_shd"
        for x in range(w):
            if (y in (69, 144)) and (x + y) % 2 == 0:
                put_px(c, x, y, "plum_dark")
            else:
                put_px(c, x, y, tok)

    # 2. Arched café windows left & right with subtle warm moonlight pane
    for wx in (22, 258):
        fill_rounded_rect(c, wx, 28, 80, 112, 14, "ink_dark")
        fill_rounded_rect(c, wx + 4, 32, 72, 104, 12, "steel_shd")
        # Window mullions
        fill_rect(c, wx + 38, 32, 4, 104, "ink_dark")
        fill_rect(c, wx + 4, 79, 72, 4, "ink_dark")

    # 3. Midground espresso bar counter & shelves between windows
    fill_rect(c, 126, 72, 108, 6, "coffee_base")
    fill_rect(c, 126, 78, 108, 2, "ink_dark")
    for mx, col in ((138, "cream_base"), (156, "terra_base"), (174, "green_base"), (198, "gold_base")):
        shade_box_3tone(c, mx, 58, 12, 14, ("cream_hi", col, "coffee_shd"), radius=2)

    # 4. Warm glowing hanging lanterns flanking shelf (clear of windows)
    for lx in (118, 242):
        draw_line(c, lx, 0, lx, 19, "ink_dark", 2)
        fill_ellipse(c, lx, 28, 9.5, 9.0, ("gold_hi", "gold_base", "terra_base"))
        fill_rect(c, lx - 4, 17, 8, 4, "coffee_shd")

    # 5. Low wooden counter rail behind fighters
    fill_rect(c, 0, 152, w, 8, "terra_shd")
    fill_rect(c, 0, 152, w, 2, "terra_base")
    fill_rect(c, 0, 160, w, 40, "coffee_shd")

    # 6. Crisp checkered pixel café floor (y=200..275)
    floor_y = 200
    fill_rect(c, 0, floor_y - 3, w, 3, "ink_dark")
    tile_w, tile_h = 24, 16
    for y in range(floor_y, h):
        ty = (y - floor_y) // tile_h
        for x in range(w):
            tx = x // tile_w
            tok = "coffee_base" if (tx + ty) % 2 == 0 else "coffee_shd"
            put_px(c, x, y, tok)

    return c


UI_BUILDERS: Dict[str, Callable[[], TokenCanvas]] = {
    "ui_btn_primary": build_ui_btn_primary,
    "ui_btn_secondary": build_ui_btn_secondary,
    "ui_btn_endturn": build_ui_btn_endturn,
    "ui_btn_hud": build_ui_btn_hud,
    "ui_panel": build_ui_panel,
    "ui_card_frame": build_ui_card_frame,
    "ui_receipt_paper": build_ui_receipt_paper,
    "brand_logo": build_brand_logo,
    "bg_title": build_bg_title,
    "bg_board": build_bg_board,
    "bg_battle": build_bg_battle,
}
