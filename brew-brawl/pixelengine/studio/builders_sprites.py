"""16-bit 64x64 character and monster pixel builders for Brew Brawl."""

from __future__ import annotations

from typing import Dict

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


def build_hero_barista() -> TokenCanvas:
    """64x64 cozy café barista hero holding a steel portafilter hammer."""
    c = make_canvas(64, 64)

    # Back-side arm & boots (depth-darkened)
    fill_capsule(c, (38, 30), (44, 38), 2.5, 2.2, ("cream_base", "cream_shd", "steel_shd"))
    fill_ellipse(c, 45, 39, 3.0, 2.8, ("skin_base", "skin_shd", "ink_dark"))
    fill_capsule(c, (36, 47), (38, 55), 3.0, 2.5, ("coffee_base", "coffee_shd", "ink_dark"))
    shade_box_3tone(c, 34, 54, 8, 5, ("coffee_base", "coffee_shd", "ink_dark"), radius=1)

    # Front leg & boot
    fill_capsule(c, (26, 47), (25, 55), 3.2, 2.6, ("coffee_hi", "coffee_base", "coffee_shd"))
    shade_box_3tone(c, 21, 54, 9, 5, ("terra_hi", "terra_base", "terra_shd"), radius=1)

    # Crisp white shirt torso + green barista apron
    shade_box_3tone(c, 22, 27, 19, 14, ("cream_hi", "cream_base", "cream_shd"), radius=3)
    shade_box_3tone(c, 23, 29, 17, 19, ("green_hi", "green_base", "green_shd"), radius=2)
    # Apron straps & chest gold emblem
    draw_line(c, 25, 27, 25, 30, "green_hi", 2)
    draw_line(c, 37, 27, 37, 30, "green_base", 2)
    fill_rect(c, 27, 37, 9, 6, "green_shd")
    fill_rect(c, 28, 38, 7, 1, "green_hi")
    fill_rect(c, 29, 32, 4, 3, "gold_base")
    put_px(c, 29, 32, "gold_hi")

    # Head & expressive face
    fill_ellipse(c, 31, 20, 8.5, 8.0, ("skin_hi", "skin_base", "skin_shd"))
    # Hair sideburns & bangs
    fill_rounded_rect(c, 22, 14, 4, 7, 1, "coffee_shd")
    fill_rounded_rect(c, 36, 14, 4, 5, 1, "coffee_shd")
    # Eyes + warm smile + blush
    fill_rect(c, 27, 19, 2, 3, "ink_dark")
    put_px(c, 27, 19, "cream_hi")
    fill_rect(c, 34, 19, 2, 3, "ink_dark")
    put_px(c, 34, 19, "cream_hi")
    put_px(c, 26, 22, "terra_hi")
    put_px(c, 36, 22, "terra_hi")
    fill_rect(c, 30, 23, 3, 1, "terra_shd")

    # Barista Newsboy Cap + brim
    fill_ellipse(c, 31, 12, 10.5, 5.2, ("coffee_hi", "coffee_base", "coffee_shd"))
    shade_box_3tone(c, 21, 13, 22, 3, ("coffee_base", "coffee_shd", "ink_dark"), radius=1)
    put_px(c, 26, 9, "terra_hi")

    # Front arm + Steel Portafilter Hammer
    fill_capsule(c, (22, 30), (16, 37), 2.8, 2.2, ("cream_hi", "cream_base", "cream_shd"))
    fill_ellipse(c, 15, 38, 3.2, 2.8, ("skin_hi", "skin_base", "skin_shd"))
    # Portafilter walnut handle + steel basket head
    draw_line(c, 12, 41, 17, 35, "terra_base", 2)
    draw_line(c, 15, 37, 20, 31, "steel_base", 2)
    shade_box_3tone(c, 16, 23, 10, 7, ("steel_hi", "steel_base", "steel_shd"), radius=2)
    fill_rect(c, 18, 25, 6, 2, "cream_hi")

    return apply_outline(c, "ink_dark")


def build_enemy_bean_grizzly() -> TokenCanvas:
    """64x64 roasted coffee-bean grizzly bear monster."""
    c = make_canvas(64, 64)

    # Round ears
    fill_ellipse(c, 18, 15, 5.5, 5.5, ("coffee_hi", "coffee_base", "coffee_shd"))
    fill_ellipse(c, 18, 16, 2.8, 2.8, ("terra_hi", "terra_base", "terra_shd"))
    fill_ellipse(c, 46, 15, 5.5, 5.5, ("coffee_base", "coffee_shd", "ink_dark"))
    fill_ellipse(c, 46, 16, 2.5, 2.5, ("terra_base", "terra_shd", "coffee_shd"))

    # Legs / grounded feet
    fill_ellipse(c, 23, 52, 6.0, 6.5, ("coffee_hi", "coffee_base", "coffee_shd"))
    fill_ellipse(c, 41, 52, 6.0, 6.5, ("coffee_base", "coffee_shd", "ink_dark"))
    # Claws on feet
    for cx in (19, 23, 27, 37, 41, 45):
        fill_rect(c, cx, 56, 2, 3, "cream_base")

    # Chunky bear torso
    fill_ellipse(c, 32, 41, 15.0, 14.0, ("coffee_hi", "coffee_base", "coffee_shd"))
    # Roast belly patch with coffee-bean split motif
    fill_ellipse(c, 32, 43, 8.5, 8.5, ("terra_hi", "terra_base", "terra_shd"))
    draw_line(c, 32, 36, 31, 43, "coffee_shd", 1)
    draw_line(c, 31, 43, 33, 49, "coffee_shd", 1)

    # Big bear head
    fill_ellipse(c, 32, 24, 14.5, 11.5, ("coffee_hi", "coffee_base", "coffee_shd"))
    # Cream snout + nose + fangs
    fill_ellipse(c, 32, 27, 7.2, 5.0, ("cream_hi", "cream_base", "cream_shd"))
    fill_ellipse(c, 32, 25, 3.0, 2.0, ("coffee_shd", "ink_dark", "ink_dark"))
    fill_rect(c, 29, 29, 6, 2, "ink_dark")
    put_px(c, 29, 29, "cream_hi")
    put_px(c, 34, 29, "cream_hi")

    # Fierce angry brows & gleaming eyes
    fill_rect(c, 23, 19, 4, 3, "ink_dark")
    put_px(c, 24, 20, "gold_hi")
    fill_rect(c, 37, 19, 4, 3, "ink_dark")
    put_px(c, 38, 20, "gold_hi")
    draw_line(c, 22, 17, 27, 19, "coffee_shd", 2)
    draw_line(c, 42, 17, 37, 19, "coffee_shd", 2)

    # Raised clawing paws
    fill_capsule(c, (19, 36), (13, 43), 4.2, 3.8, ("coffee_hi", "coffee_base", "coffee_shd"))
    fill_capsule(c, (45, 36), (51, 43), 4.2, 3.8, ("coffee_base", "coffee_shd", "ink_dark"))
    for ox in (-2, 0, 2):
        fill_rect(c, 12 + ox, 46, 1, 3, "steel_hi")
        fill_rect(c, 50 + ox, 46, 1, 3, "steel_base")

    return apply_outline(c, "ink_dark")


def build_enemy_leaf_slime() -> TokenCanvas:
    """64x64 bouncy matcha green tea slime with a fresh leaf sprout."""
    c = make_canvas(64, 64)

    # Tea sprout stem & 2 leaves on top
    draw_line(c, 32, 22, 32, 14, "green_shd", 2)
    fill_ellipse(c, 25, 14, 6.0, 3.2, ("green_hi", "green_base", "green_shd"))
    fill_ellipse(c, 39, 13, 6.0, 3.2, ("green_hi", "green_base", "green_shd"))

    # Glossy slime dome & wide puddle skirt
    fill_ellipse(c, 32, 41, 20.0, 16.0, ("green_hi", "green_base", "green_shd"))
    fill_ellipse(c, 32, 51, 23.0, 7.0, ("green_base", "green_base", "green_shd"))

    # Specular jelly shine
    fill_ellipse(c, 23, 33, 4.5, 2.8, ("cream_hi", "green_hi", "green_hi"))
    put_px(c, 19, 37, "cream_hi")
    put_px(c, 20, 38, "cream_hi")

    # Cute grumpy eyes + wavy slime mouth
    fill_rect(c, 22, 39, 4, 5, "ink_dark")
    fill_rect(c, 23, 40, 2, 2, "cream_hi")
    fill_rect(c, 37, 39, 4, 5, "ink_dark")
    fill_rect(c, 38, 40, 2, 2, "cream_hi")
    draw_line(c, 21, 37, 26, 39, "green_shd", 2)
    draw_line(c, 42, 37, 37, 39, "green_shd", 2)
    draw_line(c, 29, 46, 34, 46, "ink_dark", 1)

    return apply_outline(c, "ink_dark")


def build_enemy_butter_golem() -> TokenCanvas:
    """64x64 flaky golden croissant & butter golem."""
    c = make_canvas(64, 64)

    # Heavy legs
    shade_box_3tone(c, 20, 48, 8, 10, ("terra_hi", "terra_base", "terra_shd"), radius=2)
    shade_box_3tone(c, 36, 48, 8, 10, ("terra_base", "terra_shd", "coffee_shd"), radius=2)

    # Blocky butter-slab torso
    shade_box_3tone(c, 18, 25, 28, 24, ("gold_hi", "gold_base", "gold_shd"), radius=4)
    # Flaky croissant layered ridges across chest
    draw_line(c, 21, 33, 42, 33, "terra_base", 2)
    draw_line(c, 22, 41, 41, 41, "terra_shd", 2)
    # Melting butter drip on shoulder
    fill_ellipse(c, 27, 26, 4.0, 3.0, ("cream_hi", "gold_hi", "gold_base"))

    # Croissant-crown head (swept flaky crescent horns instead of round ears)
    fill_ellipse(c, 32, 19, 11.5, 7.0, ("terra_hi", "terra_base", "terra_shd"))
    fill_polygon(c, [(21, 18), (15, 11), (24, 13)], "gold_hi")
    fill_polygon(c, [(43, 18), (49, 11), (40, 13)], "terra_hi")
    draw_line(c, 27, 13, 26, 21, "terra_shd", 1)
    draw_line(c, 37, 13, 38, 21, "terra_shd", 1)

    # Glowing furnace eyes
    fill_rect(c, 24, 17, 5, 3, "crimson_hi")
    put_px(c, 26, 18, "cream_hi")
    fill_rect(c, 35, 17, 5, 3, "crimson_hi")
    put_px(c, 37, 18, "cream_hi")

    # Massive blocky fists
    shade_box_3tone(c, 9, 30, 9, 13, ("gold_hi", "gold_base", "terra_base"), radius=2)
    shade_box_3tone(c, 46, 30, 9, 13, ("gold_base", "gold_shd", "terra_shd"), radius=2)

    return apply_outline(c, "ink_dark")


def build_enemy_chashu_boar() -> TokenCanvas:
    """64x64 braised roast chashu ramen boar with curved tusks."""
    c = make_canvas(64, 64)

    # Sturdy trotters
    shade_box_3tone(c, 19, 49, 6, 9, ("coffee_hi", "coffee_base", "coffee_shd"), radius=1)
    shade_box_3tone(c, 38, 49, 6, 9, ("coffee_base", "coffee_shd", "ink_dark"), radius=1)

    # Braised pork-roast armored body
    fill_ellipse(c, 34, 38, 18.0, 14.0, ("terra_hi", "terra_base", "terra_shd"))
    # Glaze ribs / roast twine rings
    draw_line(c, 30, 26, 30, 50, "coffee_shd", 2)
    draw_line(c, 38, 26, 38, 50, "coffee_shd", 2)
    draw_line(c, 32, 28, 36, 29, "cream_hi", 1)
    draw_line(c, 40, 30, 44, 32, "cream_hi", 1)

    # Boar head + crest mane
    fill_ellipse(c, 22, 33, 11.5, 10.5, ("coffee_hi", "coffee_base", "coffee_shd"))
    fill_polygon(c, [(22, 16), (31, 24), (17, 25)], "terra_hi")

    # Snout & curved ivory tusks
    fill_ellipse(c, 14, 36, 5.5, 4.5, ("pink_chashu", "pink_chashu", "terra_base"))
    put_px(c, 12, 35, "coffee_shd")
    put_px(c, 15, 35, "coffee_shd")
    fill_polygon(c, [(13, 39), (7, 32), (11, 42)], "cream_hi")
    fill_polygon(c, [(19, 40), (15, 34), (17, 43)], "cream_base")

    # Fierce red eye
    fill_rect(c, 19, 29, 4, 3, "ink_dark")
    put_px(c, 20, 30, "crimson_hi")

    return apply_outline(c, "ink_dark")


def build_enemy_nori_kraken() -> TokenCanvas:
    """64x64 deep soy-nori kraken monster with curling tentacles."""
    c = make_canvas(64, 64)

    # 4 curling tentacles
    fill_capsule(c, (24, 38), (11, 51), 4.0, 2.2, ("green_base", "green_shd", "ink_dark"))
    fill_capsule(c, (29, 40), (22, 56), 4.2, 2.4, ("green_hi", "green_base", "green_shd"))
    fill_capsule(c, (35, 40), (42, 56), 4.2, 2.4, ("green_hi", "green_base", "green_shd"))
    fill_capsule(c, (40, 38), (53, 51), 4.0, 2.2, ("green_base", "green_shd", "ink_dark"))
    # Suction cups
    for sx, sy in ((15, 49), (24, 52), (40, 52), (49, 49)):
        fill_rect(c, sx, sy, 2, 2, "cream_base")

    # Bulbous nori-seaweed mantle head
    fill_ellipse(c, 32, 24, 15.0, 14.5, ("green_base", "green_shd", "plum_dark"))
    fill_ellipse(c, 26, 17, 5.0, 3.5, ("green_hi", "green_base", "green_shd"))
    # Nori strip band
    fill_rect(c, 18, 28, 28, 5, "plum_dark")

    # Glowing golden eyes
    fill_rect(c, 23, 31, 5, 4, "ink_dark")
    fill_rect(c, 24, 32, 3, 2, "gold_hi")
    fill_rect(c, 36, 31, 5, 4, "ink_dark")
    fill_rect(c, 37, 32, 3, 2, "gold_hi")

    return apply_outline(c, "ink_dark")


CHARACTER_BUILDERS: Dict[str, callable] = {
    "hero_barista": build_hero_barista,
    "enemy_bean_grizzly": build_enemy_bean_grizzly,
    "enemy_leaf_slime": build_enemy_leaf_slime,
    "enemy_butter_golem": build_enemy_butter_golem,
    "enemy_chashu_boar": build_enemy_chashu_boar,
    "enemy_nori_kraken": build_enemy_nori_kraken,
}
