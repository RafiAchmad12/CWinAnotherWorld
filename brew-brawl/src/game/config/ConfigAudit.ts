import type { GameConfig } from '../types/config';

interface AuditIssue {
    level: 'error' | 'warn';
    message: string;
}

const rec = (v: unknown): Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(rec) : []);

/** Finds broken links between components. The loader already repairs them at runtime; this explains them. */
export function auditConfig(raw: Record<string, unknown>, cfg: GameConfig): AuditIssue[] {
    const issues: AuditIssue[] = [];
    const add = (level: AuditIssue['level'], message: string) => issues.push({ level, message });
    const cardIds = new Set(cfg.cards.map((c) => c.id));
    const enemyIds = new Set(cfg.enemies.map((e) => e.id));

    for (const [name, items] of [['Kartu', list(raw.cards)], ['Monster', list(raw.enemies)], ['Level', list(raw.tasks)]] as const) {
        const seen = new Set<unknown>();
        for (const item of items) {
            if (item.id !== undefined && seen.has(item.id)) add('error', `${name}: ID "${String(item.id)}" dipakai dua kali.`);
            seen.add(item.id);
        }
    }
    const deck = rec(raw.hero).startingDeck;
    if (Array.isArray(deck)) {
        const missing = new Set(deck.filter((id) => typeof id === 'string' && !cardIds.has(id)));
        missing.forEach((id) => add('error', `Dek awal memuat kartu "${String(id)}" yang tidak ada. Kartu ini dilewati.`));
    }
    list(raw.tasks).forEach((task, i) => {
        const waves = list(task.waves);
        const used = waves.length > 0 ? waves.map((w) => w.enemyId ?? task.enemyId) : [task.enemyId];
        for (const id of used) {
            if (typeof id === 'string' && !enemyIds.has(id)) {
                add('error', `Level ${i + 1}: monster "${id}" tidak ada, diganti ${cfg.enemies[0].name}.`);
            }
        }
    });

    // Play the unlock rules forward: whatever never opens is a dead end
    const done = new Set<string>();
    for (let moved = true; moved; ) {
        moved = false;
        cfg.tasks.forEach((task, i) => {
            if (done.has(task.id)) return;
            const rule = task.unlockRule;
            const open =
                rule.type === 'NONE' ||
                (rule.type === 'PREVIOUS_TASK' && (i === 0 || done.has(cfg.tasks[i - 1].id))) ||
                (rule.type === 'TASKS_COMPLETED' &&
                    (rule.requiredTaskIds?.length
                        ? rule.requiredTaskIds.every((id) => done.has(id))
                        : done.size >= (rule.minCompletedCount ?? 0)));
            if (open) {
                done.add(task.id);
                moved = true;
            }
        });
    }
    cfg.tasks.forEach((task, i) => {
        if (!done.has(task.id)) add('error', `Level ${i + 1} (${task.menuName}) tidak akan pernah terbuka. Periksa syarat bukanya.`);
    });

    const known = (key: string) => Boolean(cfg.assets.images[key] || cfg.assets.spritesheets[key]?.url);
    const need: Array<[string, string]> = [
        [`Hero ${cfg.hero.name}`, cfg.hero.spriteKey],
        ...cfg.enemies.map((e): [string, string] => [`Monster ${e.name}`, e.spriteKey]),
        ...cfg.cards.map((c): [string, string] => [`Kartu ${c.name}`, c.iconKey]),
        ...cfg.tasks.map((t, i): [string, string] => [`Level ${i + 1}`, t.menuIconKey]),
        ...cfg.tasks.flatMap((t, i) => Object.values(t.mapOverride ?? {}).map((k): [string, string] => [`Peta level ${i + 1}`, k])),
        ...cfg.ui.decorations.filter((d) => d.kind === 'image').map((d): [string, string] => ['Hiasan', d.textureKey]),
        ...Object.values(cfg.ui.stageMap.assets).map((k): [string, string] => ['Peta tangga', k])
    ];
    for (const [who, key] of need) {
        if (!key) add('warn', `${who}: belum punya gambar.`);
        else if (!known(key)) add('warn', `${who}: gambar "${key}" belum terdaftar, memakai gambar cadangan.`);
    }

    for (const [key, sheet] of Object.entries(cfg.assets.spritesheets)) {
        if (sheet.packed === undefined) continue;
        const frames = sheet.packed.split('|').length - 1;
        const last = Math.max(0, ...Object.values(sheet.animations ?? {}).map((a) => a.end));
        if (!/^\d+x\d+(\|\d+(,\d+){5})+$/.test(sheet.packed)) {
            add('warn', `Gambar "${key}": isi "packed" rusak. Jalankan npm run assets.`);
        } else if (last >= frames) {
            add('warn', `Gambar "${key}": animasi memakai frame ${last}, padahal hanya ada ${frames} frame.`);
        }
    }

    const { music, audio } = cfg.assets;
    const { titleBgm, boardBgm, battleBgm, resultBgm } = cfg.ui.sceneAssets;
    const tunes: Array<[string, string | undefined]> = [
        ['Layar judul', titleBgm], ['Peta level', boardBgm], ['Pertarungan', battleBgm], ['Struk', resultBgm],
        ...cfg.tasks.map((t, i): [string, string | undefined] => [`Level ${i + 1}`, t.stageOverride?.bgmKey])
    ];
    for (const [who, key] of tunes) {
        if (key && !music[key] && !audio[key]) add('warn', `${who}: musik "${key}" belum terdaftar, memakai musik cadangan.`);
    }
    const story = cfg.ui.loadingStory;
    if (story.enabled) {
        const clips = cfg.assets.spritesheets[story.sheetKey]?.animations;
        if (!clips || story.beats.length === 0) add('warn', 'Cerita loading: belum lengkap, memakai bar loading biasa.');
        story.beats.forEach((beat, i) => {
            if (clips && !clips[beat.clip]) add('warn', `Cerita loading, adegan ${i + 1}: animasi "${beat.clip}" tidak ada.`);
            if (beat.sfx && !audio[beat.sfx]) add('warn', `Cerita loading, adegan ${i + 1}: suara "${beat.sfx}" belum terdaftar.`);
        });
    }
    return issues;
}
