import type { GameObjects, Scene } from 'phaser';
import { hexToNumber } from '../../config/ConfigLoader';
import { isGeneratedTexture } from '../../graphics/ProceduralAssetGenerator';
import { createEntityDisplay, prefersReducedMotion, resolveBodyFontFamily, resolveFontFamily } from '../../graphics/ThemedUI';
import { GameStore } from '../../systems/GameStore';
import type { CardDef, GameConfig } from '../../types/config';

interface FaceParts {
    scene: Scene;
    container: GameObjects.Container;
    config: GameConfig;
    def: CardDef;
    /** What the card does right now, e.g. its boosted damage. */
    label: string;
    canAfford: boolean;
    cardW: number;
    cardH: number;
    font: string;
    inkHex: string;
    stripeHex: string;
}

function isBuff(def: CardDef): boolean {
    return def.effects.some((e) => e.type === 'BUFF_NEXT_ATTACK_MULTIPLIER');
}

/** The colour that stands for what a card does. */
export function cardAccentHex(def: CardDef): string {
    const p = GameStore.getConfig().theme.palette;
    if (def.category === 'ATTACK') return p.cardAttack;
    if (def.category === 'DEFEND') return p.cardDefend;
    return isBuff(def) ? p.cardBuff : p.cardUtility;
}

/** Draws a card around (0, 0). Taps, tilt and place in the hand are up to the caller. */
export function createCardFace(
    scene: Scene,
    def: CardDef,
    { label, canAfford, cardW, cardH }: { label: string; canAfford: boolean; cardW: number; cardH: number }
): GameObjects.Container {
    const config = GameStore.getConfig();
    const frameComp = config.ui.components.cardFrame;
    const cardSheet = config.ui.components.cardSheet;
    const ns = frameComp.nineSlice;
    const inkHex = config.theme.palette.ink;
    const stripeHex = cardAccentHex(def);

    const container = scene.add.container(0, 0);
    const cardShadow = scene.add.rectangle(4, 6, cardW, cardH, hexToNumber(inkHex), 0.35);
    container.add(cardShadow);

    const sheetFrameIdx =
        def.frameIndex ??
        (isBuff(def) ? cardSheet.categoryFrames.BUFF : cardSheet.categoryFrames[def.category]);
    const sheetFrameKey = String(sheetFrameIdx);
    const hasSheetFrame =
        cardSheet.enabled &&
        scene.textures.exists(cardSheet.textureKey) &&
        scene.textures.get(cardSheet.textureKey).has(sheetFrameKey);

    if (hasSheetFrame) {
        const frameImg = scene.add
            .image(0, 0, cardSheet.textureKey, sheetFrameKey)
            .setDisplaySize(cardW, cardH);
        container.add(frameImg);
    } else {
        const bg = scene.add
            .nineslice(0, 0, frameComp.textureKey, undefined, cardW, cardH, ns.left, ns.right, ns.top, ns.bottom)
            .setOrigin(0.5);
        const stripe = scene.add
            .rectangle(0, -cardH / 2 + 12, cardW - 10, 14, hexToNumber(stripeHex))
            .setStrokeStyle(3, hexToNumber(inkHex));
        container.add([bg, stripe]);
    }

    const parts: FaceParts = {
        scene,
        container,
        config,
        def,
        label,
        canAfford,
        cardW,
        cardH,
        font: resolveFontFamily(config),
        inkHex,
        stripeHex
    };
    const isPortrait = cardH > cardW;
    if (isPortrait && hasSheetFrame && cardSheet.bakedLayout && !isGeneratedTexture(scene, cardSheet.textureKey)) {
        addBakedFace(parts);
    } else if (!isPortrait) {
        addGridFace(parts);
    } else if (config.ui.layout.battle.simpleCardFaces) {
        addSimpleFace(parts);
    } else {
        addDetailedFace(parts);
    }
    return container;
}

/** Face for sheets whose art already has a name band, art window and value plate. */
function addBakedFace({ scene, container, config, def, label, canAfford, cardW, cardH, font }: FaceParts): void {
    const p = config.theme.palette;
    // The medallion for the cost is part of the baked art
    const cost = scene.add
        .text(-cardW * 0.335, -cardH * 0.35, String(def.cost), {
            fontFamily: font,
            fontSize: `${Math.round(cardW * 0.21)}px`,
            fontStyle: 'bold',
            color: canAfford ? p.accent : p.textMuted,
            stroke: p.ink,
            strokeThickness: 4
        })
        .setOrigin(0.5);
    container.add(cost);

    if (config.ui.layout.battle.showCardNames) {
        const name = scene.add
            .text(cardW * 0.13, -cardH * 0.355, def.name, {
                fontFamily: font,
                fontSize: '22px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 5,
                align: 'center',
                lineSpacing: -7,
                wordWrap: { width: cardW * 0.7 }
            })
            .setOrigin(0.5);
        if (name.width > cardW * 0.68) name.setScale((cardW * 0.68) / name.width);
        container.add(name);
    }

    const icon = createEntityDisplay(
        scene,
        0,
        0,
        def.iconKey,
        cardW * 0.586,
        cardW * 0.586,
        canAfford && !prefersReducedMotion()
    );
    const value = scene.add
        .text(0, cardH * 0.338, label, {
            fontFamily: font,
            fontSize: '24px',
            fontStyle: 'bold',
            color: p.textLight,
            stroke: p.ink,
            strokeThickness: 5
        })
        .setOrigin(0.5);
    const maxValueW = cardW * 0.8;
    if (value.width > maxValueW) value.setScale(maxValueW / value.width);
    container.add([icon, value]);
}

/** Readable at a glance: big cost, oversized icon, bold value. */
function addSimpleFace({ config, scene, container, def, label, canAfford, cardW, cardH, font, inkHex, stripeHex }: FaceParts): void {
    const p = config.theme.palette;
    const halfW = cardW / 2;
    const halfH = cardH / 2;

    // 3-Second Rule Card Face: Big exposed Energy Orb + Oversized Icon + Bold Stat Pill
    const orbX = -halfW + 28;
    const orbY = -halfH + 28;
    const costBox = scene.add
        .rectangle(orbX, orbY, 42, 42, hexToNumber(canAfford ? p.energyOrb : p.bgDark))
        .setStrokeStyle(4, hexToNumber(inkHex));
    const costTxt = scene.add
        .text(orbX, orbY, String(def.cost), {
            fontFamily: font,
            fontSize: '22px',
            fontStyle: 'bold',
            color: canAfford ? p.ink : p.danger
        })
        .setOrigin(0.5);
    container.add([costBox, costTxt]);

    const iconY = -12;
    const iconBox = scene.add
        .rectangle(0, iconY, 102, 102, hexToNumber(p.panelBg), 0.88)
        .setStrokeStyle(4, hexToNumber(inkHex));
    const iconTrim = scene.add.rectangle(0, iconY + 47, 94, 7, hexToNumber(stripeHex));
    const iconImg = scene.add
        .image(0, iconY - 3, def.iconKey)
        .setDisplaySize(80, 80);
    container.add([iconBox, iconTrim, iconImg]);

    const pillY = 66;
    const pillBg = scene.add
        .rectangle(0, pillY, cardW - 22, 44, hexToNumber(stripeHex))
        .setStrokeStyle(4, hexToNumber(inkHex));
    const pillTxt = scene.add
        .text(0, pillY, label, {
            fontFamily: font,
            fontSize: '18px',
            fontStyle: 'bold',
            color: p.textLight,
            stroke: p.ink,
            strokeThickness: 4
        })
        .setOrigin(0.5);
    container.add([pillBg, pillTxt]);
}

/** Adds the name across the top edge, which stays visible in an overlapping fan. */
function addDetailedFace({ config, scene, container, def, label, canAfford, cardW, cardH, font, inkHex, stripeHex }: FaceParts): void {
    const p = config.theme.palette;
    const halfW = cardW / 2;
    const halfH = cardH / 2;

    // 1. Top-Left Energy Cost Orb (Always exposed in overlapping fan)
    const orbX = -halfW + 24;
    const orbY = -halfH + 24;
    const costBox = scene.add
        .rectangle(orbX, orbY, 34, 34, hexToNumber(canAfford ? p.energyOrb : p.bgDark))
        .setStrokeStyle(3, hexToNumber(inkHex));
    const costTxt = scene.add
        .text(orbX, orbY, String(def.cost), {
            fontFamily: font,
            fontSize: '19px',
            fontStyle: 'bold',
            color: canAfford ? p.ink : p.danger
        })
        .setOrigin(0.5);
    container.add([costBox, costTxt]);

    // 2. Top Card Name Header (Always visible along top edge)
    const nameTxt = scene.add
        .text(17, -halfH + 25, def.name, {
            fontFamily: font,
            fontSize: '14px',
            fontStyle: 'bold',
            color: p.textLight,
            stroke: p.ink,
            strokeThickness: 4,
            align: 'center',
            wordWrap: { width: cardW - 58, useAdvancedWrap: true }
        })
        .setOrigin(0.5);
    container.add(nameTxt);

    // 3. Large Icon-First Focal Pedestal (Instant < 0.5s scannability; details via tap-to-inspect)
    const iconY = -10;
    const iconBox = scene.add
        .rectangle(0, iconY, 88, 88, hexToNumber(p.panelBg), 0.78)
        .setStrokeStyle(3, hexToNumber(inkHex));
    const iconTrim = scene.add.rectangle(0, iconY + 41, 82, 6, hexToNumber(stripeHex));
    const iconImg = scene.add
        .image(0, iconY - 2, def.iconKey)
        .setDisplaySize(68, 68);
    container.add([iconBox, iconTrim, iconImg]);

    // 4. Bold Action Value Pill (Icon-Over-Text hierarchy, zero cramped paragraph)
    const pillY = 64;
    const pillBg = scene.add
        .rectangle(0, pillY, cardW - 26, 38, hexToNumber(stripeHex))
        .setStrokeStyle(3, hexToNumber(inkHex));
    const pillTxt = scene.add
        .text(0, pillY, label, {
            fontFamily: font,
            fontSize: '16px',
            fontStyle: 'bold',
            color: p.textLight,
            stroke: p.ink,
            strokeThickness: 4
        })
        .setOrigin(0.5);
    container.add([pillBg, pillTxt]);
}

/** Wide card for the grid hand, with its description. */
function addGridFace({ scene, container, config, def, label, canAfford, cardW, cardH, font, inkHex, stripeHex }: FaceParts): void {
    const p = config.theme.palette;
    const nameTxt = scene.add
        .text(-cardW / 2 + 16, -cardH / 2 + 44, def.name, {
            fontFamily: font,
            fontSize: '18px',
            fontStyle: 'bold',
            color: p.textPrimary,
            wordWrap: { width: cardW - 76 }
        })
        .setOrigin(0, 0.5);
    container.add(nameTxt);

    const costBox = scene.add
        .rectangle(cardW / 2 - 30, -cardH / 2 + 44, 42, 42, hexToNumber(canAfford ? p.energyOrb : p.bgDark))
        .setStrokeStyle(3, hexToNumber(inkHex));
    const costTxt = scene.add
        .text(cardW / 2 - 30, -cardH / 2 + 44, String(def.cost), {
            fontFamily: font,
            fontSize: '19px',
            fontStyle: 'bold',
            color: canAfford ? p.ink : p.danger
        })
        .setOrigin(0.5);
    container.add([costBox, costTxt]);

    const iconY = 24;
    const iconBox = scene.add
        .rectangle(-cardW / 2 + 48, iconY, 68, 68, hexToNumber(p.secondary))
        .setStrokeStyle(3, hexToNumber(inkHex));
    const iconImg = scene.add
        .image(-cardW / 2 + 48, iconY, def.iconKey)
        .setDisplaySize(54, 54);
    container.add([iconBox, iconImg]);

    const pillW = cardW - 118;
    const pillX = 38;
    const pillBg = scene.add
        .rectangle(pillX, iconY - 18, pillW, 40, hexToNumber(stripeHex))
        .setStrokeStyle(3, hexToNumber(inkHex));
    const pillTxt = scene.add
        .text(pillX, iconY - 18, label, {
            fontFamily: font,
            fontSize: '17px',
            fontStyle: 'bold',
            color: p.textLight,
            stroke: p.ink,
            strokeThickness: 4
        })
        .setOrigin(0.5);
    container.add([pillBg, pillTxt]);

    const descTxt = scene.add
        .text(pillX, iconY + 26, def.description, {
            fontFamily: resolveBodyFontFamily(config),
            fontSize: '14px',
            color: p.textMuted,
            align: 'center',
            wordWrap: { width: pillW + 4 }
        })
        .setOrigin(0.5);
    container.add(descTxt);
}
