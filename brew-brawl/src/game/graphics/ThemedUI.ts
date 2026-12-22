import { GameObjects, Geom, Scene } from 'phaser';
import type { GameConfig, UiComponentConfig } from '../types/config';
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

export function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function fadeInScene(scene: Scene, config: GameConfig, duration = 140): void {
    const bg = hexToNumber(config.render.backgroundColor, 0x231917);
    const r = (bg >> 16) & 0xff;
    const g = (bg >> 8) & 0xff;
    const b = bg & 0xff;
    const effectiveMs = prefersReducedMotion() ? Math.min(80, duration) : duration;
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
}

export function createNineSliceButton(opts: NineSliceButtonOptions): ThemedButtonHandle {
    const { scene, x, y, width, height, component, label, fontFamily, onClick } = opts;
    const ns = component.nineSlice;
    const states = component.states;

    const container = scene.add.container(x, y);
    const bg = scene.add
        .nineslice(0, 0, component.textureKey, undefined, width, height, ns.left, ns.right, ns.top, ns.bottom)
        .setOrigin(0.5);

    const idleTint = hexToNumber(states.idleTint, 0xffffff);
    const hoverTint = hexToNumber(states.hoverTint, idleTint);
    const pressedTint = hexToNumber(states.pressedTint, 0xd9d9d9);
    let activeBaseTint: number | null = null;
    let enabled = true;
    let isPressed = false;

    bg.setTint(idleTint);

    const labelText = scene.add
        .text(opts.iconKey ? 14 : 0, 0, label, {
            fontFamily,
            fontSize: `${opts.fontSize ?? component.fontSize}px`,
            fontStyle: 'bold',
            color: component.textColor,
            align: 'center',
            stroke: component.strokeColor,
            strokeThickness: component.strokeThickness
        })
        .setOrigin(0.5);

    container.add([bg, labelText]);

    let icon: GameObjects.Image | undefined;
    if (opts.iconKey && scene.textures.exists(opts.iconKey)) {
        const iconSize = opts.iconSize ?? 22;
        icon = scene.add.image(-width * 0.28, 0, opts.iconKey).setDisplaySize(iconSize, iconSize);
        container.add(icon);
        labelText.setX(iconSize * 0.55);
    }

    container.setSize(width, height);
    setInteractiveWithMinHitArea(container, width, height);

    const resetVisual = () => {
        isPressed = false;
        container.setScale(1);
        container.setY(y);
        bg.setTint(activeBaseTint ?? idleTint);
    };

    container.on('pointerover', (pointer: Phaser.Input.Pointer) => {
        if (!enabled || pointer.wasTouch) return;
        container.setY(y - 2);
        bg.setTint(activeBaseTint ?? hoverTint);
    });

    container.on('pointerout', () => {
        if (!enabled) return;
        resetVisual();
    });

    container.on('pointerdown', () => {
        if (!enabled) return;
        isPressed = true;
        container.setScale(states.pressedScale);
        container.setY(y + 4);
        bg.setTint(pressedTint);
    });

    container.on('pointerup', () => {
        if (!enabled) return;
        const shouldFire = isPressed;
        resetVisual();
        if (shouldFire) {
            onClick();
        }
    });

    return {
        container,
        bg,
        labelText,
        icon,
        setEnabled(next: boolean) {
            enabled = next;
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
            bg.setTint(activeBaseTint);
        },
        clearTintColor() {
            activeBaseTint = null;
            bg.setTint(idleTint);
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

export function createPixelSceneBackdrop(
    scene: Scene,
    key: string,
    config: GameConfig,
    overrideColors?: { top?: string; bottom?: string; floor?: string }
): GameObjects.GameObject {
    const w = scene.scale.width || config.render.logicalWidth;
    const h = scene.scale.height || config.render.logicalHeight;
    const hasOverride = Boolean(overrideColors?.top || overrideColors?.bottom || overrideColors?.floor);

    const p = config.theme.palette;
    const g = scene.add.graphics();
    const top = hexToNumber(overrideColors?.top ?? p.bgStageTop);
    const bot = hexToNumber(overrideColors?.bottom ?? p.bgStageBottom);
    const floor = hexToNumber(overrideColors?.floor ?? p.bgFloor);
    const ink = hexToNumber(p.ink);

    g.fillGradientStyle(top, top, bot, bot, 1);
    g.fillRect(0, 0, w, h);
    g.fillStyle(floor, 1);
    g.fillRect(0, Math.round(h * 0.72), w, Math.round(h * 0.28));
    g.fillStyle(ink, 1);
    g.fillRect(0, Math.round(h * 0.72), w, 6);

    if (!hasOverride && scene.textures.exists(key)) {
        const img = scene.add.image(w / 2, h / 2, key);
        const texW = Math.max(1, img.width);
        const texH = Math.max(1, img.height);
        const coverScale = Math.max(w / texW, h / texH);
        img.setDisplaySize(Math.round(texW * coverScale), Math.round(texH * coverScale));
        return img;
    }

    return g;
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
    const sprite = scene.add.sprite(x, y, textureKey, initialFrame).setDisplaySize(width, height);
    const idleAnim = `${textureKey}:idle`;
    if (playIdle && scene.anims.exists(idleAnim)) {
        sprite.play(idleAnim);
    }
    return sprite;
}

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

    sprite.play(targetAnim);
    const isTerminal = animName === 'dead' || animName === 'ko';
    const idleAnim = `${textureKey}:idle`;
    if (!isTerminal && animName !== 'idle' && scene.anims.exists(idleAnim)) {
        sprite.once(`animationcomplete-${targetAnim}`, () => {
            if (sprite.scene) {
                sprite.play(idleAnim);
            }
        });
    }
}
