import type { GameConfig, MusicTrackConfig, TaskDef } from '../types/config';

/** The tune behind a key: layered music, or a single file listed with the sounds. */
export function musicTrack(config: GameConfig, key: string): MusicTrackConfig | undefined {
    const track = config.assets.music[key];
    if (track) return track;
    const url = config.assets.audio[key];
    return url ? { places: [], gain: 1, loopStart: 0, loopSec: 0, layers: [{ url, heat: 0 }] } : undefined;
}

/** Keys used as music. Their files are fetched when the tune starts, never kept with the effects. */
export function musicKeys(config: GameConfig): Set<string> {
    const { titleBgm, boardBgm, battleBgm, resultBgm } = config.ui.sceneAssets;
    const own = config.tasks.flatMap((t) => t.stageOverride?.bgmKey ?? []);
    return new Set([titleBgm, boardBgm, battleBgm, resultBgm, ...own]);
}

/** The tune for a level: its own choice, else the one written for that place, else the shared battle tune. */
export function battleMusicKey(config: GameConfig, task: TaskDef): string {
    if (task.stageOverride?.bgmKey) return task.stageOverride.bgmKey;
    const place = task.stageOverride?.bgKey ?? config.ui.sceneAssets.battleBg;
    const match = Object.entries(config.assets.music).find(([, track]) => track.places.includes(place));
    return match ? match[0] : config.ui.sceneAssets.battleBgm;
}

/**
 * How fierce the music should be, 0 to 1. Harder and deeper levels start hotter;
 * later waves and a fighter close to falling push it further.
 */
export function musicHeat(
    config: GameConfig,
    task: TaskDef,
    fight?: { wave: number; waves: number; lowestHpRatio: number }
): number {
    const h = config.audioSettings.heat;
    if (!h.enabled) return 1;
    const floors = config.tasks.length;
    const depth = floors > 1 ? Math.max(0, config.tasks.findIndex((t) => t.id === task.id)) / (floors - 1) : 0;
    let heat = h.base + (task.difficulty - 1) * h.perDifficulty + depth * h.depth;
    if (fight) {
        if (fight.waves > 1) heat += (h.lastWave * fight.wave) / (fight.waves - 1);
        if (fight.lowestHpRatio <= h.dangerHpRatio) heat += h.danger;
    }
    return Math.max(0, Math.min(1, heat));
}
