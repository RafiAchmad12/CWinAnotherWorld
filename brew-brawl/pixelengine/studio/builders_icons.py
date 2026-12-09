"""16-bit 32x32 menu/card icons and 24x24 intent/UI micro icons for Brew Brawl."""

from __future__ import annotations

from typing import Callable, Dict

from studio.pixel_primitives import (
    TokenCanvas,
    apply_outline,
    draw_line,
    fill_capsule,
    fill_ellipse,
    fill_polygon,
    fill_rect,
    fill_rounded_rect,
    make_canvas,
    put_px,
    shade_box_3tone,
)


def build_menu_americano() -> TokenCanvas:
    """32x32 tall iced americano cup with straw and ice cubes."""
    c = make_canvas(32, 32)
    # Green straw
    draw_line(c, 18, 3, 16, 9, "green_base", 2)
    # Tapered clear cup body
    fill_polygon(c, [(9, 10), (23, 10), (21, 28), (11, 28)], "coffee_base")
    fill_polygon(c, [(10, 10), (15, 10), (14, 27), (11, 27)], "coffee_hi")
    # Cream swirl top + ice cubes
    fill_rect(c, 10, 10, 12, 4, "cream_base")
    shade_box_3tone(c, 12, 14, 4, 4, ("cream_hi", "steel_hi", "steel_base"), radius=1)
    shade_box_3tone(c, 17, 16, 4, 4, ("cream_hi", "steel_hi", "steel_base"), radius=1)
    # Dome lid
    fill_ellipse(c, 16, 9, 8.0, 2.5, ("cream_hi", "cream_base", "cream_shd"))
    return apply_outline(c, "ink_dark")


def build_menu_matcha() -> TokenCanvas:
    """32x32 warm ceramic matcha latte mug with heart foam."""
    c = make_canvas(32, 32)
    # Steam wisps
    draw_line(c, 12, 4, 13, 7, "cream_base", 1)
    draw_line(c, 19, 3, 18, 7, "cream_hi", 1)
    # Mug handle with clean inner hole cutout
    fill_rounded_rect(c, 21, 14, 6, 8, 2, "cream_base")
    for hy in range(16, 20):
        for hx in range(23, 25):
            c[hy][hx] = None
    # Mug body
    shade_box_3tone(c, 7, 11, 16, 16, ("cream_hi", "cream_base", "cream_shd"), radius=3)
    # Matcha green surface & cream foam art
    fill_ellipse(c, 15, 12, 7.0, 2.5, ("green_hi", "green_base", "green_shd"))
    fill_rect(c, 14, 11, 3, 2, "cream_hi")
    return apply_outline(c, "ink_dark")


def build_menu_croissant() -> TokenCanvas:
    """32x32 golden flaky crescent butter croissant."""
    c = make_canvas(32, 32)
    fill_ellipse(c, 16, 17, 11.0, 6.0, ("gold_hi", "terra_hi", "terra_base"))
    fill_ellipse(c, 8, 20, 4.5, 3.5, ("terra_hi", "terra_base", "terra_shd"))
    fill_ellipse(c, 24, 20, 4.5, 3.5, ("terra_base", "terra_shd", "coffee_shd"))
    # Flaky ridge seams
    draw_line(c, 12, 12, 11, 21, "terra_shd", 1)
    draw_line(c, 16, 11, 16, 22, "terra_shd", 1)
    draw_line(c, 20, 12, 21, 21, "terra_shd", 1)
    put_px(c, 14, 13, "cream_hi")
    put_px(c, 15, 13, "cream_hi")
    return apply_outline(c, "ink_dark")


def _build_ramen_bowl(broth_ramp: tuple[str, str, str], bowl_ramp: tuple[str, str, str]) -> TokenCanvas:
    c = make_canvas(32, 32)
    # Chopsticks resting on top-right
    draw_line(c, 16, 6, 27, 11, "terra_hi", 1)
    draw_line(c, 17, 8, 27, 13, "terra_base", 1)
    # Bowl body
    fill_ellipse(c, 16, 19, 11.5, 8.0, bowl_ramp)
    fill_rect(c, 5, 11, 22, 6, bowl_ramp[1])
    # Foot ring
    shade_box_3tone(c, 11, 26, 10, 3, (bowl_ramp[1], bowl_ramp[2], "ink_dark"), radius=1)
    # Broth surface
    fill_ellipse(c, 16, 13, 10.5, 4.0, broth_ramp)
    # Nori sheet, half egg, chashu slice
    fill_rect(c, 20, 7, 5, 6, "green_shd")
    fill_ellipse(c, 11, 13, 3.2, 2.2, ("cream_hi", "cream_base", "cream_shd"))
    fill_rect(c, 10, 12, 2, 2, "gold_base")
    fill_ellipse(c, 17, 14, 3.0, 2.0, ("pink_chashu", "terra_hi", "terra_base"))
    return apply_outline(c, "ink_dark")


def build_menu_tonkotsu() -> TokenCanvas:
    return _build_ramen_bowl(("cream_hi", "cream_base", "cream_shd"), ("crimson_hi", "crimson_base", "crimson_shd"))


def build_menu_shoyu() -> TokenCanvas:
    return _build_ramen_bowl(("terra_hi", "coffee_base", "coffee_shd"), ("steel_hi", "steel_base", "steel_shd"))


def build_card_portafilter() -> TokenCanvas:
    """32x32 diagonal gleaming steel portafilter hammer."""
    c = make_canvas(32, 32)
    fill_capsule(c, (7, 25), (15, 17), 2.2, 1.8, ("terra_hi", "terra_base", "terra_shd"))
    fill_capsule(c, (15, 17), (20, 12), 1.6, 1.6, ("steel_hi", "steel_base", "steel_shd"))
    shade_box_3tone(c, 15, 5, 11, 8, ("steel_hi", "steel_base", "steel_shd"), radius=2)
    fill_rect(c, 17, 7, 7, 2, "cream_hi")
    return apply_outline(c, "ink_dark")


def build_card_steam() -> TokenCanvas:
    """32x32 pressurized steam burst cloud + droplets."""
    c = make_canvas(32, 32)
    fill_ellipse(c, 15, 18, 9.0, 6.5, ("cream_hi", "cream_base", "steel_hi"))
    fill_ellipse(c, 11, 14, 5.5, 5.0, ("cream_hi", "cream_base", "steel_hi"))
    fill_ellipse(c, 20, 14, 5.0, 4.5, ("cream_hi", "cream_base", "steel_base"))
    fill_ellipse(c, 16, 10, 4.5, 4.0, ("cream_hi", "cream_hi", "cream_base"))
    # Burst droplets
    fill_rect(c, 6, 9, 2, 2, "blue_hi")
    fill_rect(c, 25, 8, 2, 2, "blue_hi")
    fill_rect(c, 26, 22, 2, 2, "cream_hi")
    return apply_outline(c, "ink_dark")


def build_card_tray() -> TokenCanvas:
    """32x32 angled metallic steel serving tray."""
    c = make_canvas(32, 32)
    fill_ellipse(c, 16, 17, 12.0, 8.0, ("steel_hi", "steel_base", "steel_shd"))
    fill_ellipse(c, 16, 16, 9.5, 5.8, ("cream_hi", "steel_hi", "steel_base"))
    draw_line(c, 10, 14, 15, 19, "cream_hi", 2)
    return apply_outline(c, "ink_dark")


def build_card_apron() -> TokenCanvas:
    """32x32 tailored emerald barista apron with golden badge."""
    c = make_canvas(32, 32)
    # Neck strap
    draw_line(c, 12, 5, 20, 5, "cream_base", 2)
    draw_line(c, 11, 5, 11, 10, "cream_base", 2)
    draw_line(c, 21, 5, 21, 10, "cream_base", 2)
    # Apron bib & skirt
    shade_box_3tone(c, 9, 10, 14, 17, ("green_hi", "green_base", "green_shd"), radius=2)
    fill_rect(c, 12, 18, 8, 5, "green_shd")
    fill_rect(c, 13, 19, 6, 1, "green_hi")
    fill_rect(c, 14, 13, 4, 3, "gold_base")
    put_px(c, 14, 13, "gold_hi")
    return apply_outline(c, "ink_dark")


def build_card_doubleshot() -> TokenCanvas:
    """32x32 twin espresso shot glasses + electric gold lightning."""
    c = make_canvas(32, 32)
    # Left shot glass
    shade_box_3tone(c, 5, 13, 9, 13, ("steel_hi", "cream_base", "steel_base"), radius=1)
    fill_rect(c, 6, 16, 7, 8, "coffee_base")
    fill_rect(c, 6, 15, 7, 2, "terra_hi")
    # Right shot glass
    shade_box_3tone(c, 18, 13, 9, 13, ("steel_hi", "cream_base", "steel_base"), radius=1)
    fill_rect(c, 19, 16, 7, 8, "coffee_base")
    fill_rect(c, 19, 15, 7, 2, "terra_hi")
    # Golden lightning spark between
    fill_polygon(c, [(17, 4), (13, 12), (16, 12), (14, 20), (20, 10), (17, 10)], "gold_hi")
    return apply_outline(c, "ink_dark")


def build_card_quicksip() -> TokenCanvas:
    """32x32 healing emerald cross + steaming espresso cup."""
    c = make_canvas(32, 32)
    # Cup on bottom-left
    shade_box_3tone(c, 6, 15, 14, 12, ("cream_hi", "cream_base", "cream_shd"), radius=2)
    fill_rect(c, 8, 16, 10, 2, "coffee_base")
    # Emerald healing cross badge top-right
    fill_rect(c, 19, 6, 4, 12, "green_base")
    fill_rect(c, 15, 10, 12, 4, "green_base")
    fill_rect(c, 20, 7, 2, 10, "green_hi")
    fill_rect(c, 16, 11, 10, 2, "green_hi")
    return apply_outline(c, "ink_dark")


def build_intent_attack() -> TokenCanvas:
    c = make_canvas(24, 24)
    draw_line(c, 5, 19, 9, 15, "terra_base", 2)
    draw_line(c, 8, 13, 11, 16, "gold_base", 2)
    draw_line(c, 10, 14, 19, 5, "steel_hi", 3)
    draw_line(c, 11, 13, 18, 6, "cream_hi", 1)
    return apply_outline(c, "ink_dark")


def build_intent_heavy() -> TokenCanvas:
    c = make_canvas(24, 24)
    draw_line(c, 5, 19, 17, 7, "terra_base", 2)
    # Bold double-headed crimson battle axe
    fill_polygon(c, [(10, 6), (17, 3), (15, 11)], "crimson_hi")
    fill_polygon(c, [(13, 12), (21, 7), (18, 16)], "crimson_base")
    fill_rect(c, 14, 7, 3, 3, "gold_hi")
    return apply_outline(c, "ink_dark")


def build_intent_block() -> TokenCanvas:
    c = make_canvas(24, 24)
    fill_polygon(c, [(5, 5), (19, 5), (19, 13), (12, 20), (5, 13)], "blue_base")
    fill_polygon(c, [(6, 6), (12, 6), (12, 18), (6, 12)], "blue_hi")
    fill_rect(c, 9, 9, 6, 4, "cream_hi")
    return apply_outline(c, "ink_dark")


def build_icon_energy() -> TokenCanvas:
    c = make_canvas(24, 24)
    fill_polygon(c, [(14, 3), (6, 13), (11, 13), (9, 21), (18, 10), (13, 10)], "gold_hi")
    fill_polygon(c, [(13, 6), (9, 12), (12, 12)], "cream_hi")
    return apply_outline(c, "ink_dark")


def build_icon_shield() -> TokenCanvas:
    return build_intent_block()


def build_icon_buff() -> TokenCanvas:
    c = make_canvas(24, 24)
    fill_polygon(c, [(12, 3), (20, 12), (15, 12), (15, 20), (9, 20), (9, 12), (4, 12)], "gold_base")
    fill_polygon(c, [(12, 5), (17, 11), (12, 11), (12, 19), (10, 19), (10, 11), (6, 11)], "gold_hi")
    return apply_outline(c, "ink_dark")


def build_icon_sound_on() -> TokenCanvas:
    c = make_canvas(24, 24)
    fill_rect(c, 4, 9, 4, 6, "steel_base")
    fill_polygon(c, [(8, 9), (13, 5), (13, 19), (8, 15)], "steel_hi")
    draw_line(c, 16, 9, 16, 15, "gold_base", 2)
    draw_line(c, 19, 6, 19, 18, "gold_hi", 2)
    return apply_outline(c, "ink_dark")


def build_icon_sound_off() -> TokenCanvas:
    c = make_canvas(24, 24)
    fill_rect(c, 4, 9, 4, 6, "steel_base")
    fill_polygon(c, [(8, 9), (13, 5), (13, 19), (8, 15)], "steel_shd")
    draw_line(c, 16, 8, 20, 16, "crimson_hi", 2)
    draw_line(c, 20, 8, 16, 16, "crimson_hi", 2)
    return apply_outline(c, "ink_dark")


def build_icon_back() -> TokenCanvas:
    c = make_canvas(24, 24)
    fill_polygon(c, [(4, 12), (12, 5), (12, 9), (20, 9), (20, 15), (12, 15), (12, 19)], "coffee_base")
    fill_polygon(c, [(6, 12), (11, 7), (11, 10), (19, 10), (19, 12)], "terra_hi")
    return apply_outline(c, "ink_dark")


def build_icon_star_filled() -> TokenCanvas:
    c = make_canvas(24, 24)
    fill_polygon(
        c,
        [(12, 3), (15, 9), (21, 9), (16, 14), (18, 20), (12, 16), (6, 20), (8, 14), (3, 9), (9, 9)],
        "gold_base",
    )
    fill_polygon(c, [(12, 5), (14, 9), (9, 11), (6, 10), (10, 9)], "gold_hi")
    return apply_outline(c, "ink_dark")


def build_icon_star_empty() -> TokenCanvas:
    c = make_canvas(24, 24)
    fill_polygon(
        c,
        [(12, 3), (15, 9), (21, 9), (16, 14), (18, 20), (12, 16), (6, 20), (8, 14), (3, 9), (9, 9)],
        "cream_shd",
    )
    return apply_outline(c, "ink_dark")


def build_icon_check() -> TokenCanvas:
    c = make_canvas(24, 24)
    draw_line(c, 5, 13, 10, 18, "green_base", 3)
    draw_line(c, 10, 18, 19, 6, "green_hi", 3)
    return apply_outline(c, "ink_dark")


ITEM_ICON_BUILDERS: Dict[str, Callable[[], TokenCanvas]] = {
    "menu_americano": build_menu_americano,
    "menu_matcha": build_menu_matcha,
    "menu_croissant": build_menu_croissant,
    "menu_tonkotsu": build_menu_tonkotsu,
    "menu_shoyu": build_menu_shoyu,
    "icon_portafilter": build_card_portafilter,
    "icon_steam": build_card_steam,
    "icon_tray": build_card_tray,
    "icon_apron": build_card_apron,
    "icon_doubleshot": build_card_doubleshot,
    "icon_quicksip": build_card_quicksip,
}

MICRO_ICON_BUILDERS: Dict[str, Callable[[], TokenCanvas]] = {
    "intent_attack": build_intent_attack,
    "intent_heavy": build_intent_heavy,
    "intent_block": build_intent_block,
    "icon_energy": build_icon_energy,
    "icon_shield": build_icon_shield,
    "icon_buff": build_icon_buff,
    "icon_sound_on": build_icon_sound_on,
    "icon_sound_off": build_icon_sound_off,
    "icon_back": build_icon_back,
    "icon_star_filled": build_icon_star_filled,
    "icon_star_empty": build_icon_star_empty,
    "icon_check": build_icon_check,
}
