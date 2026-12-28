import { GameObjects, type Scene } from 'phaser';
import { COMPONENT_SLOTS, type SlotScene } from '../config/componentSlots';
import { hexToNumber } from '../config/ConfigLoader';
import type { GameConfig } from '../types/config';
import { tagComponent } from './StudioPick';
import { resolveFontFamily } from './ThemedUI';

const REQUIRED = new Set(COMPONENT_SLOTS.filter((s) => s.required).map((s) => s.id));

/**
 * Applies the config override of one component. Without an override nothing is touched, so the
 * default layout stays exactly as the scene drew it. With one, the objects move into a wrapper:
 * their own tweens and updates keep working because their local coordinates never change.
 */
export function applySlot(
    scene: Scene,
    config: GameConfig,
    id: string,
    objects: GameObjects.GameObject[],
    parent?: GameObjects.Container
): GameObjects.Container | undefined {
    tagComponent(`slot:${id}`, ...objects);
    const slot = config.ui.slots[id];
    if (!slot || objects.length === 0) return undefined;
    const visible = slot.visible || REQUIRED.has(id);
    if (visible && slot.x === 0 && slot.y === 0 && slot.scale === 1) return undefined;

    const depthOf = (o: GameObjects.GameObject) => (o as GameObjects.Image).depth ?? 0;
    // Array.sort is stable, so objects on the same depth keep their creation order
    const ordered = parent ? objects : [...objects].sort((a, b) => depthOf(a) - depthOf(b));
    const at = parent ? parent.getIndex(ordered[0]) : 0;
    const depth = Math.max(...ordered.map(depthOf));
    const wrap = scene.add.container(0, 0);
    wrap.add(ordered);
    const b = wrap.getBounds();
    const inner = parent ? { x: 0, y: (ordered[0] as GameObjects.Image).y ?? 0 } : { x: b.centerX, y: b.centerY };
    wrap.setPosition(slot.x + inner.x * (1 - slot.scale), slot.y + inner.y * (1 - slot.scale));
    wrap.setScale(slot.scale).setVisible(visible);
    if (parent) parent.addAt(wrap, Math.max(0, Math.min(at, parent.length)));
    else wrap.setDepth(depth);
    return wrap;
}

/** Groups whatever was added to the scene (or container) since the previous call into one slot. */
export function trackSlots(scene: Scene, config: GameConfig, parent?: GameObjects.Container) {
    const list = () => (parent ? parent.list : scene.children.list);
    let seen = new Set<GameObjects.GameObject>(list());
    return {
        skip(): void {
            seen = new Set(list());
        },
        take(id: string): void {
            applySlot(scene, config, id, list().filter((o) => !seen.has(o)), parent);
            seen = new Set(list());
        }
    };
}

/** Free pictures and texts from `ui.decorations`, drawn on top of the scene they name. */
export function addDecorations(scene: Scene, config: GameConfig, where: SlotScene): void {
    for (const d of config.ui.decorations) {
        if (d.scene !== where) continue;
        let node: GameObjects.Sprite | GameObjects.Text;
        if (d.kind === 'text') {
            if (!d.text) continue;
            node = scene.add.text(d.x, d.y, d.text, {
                fontFamily: resolveFontFamily(config),
                fontSize: `${d.fontSize}px`,
                fontStyle: 'bold',
                color: d.color,
                stroke: config.theme.palette.ink,
                strokeThickness: 5,
                align: 'center'
            });
        } else {
            if (!d.textureKey || !scene.textures.exists(d.textureKey)) continue;
            const sprite = scene.add.sprite(d.x, d.y, d.textureKey);
            if (scene.anims.exists(`${d.textureKey}:idle`)) sprite.play(`${d.textureKey}:idle`);
            if (d.tint) sprite.setTint(hexToNumber(d.tint));
            node = sprite;
        }
        tagComponent(`deco:${d.id}`, node);
        node.setOrigin(0.5).setScale(d.scale).setAngle(d.angle).setAlpha(d.alpha).setDepth(d.depth);
    }
}
