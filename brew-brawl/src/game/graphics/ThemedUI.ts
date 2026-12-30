import { GameObjects, Geom, Scene } from 'phaser';
import type { GameConfig, SpritesheetAssetConfig, ThemePalette, UiComponentConfig } from '../types/config';
import { hexToNumber } from '../config/ConfigLoader';

export const MIN_LOGICAL_TOUCH_TARGET = 96;

export function setInteractiveWithMinHitArea(
    obj: GameObjects.GameObject,
    visualW: number,
    visualH: number,
    minSize = MIN_LOGICAL_TOUCH_TARGET
): void {
    const hitW = Math.max(minSize, visualW);
    const hitH = Math.max(minSize, visualH);
    if (hitW === visualW && hitH === visualH) {
        obj.setInteractive({ useHandCursor: true });
        return;
    }
    obj.setInteractive({
        hitArea: new Geom.Rectangle((visualW - hitW) / 2, (visualH - hitH) / 2, hitW, hitH),
        hitAreaCallback: Geom.Rectangle.Contains,
        useHandCursor: true
    });
}

export function triggerHaptic(config: GameConfig, pattern: number | number[] = 12): void {
    if (!config.rules.juice.hapticsEnabled) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
        navigator.vibrate(pattern);
    } catch {
        // Ignore on unsupported WebViews
    }
}

// One live query for the whole session: this is read every frame, and building a new one each time is garbage
const reducedMotionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

export function prefersReducedMotion(): boolean {
    return reducedMotionQuery?.matches ?? false;
}

/** A finished tap. Phaser also reports a touch the system took away (a call, an edge swipe) as a release. */
export function onTap(obj: GameObjects.GameObject, handler: (pointer: Phaser.Input.Pointer) => void): void {
    obj.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (!pointer.wasCanceled) handler(pointer);
    });
}

export function fadeInScene(scene: Scene, config: GameConfig, duration = 140): void {
    const bg = hexToNumber(config.render.backgroundColor, 0x231917);
    const r = (bg >> 16) & 0xff;
    const g = (bg >> 8) & 0xff;
    const b = bg & 0xff;
    const effectiveMs = prefersReducedMotion() ? Math.min(70, duration) : duration;
    scene.cameras.main.fadeIn(effectiveMs, r, g, b);
}

export function resolveFontFamily(config: GameConfig): string {
    const primary = config.theme.typography.fontFamily;
    const fallback = config.theme.typography.fallbackFont || 'monospace';
    if (!primary || primary === fallback) {
        return fallback;
    }
    return `"${primary}", ${fallback}`;
}

export function resolveBodyFontFamily(config: GameConfig): string {
    const body = config.theme.typography.bodyFontFamily;
    if (body && body.trim().length > 0) {
        return body;
    }
    return config.theme.typography.fallbackFont || 'sans-serif';
}

/** Shifts an RGB hex color lighter (amount > 0) or darker (amount < 0), amount in [-1, 1]. */
export function shiftColorNumber(color: number, amount: number): number {
    const r = (color >> 16) & 0xff;
    const g = (color >> 8) & 0xff;
    const b = color & 0xff;
    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
    const nr = amount >= 0 ? clamp(r + (255 - r) * amount) : clamp(r * (1 + amount));
    const ng = amount >= 0 ? clamp(g + (255 - g) * amount) : clamp(g * (1 + amount));
    const nb = amount >= 0 ? clamp(b + (255 - b) * amount) : clamp(b * (1 + amount));
    return (nr << 16) | (ng << 8) | nb;
}

export function blendColorNumbers(a: number, b: number, t: number): number {
    const k = Math.max(0, Math.min(1, t));
    const ar = (a >> 16) & 0xff;
    const ag = (a >> 8) & 0xff;
    const ab = a & 0xff;
    const br = (b >> 16) & 0xff;
    const bg = (b >> 8) & 0xff;
    const bb = b & 0xff;
    const r = Math.round(ar + (br - ar) * k);
    const g = Math.round(ag + (bg - ag) * k);
    const bl = Math.round(ab + (bb - ab) * k);
    return (r << 16) | (g << 8) | bl;
}

function channelToLinear(c255: number): number {
    const s = c255 / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(color: number): number {
    const r = channelToLinear((color >> 16) & 0xff);
    const g = channelToLinear((color >> 8) & 0xff);
    const b = channelToLinear(color & 0xff);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(colorA: number, colorB: number): number {
    const lumA = getRelativeLuminance(colorA);
    const lumB = getRelativeLuminance(colorB);
    const lighter = Math.max(lumA, lumB);
    const darker = Math.min(lumA, lumB);
    return (lighter + 0.05) / (darker + 0.05);
}

/** Picks whichever of lightHex / darkHex achieves higher WCAG contrast against bgHex. */
export function pickReadableTextColor(bgHex: string, lightHex: string, darkHex: string): string {
    const bg = hexToNumber(bgHex);
    const light = hexToNumber(lightHex);
    const dark = hexToNumber(darkHex);
    return getContrastRatio(bg, light) >= getContrastRatio(bg, dark) ? lightHex : darkHex;
}

export interface NineSliceButtonOptions {
    scene: Scene;
    x: number;
    y: number;
    width: number;
    height: number;
    component: UiComponentConfig;
    label: string;
    fontFamily: string;
    fontSize?: number;
    iconKey?: string;
    iconSize?: number;
    focusColorHex?: string;
    showShadow?: boolean;
    onClick: () => void;
}

export interface ThemedButtonHandle {
    container: GameObjects.Container;
    bg: GameObjects.NineSlice;
    labelText: GameObjects.Text;
    icon?: GameObjects.Image;
    setEnabled(enabled: boolean): void;
    setLabel(text: string): void;
    setTintColor(hex: string): void;
    clearTintColor(): void;
    setFocused(focused: boolean): void;
}

/** Creates crisp 16-bit corner brackets used for keyboard & hover focus states. */
export function createFocusRing(
    scene: Scene,
    width: number,
    height: number,
    accentHex: string,
    inkHex: string
): GameObjects.Graphics {
    const g = scene.add.graphics();
    const hw = width / 2 + 5;
    const hh = height / 2 + 5;
    const arm = Math.min(18, Math.round(Math.min(width, height) * 0.24));
    const accent = hexToNumber(accentHex);
    const ink = hexToNumber(inkHex);

    const drawBracketSet = (pad: number, thick: number, color: number) => {
        g.fillStyle(color, 1);
        const x1 = -hw - pad;
        const y1 = -hh - pad;
        const x2 = hw + pad;
        const y2 = hh + pad;
        const len = arm + pad;
        // Top-left
        g.fillRect(x1, y1, len, thick);
        g.fillRect(x1, y1, thick, len);
        // Top-right
        g.fillRect(x2 - len, y1, len, thick);
        g.fillRect(x2 - thick, y1, thick, len);
        // Bottom-left
        g.fillRect(x1, y2 - thick, len, thick);
        g.fillRect(x1, y2 - len, thick, len);
        // Bottom-right
        g.fillRect(x2 - len, y2 - thick, len, thick);
        g.fillRect(x2 - thick, y2 - len, thick, len);
    };

    drawBracketSet(2, 6, ink);
    drawBracketSet(0, 4, accent);
    g.setVisible(false);
    return g;
}

export function createNineSliceButton(opts: NineSliceButtonOptions): ThemedButtonHandle {
    const { scene, x, y, width, height, component, label, fontFamily, onClick } = opts;
    const ns = component.nineSlice;
    const states = component.states;

    const container = scene.add.container(x, y);
    const inkNum = hexToNumber(component.strokeColor, 0x1e1410);
    const showShadow = opts.showShadow !== false;

    const shadow = showShadow
        ? scene.add.rectangle(0, 6, Math.max(8, width - 6), Math.max(8, height - 4), inkNum, 0.42)
        : null;

    const bg = scene.add
        .nineslice(0, 0, component.textureKey, undefined, width, height, ns.left, ns.right, ns.top, ns.bottom)
        .setOrigin(0.5);

    const topGloss = scene.add
        .rectangle(0, -height / 2 + 8, Math.max(8, width - 22), 4, 0xffffff, 0.22)
        .setOrigin(0.5);

    const focusColor = opts.focusColorHex ?? states.hoverTint;
    const focusRing = createFocusRing(scene, width, height, focusColor, component.strokeColor);

    const idleTint = hexToNumber(states.idleTint, 0xffffff);
    const hoverTint = hexToNumber(states.hoverTint, idleTint);
    const pressedTint = hexToNumber(states.pressedTint, 0xd9d9d9);
    let activeBaseTint: number | null = null;
    let enabled = true;
    let isPressed = false;
    let isFocused = false;

    bg.setTint(idleTint);

    const labelText = scene.add
        .text(opts.iconKey ? 14 : 0, -1, label, {
            fontFamily,
            fontSize: `${opts.fontSize ?? component.fontSize}px`,
            fontStyle: 'bold',
            color: component.textColor,
            align: 'center',
            stroke: component.strokeColor,
            strokeThickness: component.strokeThickness
        })
        .setOrigin(0.5);

    if (shadow) container.add(shadow);
    container.add([bg, topGloss, focusRing, labelText]);

    let icon: GameObjects.Image | undefined;
    if (opts.iconKey && scene.textures.exists(opts.iconKey)) {
        const iconSize = opts.iconSize ?? 22;
        icon = scene.add.image(-width * 0.28, -1, opts.iconKey).setDisplaySize(iconSize, iconSize);
        container.add(icon);
        labelText.setX(label ? iconSize * 0.55 : 0);
    }

    container.setSize(width, height);
    setInteractiveWithMinHitArea(container, width, height);

    const applyVisualState = (mode: 'idle' | 'hover' | 'pressed') => {
        const baseTint = activeBaseTint ?? idleTint;
        if (mode === 'pressed') {
            container.setScale(states.pressedScale);
            container.setY(y + 4);
            bg.setTint(activeBaseTint !== null ? shiftColorNumber(activeBaseTint, -0.16) : pressedTint);
            if (shadow) {
                shadow.setY(2);
                shadow.setAlpha(0.24);
            }
            topGloss.setAlpha(0.08);
            return;
        }
        if (mode === 'hover') {
            container.setScale(1.015);
            container.setY(y - 2);
            bg.setTint(activeBaseTint !== null ? shiftColorNumber(activeBaseTint, 0.1) : hoverTint);
            if (shadow) {
                shadow.setY(8);
                shadow.setAlpha(0.48);
            }
            topGloss.setAlpha(0.3);
            return;
        }
        container.setScale(1);
        container.setY(y);
        bg.setTint(baseTint);
        if (shadow) {
            shadow.setY(6);
            shadow.setAlpha(0.42);
        }
        topGloss.setAlpha(0.22);
    };

    const resetVisual = () => {
        isPressed = false;
        applyVisualState(isFocused ? 'hover' : 'idle');
    };

    container.on('pointerover', (pointer: Phaser.Input.Pointer) => {
        if (!enabled || pointer.wasTouch) return;
        applyVisualState('hover');
    });

    container.on('pointerout', () => {
        if (!enabled) return;
        resetVisual();
    });

    container.on('pointerdown', () => {
        if (!enabled) return;
        isPressed = true;
        applyVisualState('pressed');
    });

    container.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (!enabled) return;
        const shouldFire = isPressed && !pointer.wasCanceled;
        resetVisual();
        if (shouldFire) {
            onClick();
        }
    });

    container.on('pointerupoutside', () => {
        if (!enabled) return;
        resetVisual();
    });

    return {
        container,
        bg,
        labelText,
        icon,
        setEnabled(next: boolean) {
            enabled = next;
            isFocused = false;
            focusRing.setVisible(false);
            resetVisual();
            container.setAlpha(next ? 1 : states.disabledAlpha);
            if (container.input) {
                container.input.cursor = next ? 'pointer' : 'default';
            }
        },
        setLabel(text: string) {
            labelText.setText(text);
        },
        setTintColor(hex: string) {
            activeBaseTint = hexToNumber(hex, idleTint);
            applyVisualState(isPressed ? 'pressed' : isFocused ? 'hover' : 'idle');
        },
        clearTintColor() {
            activeBaseTint = null;
            applyVisualState(isPressed ? 'pressed' : isFocused ? 'hover' : 'idle');
        },
        setFocused(focused: boolean) {
            isFocused = focused && enabled;
            focusRing.setVisible(isFocused);
            if (!isPressed) {
                applyVisualState(isFocused ? 'hover' : 'idle');
            }
        }
    };
}

export function createPanel(
    scene: Scene,
    x: number,
    y: number,
    width: number,
    height: number,
    component: UiComponentConfig
): GameObjects.NineSlice {
    const ns = component.nineSlice;
    return scene.add
        .nineslice(x, y, component.textureKey, undefined, width, height, ns.left, ns.right, ns.top, ns.bottom)
        .setOrigin(0.5);
}

export interface BeveledBadgeOptions {
    scene: Scene;
    x: number;
    y: number;
    width: number;
    height: number;
    fillHex: string;
    inkHex: string;
    text?: string;
    textColorHex?: string;
    fontFamily?: string;
    fontSize?: number;
    strokeThickness?: number;
    iconKey?: string;
    iconSize?: number;
    shadowOffset?: number;
}

export interface BeveledBadgeHandle {
    container: GameObjects.Container;
    bg: GameObjects.Rectangle;
    topHighlight: GameObjects.Rectangle;
    bottomShade: GameObjects.Rectangle;
    label?: GameObjects.Text;
    icon?: GameObjects.Image;
    setFill(fillHex: string): void;
    setText(text: string): void;
    resize(width: number, height?: number): void;
}

/** Chunky 16-bit beveled pill/badge with inner highlight, bottom shade lip, and drop shadow. */
export function createBeveledBadge(opts: BeveledBadgeOptions): BeveledBadgeHandle {
    const { scene, x, y, width, height, fillHex, inkHex } = opts;
    const container = scene.add.container(x, y);
    const fillNum = hexToNumber(fillHex);
    const inkNum = hexToNumber(inkHex);
    const shadowOff = opts.shadowOffset ?? 4;

    const shadow =
        shadowOff > 0
            ? scene.add.rectangle(shadowOff, shadowOff, width, height, inkNum, 0.42)
            : null;
    const bg = scene.add.rectangle(0, 0, width, height, fillNum).setStrokeStyle(4, inkNum);
    const topHighlight = scene.add
        .rectangle(0, -height / 2 + 5, Math.max(4, width - 10), 4, shiftColorNumber(fillNum, 0.34), 0.72)
        .setOrigin(0.5);
    const bottomShade = scene.add
        .rectangle(0, height / 2 - 5, Math.max(4, width - 10), 4, shiftColorNumber(fillNum, -0.3), 0.65)
        .setOrigin(0.5);

    if (shadow) container.add(shadow);
    container.add([bg, topHighlight, bottomShade]);

    let icon: GameObjects.Image | undefined;
    if (opts.iconKey && scene.textures.exists(opts.iconKey)) {
        const iconSz = opts.iconSize ?? Math.round(height * 0.56);
        icon = scene.add
            .image(opts.text ? -width / 2 + iconSz * 0.85 : 0, 0, opts.iconKey)
            .setDisplaySize(iconSz, iconSz);
        container.add(icon);
    }

    let label: GameObjects.Text | undefined;
    if (opts.text !== undefined) {
        const textX = icon ? Math.round((opts.iconSize ?? 22) * 0.5) : 0;
        label = scene.add
            .text(textX, -1, opts.text, {
                fontFamily: opts.fontFamily ?? 'sans-serif',
                fontSize: `${opts.fontSize ?? 16}px`,
                fontStyle: 'bold',
                color: opts.textColorHex ?? inkHex,
                stroke: inkHex,
                strokeThickness: opts.strokeThickness ?? 0,
                align: 'center'
            })
            .setOrigin(0.5);
        container.add(label);
    }

    return {
        container,
        bg,
        topHighlight,
        bottomShade,
        label,
        icon,
        setFill(nextHex: string) {
            const next = hexToNumber(nextHex);
            bg.setFillStyle(next);
            topHighlight.setFillStyle(shiftColorNumber(next, 0.34), 0.72);
            bottomShade.setFillStyle(shiftColorNumber(next, -0.3), 0.65);
        },
        setText(nextText: string) {
            label?.setText(nextText);
        },
        resize(nextW: number, nextH = height) {
            shadow?.setSize(nextW, nextH);
            bg.setSize(nextW, nextH);
            topHighlight.setPosition(0, -nextH / 2 + 5).setSize(Math.max(4, nextW - 10), 4);
            bottomShade.setPosition(0, nextH / 2 - 5).setSize(Math.max(4, nextW - 10), 4);
        }
    };
}

export interface SegmentedHpBarOptions {
    scene: Scene;
    x: number;
    y: number;
    width: number;
    height: number;
    palette: ThemePalette;
    fillHex: string;
    fontFamily: string;
    depth?: number;
}

export interface SegmentedHpBarHandle {
    container: GameObjects.Container;
    fillRect: GameObjects.Rectangle;
    trailRect: GameObjects.Rectangle;
    labelText: GameObjects.Text;
    update(current: number, max: number, label: string, animate?: boolean): void;
}

/** Modern 16-bit segmented HP bar with glossy highlight, trailing hit bar, and crisp tick notches. */
export function createSegmentedHpBar(opts: SegmentedHpBarOptions): SegmentedHpBarHandle {
    const { scene, x, y, width, height, palette, fillHex, fontFamily } = opts;
    const innerW = width - 8;
    const innerH = height - 8;
    const leftX = -innerW / 2;

    const container = scene.add.container(x, y);
    if (opts.depth !== undefined) {
        container.setDepth(opts.depth);
    }

    const inkNum = hexToNumber(palette.ink);
    const fillNum = hexToNumber(fillHex);

    const dropShadow = scene.add.rectangle(3, 4, width, height, inkNum, 0.48);
    const outerFrame = scene.add
        .rectangle(0, 0, width, height, hexToNumber(palette.bgDark))
        .setStrokeStyle(4, inkNum);
    const troughShade = scene.add
        .rectangle(0, -innerH / 2 + 3, innerW, 5, inkNum, 0.45)
        .setOrigin(0.5);

    const trailRect = scene.add
        .rectangle(leftX, 0, innerW, innerH, hexToNumber(palette.accent))
        .setOrigin(0, 0.5);
    const fillRect = scene.add
        .rectangle(leftX, 0, innerW, innerH, fillNum)
        .setOrigin(0, 0.5);
    const glossStrip = scene.add
        .rectangle(leftX, -innerH / 2 + 4, innerW, 5, shiftColorNumber(fillNum, 0.42), 0.72)
        .setOrigin(0, 0.5);
    const bottomLip = scene.add
        .rectangle(leftX, innerH / 2 - 3, innerW, 5, shiftColorNumber(fillNum, -0.32), 0.6)
        .setOrigin(0, 0.5);

    // Subtle 25% / 50% / 75% calibration notches
    const notches = scene.add.graphics();
    notches.fillStyle(inkNum, 0.32);
    for (let i = 1; i <= 3; i++) {
        const nx = Math.round(leftX + (innerW * i) / 4);
        notches.fillRect(nx, -innerH / 2, 2, Math.round(innerH * 0.35));
    }

    const labelText = scene.add
        .text(0, -1, '', {
            fontFamily,
            fontSize: `${Math.max(18, Math.round(height * 0.58))}px`,
            fontStyle: 'bold',
            color: palette.textLight,
            stroke: palette.ink,
            strokeThickness: 5
        })
        .setOrigin(0.5);

    container.add([dropShadow, outerFrame, troughShade, trailRect, fillRect, glossStrip, bottomLip, notches, labelText]);

    let lastW = innerW;

    return {
        container,
        fillRect,
        trailRect,
        labelText,
        update(current: number, max: number, label: string, animate = true) {
            const pct = Math.max(0, Math.min(1, max > 0 ? current / max : 0));
            const nextW = Math.max(0, Math.round(innerW * pct));
            const lowHp = pct > 0 && pct <= 0.25;
            const activeFill = lowHp ? hexToNumber(palette.danger) : fillNum;

            fillRect.setFillStyle(activeFill);
            fillRect.setDisplaySize(nextW, innerH);
            glossStrip.setDisplaySize(nextW, 5);
            glossStrip.setFillStyle(shiftColorNumber(activeFill, 0.42), 0.72);
            bottomLip.setDisplaySize(nextW, 5);
            bottomLip.setFillStyle(shiftColorNumber(activeFill, -0.32), 0.6);

            if (animate && !prefersReducedMotion() && nextW < lastW) {
                scene.tweens.killTweensOf(trailRect);
                trailRect.setDisplaySize(lastW, innerH);
                scene.tweens.add({
                    targets: trailRect,
                    displayWidth: nextW,
                    delay: 100,
                    duration: 320,
                    ease: 'Cubic.easeOut'
                });
            } else {
                scene.tweens.killTweensOf(trailRect);
                trailRect.setDisplaySize(nextW, innerH);
            }
            lastW = nextW;
            labelText.setText(label);
        }
    };
}

/** Subtle 16-bit atmospheric vignette overlay using procedural fx_vignette when available. */
export function createAtmosphereVignette(
    scene: Scene,
    depth = 9,
    alpha = 0.28
): GameObjects.Image | null {
    if (!scene.textures.exists('fx_vignette')) return null;
    const w = scene.scale.width;
    const h = scene.scale.height;
    return scene.add
        .image(w / 2, h / 2, 'fx_vignette')
        .setDisplaySize(w, h)
        .setAlpha(alpha)
        .setDepth(depth);
}

export function createPixelSceneBackdrop(
    scene: Scene,
    key: string,
    config: GameConfig,
    overrideColors?: { top?: string; bottom?: string; floor?: string }
): GameObjects.GameObject {
    const w = scene.scale.width || config.render.logicalWidth;
    const h = scene.scale.height || config.render.logicalHeight;
    const hasOverride = Boolean(overrideColors?.top || overrideColors?.bottom || overrideColors?.floor);

    // The picture covers the whole screen, so nothing is drawn behind it
    if (!hasOverride && scene.textures.exists(key)) {
        const img = scene.add.image(w / 2, h / 2, key);
        const texW = Math.max(1, img.width);
        const texH = Math.max(1, img.height);
        const coverScale = Math.max(w / texW, h / texH);
        img.setDisplaySize(Math.round(texW * coverScale), Math.round(texH * coverScale));
        return img;
    }

    const p = config.theme.palette;
    const g = scene.add.graphics();
    const top = hexToNumber(overrideColors?.top ?? p.bgStageTop);
    const bot = hexToNumber(overrideColors?.bottom ?? p.bgStageBottom);
    const floor = hexToNumber(overrideColors?.floor ?? p.bgFloor);
    const ink = hexToNumber(p.ink);
    const floorY = Math.round(h * 0.72);

    // Banded 16-bit sky gradient (crisp discrete steps instead of flat smooth fade)
    const bands = 6;
    const bandH = Math.ceil(floorY / bands);
    for (let i = 0; i < bands; i++) {
        const col = blendColorNumbers(top, bot, i / (bands - 1));
        g.fillStyle(col, 1);
        g.fillRect(0, i * bandH, w, bandH + 2);
    }

    // Subtle horizon glow band & checkered pixel floor
    g.fillStyle(shiftColorNumber(bot, 0.14), 0.35);
    g.fillRect(0, floorY - 18, w, 18);

    g.fillStyle(floor, 1);
    g.fillRect(0, floorY, w, h - floorY);
    g.fillStyle(shiftColorNumber(floor, 0.12), 0.35);
    const tileSize = 36;
    for (let ty = floorY + 6; ty < h; ty += tileSize) {
        for (let tx = 0; tx < w; tx += tileSize) {
            if ((((tx / tileSize) | 0) + (((ty - floorY) / tileSize) | 0)) % 2 === 0) {
                g.fillRect(tx, ty, tileSize, tileSize);
            }
        }
    }
    g.fillStyle(ink, 1);
    g.fillRect(0, floorY, w, 6);

    return g;
}

/** Scales an image to fit a box while keeping the proportions of its frame. */
export function fitInBox(obj: GameObjects.Image | GameObjects.Sprite, width: number, height: number): void {
    const scale = Math.min(width / Math.max(1, obj.width), height / Math.max(1, obj.height));
    obj.setScale(scale);
}

const opaqueTopCache = new Map<string, number>();

/** First row of the current frame that contains visible pixels, used to place labels above a unit. */
function measureOpaqueTop(sprite: GameObjects.Sprite, cacheKey: string): number {
    const cached = opaqueTopCache.get(cacheKey);
    if (cached !== undefined) return cached;
    const frame = sprite.frame;
    const fw = frame.cutWidth;
    const fh = frame.cutHeight;
    let top = 0;
    try {
        const canvas = document.createElement('canvas');
        canvas.width = fw;
        canvas.height = fh;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
            const src = frame.source.image as CanvasImageSource;
            ctx.drawImage(src, frame.cutX, frame.cutY, fw, fh, 0, 0, fw, fh);
            const data = ctx.getImageData(0, 0, fw, fh).data;
            const firstOpaque = data.findIndex((v, i) => i % 4 === 3 && v > 40);
            top = firstOpaque < 0 ? 0 : Math.floor(firstOpaque / 4 / fw);
        }
    } catch {
        // Cross-origin art cannot be read back; the full frame height is a safe default
    }
    opaqueTopCache.set(cacheKey, top);
    return top;
}

/**
 * Sizes a battle unit. Sheets with `displayScale` stand on their ground line at native
 * proportions; anything else keeps the classic square box. Returns the y of the unit's head.
 */
export function layoutUnitSprite(
    sprite: GameObjects.Sprite,
    sheet: SpritesheetAssetConfig | undefined,
    unitScale: number,
    footY: number,
    legacyBox = 156
): { native: boolean; topY: number } {
    const isNative =
        sheet?.displayScale !== undefined &&
        sprite.width === sheet.frameWidth &&
        sprite.height === sheet.frameHeight;
    if (!isNative || !sheet?.displayScale) {
        const box = legacyBox * unitScale;
        sprite.setOrigin(0.5).setPosition(0, 0);
        fitInBox(sprite, box, box);
        return { native: false, topY: -box / 2 };
    }
    const scale = sheet.displayScale * unitScale;
    const anchorY = sheet.anchorY ?? 1;
    sprite.setOrigin(0.5, anchorY).setPosition(0, footY).setScale(scale);
    const top = measureOpaqueTop(sprite, `${sprite.texture.key}|${sheet.url}`);
    return { native: true, topY: footY - (anchorY * sheet.frameHeight - top) * scale };
}

/** Milliseconds from the start of a clip until its configured hit frame (0 when unset). */
export function getHitDelayMs(sheet: SpritesheetAssetConfig | undefined, animName: string): number {
    const anim = sheet?.animations?.[animName];
    if (!anim?.hitFrame || anim.frameRate <= 0) return 0;
    return Math.round((anim.hitFrame / anim.frameRate) * 1000);
}

/** Plays a one-shot VFX sheet. Returns false when the sheet is absent so callers can fall back. */
export function playVfxSheet(
    scene: Scene,
    layer: GameObjects.Container,
    config: GameConfig,
    key: string,
    x: number,
    y: number,
    opts: { scale?: number; flipX?: boolean; angle?: number } = {}
): boolean {
    const animKey = `${key}:play`;
    if (!key || !scene.textures.exists(key) || !scene.anims.exists(animKey)) return false;
    const displayScale = config.assets.spritesheets[key]?.displayScale ?? 2;
    const fx = scene.add
        .sprite(x, y, key, 0)
        .setScale(displayScale * (opts.scale ?? 1))
        .setFlipX(Boolean(opts.flipX))
        .setAngle(opts.angle ?? 0);
    layer.add(fx);
    fx.once('animationcomplete', () => fx.destroy());
    fx.play(animKey);
    return true;
}

export function createEntityDisplay(
    scene: Scene,
    x: number,
    y: number,
    textureKey: string,
    width: number,
    height: number,
    playIdle = true
): GameObjects.Sprite {
    const tex = scene.textures.exists(textureKey) ? scene.textures.get(textureKey) : null;
    const initialFrame = tex && tex.has('0') ? 0 : undefined;
    const sprite = scene.add.sprite(x, y, textureKey, initialFrame);
    fitInBox(sprite, width, height);
    const idleAnim = `${textureKey}:idle`;
    if (playIdle && scene.anims.exists(idleAnim)) {
        sprite.play(idleAnim);
    }
    return sprite;
}

/**
 * Small still-life of a fighter inside a square box. Native battle sheets keep a wide margin
 * around the figure for swings, so they are scaled past the box to make the figure itself fill it.
 */
export function createUnitPortrait(
    scene: Scene,
    x: number,
    y: number,
    textureKey: string,
    size: number,
    config: GameConfig,
    playIdle = true
): GameObjects.Sprite {
    const sheet = config.assets.spritesheets[textureKey];
    // Drawn fallback art has its own frame size and already fills its box
    const isNative = scene.textures.exists(textureKey) && scene.textures.get(textureKey).get(0)?.width === sheet?.frameWidth;
    if (!isNative || !sheet?.displayScale || !sheet.anchorY) {
        return createEntityDisplay(scene, x, y, textureKey, size, size, playIdle);
    }
    const sprite = createEntityDisplay(scene, x, y + size * 0.5, textureKey, size * 2.2, size * 2.2, playIdle);
    return sprite.setOrigin(0.5, sheet.anchorY);
}

/** How to call off the return to idle of a clip that is still playing. */
const pendingIdle = new WeakMap<GameObjects.Sprite, () => void>();

export function playEntityAnim(
    scene: Scene,
    sprite: GameObjects.Sprite,
    textureKey: string,
    animName: string
): void {
    let targetAnim = `${textureKey}:${animName}`;
    if (!scene.anims.exists(targetAnim) && animName === 'dead') {
        targetAnim = `${textureKey}:ko`;
    }
    if (!scene.anims.exists(targetAnim)) return;

    pendingIdle.get(sprite)?.();
    pendingIdle.delete(sprite);
    sprite.play(targetAnim);
    const isTerminal = animName === 'dead' || animName === 'ko';
    const idleAnim = `${textureKey}:idle`;
    if (!isTerminal && animName !== 'idle' && scene.anims.exists(idleAnim)) {
        const done = `animationcomplete-${targetAnim}`;
        const backToIdle = () => {
            pendingIdle.delete(sprite);
            if (sprite.scene) sprite.play(idleAnim);
        };
        sprite.once(done, backToIdle);
        pendingIdle.set(sprite, () => sprite.off(done, backToIdle));
    }
}
