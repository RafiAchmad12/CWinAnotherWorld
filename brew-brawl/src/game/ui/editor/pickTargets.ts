import { COMPONENT_SLOTS, SCENE_FIELDS, SLOT_SCENE_KEYS, type ConfigField, type SlotDef, type SlotScene } from '../../config/componentSlots';
import { battleMusicKey } from '../../systems/MusicDirector';
import type { GameConfig } from '../../types/config';

/** Where the editor should go for something pressed in the preview. */
export type PickTarget =
    | { kind: 'hero'; label: string }
    | { kind: 'card' | 'enemy' | 'task'; index: number; label: string }
    | { kind: 'fields'; label: string; fields: ConfigField[]; slot?: SlotDef };

export function resolvePick(ref: string, cfg: GameConfig): PickTarget | null {
    const split = ref.indexOf(':');
    const kind = ref.slice(0, split);
    const id = ref.slice(split + 1);

    if (kind === 'hero') return { kind, label: cfg.hero.name };
    if (kind === 'card' || kind === 'enemy' || kind === 'task') {
        const list = kind === 'card' ? cfg.cards : kind === 'enemy' ? cfg.enemies : cfg.tasks;
        const index = list.findIndex((item) => item.id === id);
        if (index < 0) return null;
        const label = kind === 'task' ? `Level ${index + 1}: ${cfg.tasks[index].menuName}` : kind === 'card' ? cfg.cards[index].name : cfg.enemies[index].name;
        return { kind, index, label };
    }
    if (kind === 'slot') {
        const slot = COMPONENT_SLOTS.find((s) => s.id === id);
        return slot ? { kind: 'fields', label: slot.label, fields: slot.fields ?? [], slot } : null;
    }
    if (kind === 'deco') {
        const index = cfg.ui.decorations.findIndex((d) => d.id === id);
        return index < 0 ? null : { kind: 'fields', label: `Hiasan: ${id}`, fields: [[`ui.decorations.${index}`, 'Hiasan ini']] };
    }
    if (kind === 'stage') {
        const index = cfg.tasks.findIndex((t) => t.id === id);
        if (index < 0) return null;
        const tune = battleMusicKey(cfg, cfg.tasks[index]);
        return {
            kind: 'fields',
            label: `Arena: ${cfg.tasks[index].menuName}`,
            fields: [
                [`tasks.${index}.stageOverride`, 'Latar, suasana, dan musik arena ini'],
                ...(cfg.assets.music[tune] ? [[`assets.music.${tune}`, 'Musik yang diputar'] as ConfigField] : []),
                ...SCENE_FIELDS.battle
            ]
        };
    }
    if (kind === 'scene') {
        const scene = (Object.keys(SLOT_SCENE_KEYS) as SlotScene[]).find((s) => SLOT_SCENE_KEYS[s] === id);
        return scene ? { kind: 'fields', label: 'Latar & Musik Layar', fields: SCENE_FIELDS[scene] } : null;
    }
    return null;
}
