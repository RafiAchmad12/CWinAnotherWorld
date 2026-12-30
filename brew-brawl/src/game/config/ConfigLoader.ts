import type {
    AssetsConfig,
    AudioSettingsConfig,
    CardDef,
    CardEffect,
    CardEffectType,
    DefeatRankDef,
    EnemyDef,
    EnemyIntent,
    EnemyIntentType,
    GameConfig,
    HeroDef,
    HostActionPlacement,
    HostActionsConfig,
    LevelWave,
    MetaConfig,
    LoadingStoryConfig,
    MusicHeatConfig,
    MusicTrackConfig,
    PresetDescriptor,
    ReceiptRankDef,
    RenderConfig,
    ResolvedConfigBundle,
    RulesConfig,
    StageAmbientFxType,
    TaskDef,
    ThemePalette,
    ThemeTypography,
    UiComponentConfig,
    UiComponentsMap,
    UiCopy,
    UiIconsMap,
    UiLayoutConfig,
    ComponentSlotConfig,
    DecorationDef,
    MapPoint,
    SceneAssetsConfig,
    StageMapAssets,
    StageMapConfig,
    TutorialVisual,
    UiVfxMap,
    UnlockRule
} from '../types/config';

export const MASTER_CONFIG_URL = './gameconfig/masterconfig.json';
export const SAVED_CONFIG_STORAGE_KEY = 'brew_brawl_saved_config_v1';

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const FORBIDDEN_MERGE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeAssetUrl(rawUrl: string): string {
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    const lower = trimmed.toLowerCase();
    if (
        lower.startsWith('javascript:') ||
        lower.startsWith('vbscript:') ||
        lower.startsWith('file:') ||
        lower.startsWith('data:text/html') ||
        lower.startsWith('data:image/svg+xml')
    ) {
        return '';
    }
    if (lower.startsWith('data:')) {
        return /^data:(image\/(png|jpeg|jpg|webp|gif)|audio\/|font\/|application\/(font|octet-stream))/i.test(trimmed)
            ? trimmed
            : '';
    }
    if (
        trimmed.startsWith('blob:') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('http://') ||
        trimmed.startsWith('./') ||
        (trimmed.startsWith('/') && !trimmed.startsWith('//'))
    ) {
        return trimmed;
    }
    return /^[a-z0-9_.\-/]+$/i.test(trimmed) ? trimmed : '';
}

function sanitizeConfigUrl(rawUrl: string | null): string {
    if (!rawUrl) return MASTER_CONFIG_URL;
    const trimmed = rawUrl.trim();
    if (!trimmed) return MASTER_CONFIG_URL;
    const lower = trimmed.toLowerCase();
    if (
        lower.startsWith('javascript:') ||
        lower.startsWith('vbscript:') ||
        lower.startsWith('data:') ||
        lower.startsWith('file:') ||
        trimmed.startsWith('//')
    ) {
        return MASTER_CONFIG_URL;
    }
    if (trimmed.startsWith('./') || (trimmed.startsWith('/') && !trimmed.startsWith('//'))) {
        return trimmed;
    }
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:') return parsed.toString();
        if (
            parsed.protocol === 'http:' &&
            (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
        ) {
            return parsed.toString();
        }
    } catch {
        // Fall back to safe master config
    }
    return MASTER_CONFIG_URL;
}

function deepMergeObjects(base: Record<string, unknown>, override: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = { ...base };
    for (const [key, val] of Object.entries(override)) {
        if (FORBIDDEN_MERGE_KEYS.has(key)) continue;
        const prev = out[key];
        if (isRecord(prev) && isRecord(val)) {
            out[key] = deepMergeObjects(prev, val);
        } else {
            out[key] = val;
        }
    }
    return out;
}

export function isMasterConfig(raw: unknown): raw is Record<string, unknown> {
    return isRecord(raw) && isRecord(raw.presets) && Object.keys(raw.presets).length > 0;
}

function asString(value: unknown, fallback: string): string {
    return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

function asRecord(value: unknown): Record<string, unknown> {
    return isRecord(value) ? value : {};
}

export function hexToNumber(hex: string, fallback = 0xffffff): number {
    if (!hex) return fallback;
    const cleaned = hex.trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
        return fallback;
    }
    return parseInt(cleaned, 16);
}

export function formatCopy(template: string, vars: Record<string, string | number>): string {
    let result = template;
    for (const [key, val] of Object.entries(vars)) {
        result = result.split(`{${key}}`).join(String(val));
    }
    return result;
}

function normalizePalette(rawPalette: Record<string, unknown>): ThemePalette {
    const primary = asString(rawPalette.primary, '#D97736');
    const secondary = asString(rawPalette.secondary, '#F4E4C8');
    const accent = asString(rawPalette.accent, '#F2B705');
    const bgDark = asString(rawPalette.bgDark, '#231917');
    const bgStage = asString(rawPalette.bgStage, '#3B2823');
    const panelBg = asString(rawPalette.panelBg, '#FFF8EC');
    const panelBorder = asString(rawPalette.panelBorder, '#3E2723');
    const textPrimary = asString(rawPalette.textPrimary, '#2B1B17');
    const textLight = asString(rawPalette.textLight, '#FFF8EC');
    const hpBar = asString(rawPalette.hpBar, '#E05246');
    const cardUtility = asString(rawPalette.cardUtility, '#49A078');
    const shieldBar = asString(rawPalette.shieldBar, '#3B82C4');

    return {
        primary,
        primaryDark: asString(rawPalette.primaryDark, panelBorder),
        secondary,
        accent,
        bgDark,
        bgStage,
        bgStageTop: asString(rawPalette.bgStageTop, bgStage),
        bgStageBottom: asString(rawPalette.bgStageBottom, primary),
        bgFloor: asString(rawPalette.bgFloor, bgDark),
        panelBg,
        panelBorder,
        ink: asString(rawPalette.ink, bgDark),
        textPrimary,
        textMuted: asString(rawPalette.textMuted, panelBorder),
        textLight,
        cardAttack: asString(rawPalette.cardAttack, hpBar),
        cardDefend: asString(rawPalette.cardDefend, shieldBar),
        cardUtility,
        cardBuff: asString(rawPalette.cardBuff, accent),
        hpBar,
        hpBarHero: asString(rawPalette.hpBarHero, cardUtility),
        hpBarEnemy: asString(rawPalette.hpBarEnemy, hpBar),
        shieldBar,
        energyOrb: asString(rawPalette.energyOrb, accent),
        success: asString(rawPalette.success, cardUtility),
        danger: asString(rawPalette.danger, hpBar),
        receiptBg: asString(rawPalette.receiptBg, panelBg),
        ticketDoneTint: asString(rawPalette.ticketDoneTint, '#E8F5E9'),
        ticketLockedTint: asString(rawPalette.ticketLockedTint, '#D0CBC6')
    };
}

function normalizeUiComponent(
    rawComp: unknown,
    defaultTextureKey: string,
    defaultSlice: number,
    defaultTextColor: string,
    defaultStrokeColor: string,
    defaultStrokeThickness: number,
    defaultFontSize: number
): UiComponentConfig {
    const rec = asRecord(rawComp);
    const ns = asRecord(rec.nineSlice);
    const st = asRecord(rec.states);
    return {
        textureKey: asString(rec.textureKey, defaultTextureKey),
        nineSlice: {
            left: asNumber(ns.left, defaultSlice),
            right: asNumber(ns.right, defaultSlice),
            top: asNumber(ns.top, defaultSlice),
            bottom: asNumber(ns.bottom, defaultSlice)
        },
        textColor: asString(rec.textColor, defaultTextColor),
        strokeColor: asString(rec.strokeColor, defaultStrokeColor),
        strokeThickness: asNumber(rec.strokeThickness, defaultStrokeThickness),
        readyBgTint: typeof rec.readyBgTint === 'string' ? rec.readyBgTint : undefined,
        fontSize: asNumber(rec.fontSize, defaultFontSize),
        states: {
            idleTint: asString(st.idleTint, '#FFFFFF'),
            hoverTint: asString(st.hoverTint, '#FFFFFF'),
            pressedTint: asString(st.pressedTint, '#D9D9D9'),
            pressedScale: asNumber(st.pressedScale, 0.94),
            idleScale: asNumber(st.idleScale, 1.0),
            hoverScale: asNumber(st.hoverScale, 1.04),
            disabledAlpha: asNumber(st.disabledAlpha, 0.45)
        }
    };
}

function normalizeUiComponents(rawComps: Record<string, unknown>, palette: ThemePalette): UiComponentsMap {
    const rawCardSheet = asRecord(rawComps.cardSheet);
    const rawCategoryFrames = asRecord(rawCardSheet.categoryFrames);
    return {
        primaryButton: normalizeUiComponent(rawComps.primaryButton, 'ui_btn_primary', 16, palette.textLight, palette.ink, 4, 22),
        secondaryButton: normalizeUiComponent(rawComps.secondaryButton, 'ui_btn_secondary', 16, palette.textPrimary, palette.ink, 0, 18),
        endTurnButton: normalizeUiComponent(rawComps.endTurnButton, 'ui_btn_endturn', 14, palette.textLight, palette.ink, 4, 16),
        hudButton: normalizeUiComponent(rawComps.hudButton, 'ui_btn_hud', 10, palette.textPrimary, palette.ink, 0, 18),
        panel: normalizeUiComponent(rawComps.panel, 'ui_panel', 20, palette.textPrimary, palette.ink, 0, 16),
        cardFrame: normalizeUiComponent(rawComps.cardFrame, 'ui_card_frame', 12, palette.textPrimary, palette.ink, 0, 14),
        cardSheet: {
            enabled: asBoolean(rawCardSheet.enabled, true),
            bakedLayout: asBoolean(rawCardSheet.bakedLayout, false),
            textureKey: asString(rawCardSheet.textureKey, 'ui_card_sheet'),
            cellWidth: Math.max(16, asNumber(rawCardSheet.cellWidth, 71)),
            cellHeight: Math.max(16, asNumber(rawCardSheet.cellHeight, 95)),
            cols: Math.max(1, asNumber(rawCardSheet.cols, 4)),
            rows: Math.max(1, asNumber(rawCardSheet.rows, 2)),
            categoryFrames: {
                ATTACK: Math.max(0, asNumber(rawCategoryFrames.ATTACK, 1)),
                DEFEND: Math.max(0, asNumber(rawCategoryFrames.DEFEND, 0)),
                UTILITY: Math.max(0, asNumber(rawCategoryFrames.UTILITY, 3)),
                BUFF: Math.max(0, asNumber(rawCategoryFrames.BUFF, 6))
            }
        },
        receiptPaper: normalizeUiComponent(rawComps.receiptPaper, 'ui_receipt_paper', 18, palette.textPrimary, palette.ink, 0, 15)
    };
}

function normalizeUiIcons(rawIcons: Record<string, unknown>): UiIconsMap {
    return {
        energy: asString(rawIcons.energy, 'icon_energy'),
        energyEmpty: asString(rawIcons.energyEmpty, asString(rawIcons.energy, 'icon_energy')),
        shield: asString(rawIcons.shield, 'icon_shield'),
        buff: asString(rawIcons.buff, 'icon_buff'),
        soundOn: asString(rawIcons.soundOn, 'icon_sound_on'),
        soundOff: asString(rawIcons.soundOff, 'icon_sound_off'),
        back: asString(rawIcons.back, 'icon_back'),
        install: asString(rawIcons.install, 'icon_install'),
        starFilled: asString(rawIcons.starFilled, 'icon_star_filled'),
        starEmpty: asString(rawIcons.starEmpty, 'icon_star_empty'),
        difficultyFilled: asString(rawIcons.difficultyFilled, asString(rawIcons.starFilled, 'icon_star_filled')),
        difficultyEmpty: asString(rawIcons.difficultyEmpty, asString(rawIcons.starEmpty, 'icon_star_empty')),
        check: asString(rawIcons.check, 'icon_check'),
        intentAttack: asString(rawIcons.intentAttack, 'intent_attack'),
        intentHeavy: asString(rawIcons.intentHeavy, 'intent_heavy'),
        intentBlock: asString(rawIcons.intentBlock, 'intent_block')
    };
}

function normalizeUiVfx(rawVfx: Record<string, unknown>): UiVfxMap {
    return {
        slash: asString(rawVfx.slash, ''),
        impact: asString(rawVfx.impact, ''),
        steam: asString(rawVfx.steam, ''),
        shield: asString(rawVfx.shield, ''),
        heal: asString(rawVfx.heal, ''),
        buff: asString(rawVfx.buff, ''),
        heavy: asString(rawVfx.heavy, ''),
        charge: asString(rawVfx.charge, '')
    };
}

const MAP_ASSET_KEYS = ['door', 'floor', 'stairs', 'lampOn', 'lampOff'] as const;

function normalizeMapOverride(raw: Record<string, unknown>): Partial<StageMapAssets> | undefined {
    const out: Partial<StageMapAssets> = {};
    for (const key of MAP_ASSET_KEYS) {
        const value = asString(raw[key], '');
        if (value) out[key] = value;
    }
    return Object.keys(out).length > 0 ? out : undefined;
}

function asPoint(raw: unknown, x: number, y: number): MapPoint {
    const rec = asRecord(raw);
    return { x: asNumber(rec.x, x), y: asNumber(rec.y, y) };
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Accepts `{ assets, geometry }` and the older flat form that only listed texture keys. */
function normalizeStageMap(raw: Record<string, unknown>): StageMapConfig {
    const g = asRecord(raw.geometry);
    const lamps = Array.isArray(g.lamps)
        ? g.lamps.slice(0, 12).map((l) => asPoint(l, 0, 0))
        : [asPoint(null, 37, 20), asPoint(null, 45, 16), asPoint(null, 53, 12)];
    return {
        assets: normalizeStageMapAssets(isRecord(raw.assets) ? raw.assets : raw),
        geometry: {
            texelScale: clamp(asNumber(g.texelScale, 4), 1, 12),
            width: clamp(asNumber(g.width, 180), 20, 720),
            pitch: clamp(asNumber(g.pitch, 44), 8, 640),
            door: asPoint(g.door, 8, 11),
            stairs: asPoint(g.stairs, 60, 47),
            lamps,
            landing: asPoint(g.landing, 58, 53),
            doorstep: asPoint(g.doorstep, 30, 60),
            stairTop: asPoint(g.stairTop, 74, 55),
            label: asPoint(g.label, 4, 84),
            heroScale: clamp(asNumber(g.heroScale, 3), 0.25, 12),
            headerHeight: clamp(asNumber(g.headerHeight, 128), 96, 400),
            panelHeight: clamp(asNumber(g.panelHeight, 268), 240, 600),
            enterZoom: clamp(asNumber(g.enterZoom, 3.4), 1, 8),
            depthDarken: clamp(asNumber(g.depthDarken, 0.45), 0, 1)
        }
    };
}

function normalizeSlots(raw: Record<string, unknown>): Record<string, ComponentSlotConfig> {
    const out: Record<string, ComponentSlotConfig> = {};
    for (const [id, value] of Object.entries(raw)) {
        if (FORBIDDEN_MERGE_KEYS.has(id)) continue;
        const rec = asRecord(value);
        out[id] = {
            visible: asBoolean(rec.visible, true),
            x: clamp(asNumber(rec.x, 0), -720, 720),
            y: clamp(asNumber(rec.y, 0), -1280, 1280),
            scale: clamp(asNumber(rec.scale, 1), 0.3, 3)
        };
    }
    return out;
}

function normalizeDecorations(raw: unknown, palette: ThemePalette): DecorationDef[] {
    if (!Array.isArray(raw)) return [];
    return raw.map((item, idx) => {
        const rec = asRecord(item);
        const scene = asString(rec.scene, 'title');
        return {
            id: asString(rec.id, `decoration_${idx + 1}`),
            scene: scene === 'board' || scene === 'battle' || scene === 'result' ? scene : 'title',
            kind: asString(rec.kind, 'image') === 'text' ? 'text' : 'image',
            textureKey: asString(rec.textureKey, ''),
            text: asString(rec.text, ''),
            x: asNumber(rec.x, 360),
            y: asNumber(rec.y, 640),
            scale: clamp(asNumber(rec.scale, 1), 0.1, 20),
            angle: asNumber(rec.angle, 0),
            alpha: clamp(asNumber(rec.alpha, 1), 0, 1),
            depth: asNumber(rec.depth, 5),
            fontSize: clamp(asNumber(rec.fontSize, 28), 8, 160),
            color: asString(rec.color, palette.textLight),
            tint: asString(rec.tint, '')
        };
    });
}

function normalizeSceneAssets(raw: Record<string, unknown>): SceneAssetsConfig {
    return {
        titleBg: asString(raw.titleBg, 'bg_title'),
        titleLogo: asString(raw.titleLogo, 'brand_logo'),
        titleBgm: asString(raw.titleBgm, 'bgm_title'),
        boardBg: asString(raw.boardBg, 'bg_board'),
        boardBgm: asString(raw.boardBgm, 'bgm_board'),
        battleBg: asString(raw.battleBg, 'bg_battle'),
        battleBgm: asString(raw.battleBgm, 'bgm_battle'),
        resultBgm: asString(raw.resultBgm, 'bgm_result')
    };
}

function normalizeLoadingStory(raw: Record<string, unknown>): LoadingStoryConfig {
    const strings = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
    return {
        enabled: asBoolean(raw.enabled, true),
        sheetKey: asString(raw.sheetKey, 'story_fall'),
        backdropKey: asString(raw.backdropKey, 'story_well'),
        propKeys: strings(raw.propKeys),
        groundKey: asString(raw.groundKey, ''),
        skippable: asBoolean(raw.skippable, true),
        skipHint: asString(raw.skipHint, ''),
        beats: (Array.isArray(raw.beats) ? raw.beats : []).map((entry) => {
            const beat = asRecord(entry);
            return {
                clip: asString(beat.clip, ''),
                caption: asString(beat.caption, ''),
                sfx: asString(beat.sfx, ''),
                ms: clamp(asNumber(beat.ms, 700), 100, 10000)
            };
        })
    };
}

/** Two entries with one id would share progress and break lookups, so later ones get a suffix. */
function withUniqueIds<T extends { id: string }>(items: T[]): T[] {
    const seen = new Set<string>();
    for (const item of items) {
        const base = item.id;
        for (let n = 2; seen.has(item.id); n++) item.id = `${base}_${n}`;
        seen.add(item.id);
    }
    return items;
}

function normalizeStageMapAssets(raw: Record<string, unknown>): StageMapAssets {
    return {
        door: asString(raw.door, ''),
        floor: asString(raw.floor, ''),
        stairs: asString(raw.stairs, ''),
        lampOn: asString(raw.lampOn, ''),
        lampOff: asString(raw.lampOff, '')
    };
}

function normalizeHostActions(raw: Record<string, unknown>): HostActionsConfig {
    const items = Array.isArray(raw.items) ? raw.items : [];
    return {
        enabled: asBoolean(raw.enabled, false),
        items: items
            .map((item) => {
                const rec = asRecord(item);
                const placement = asString(rec.placement, 'result');
                return {
                    id: asString(rec.id, ''),
                    label: asString(rec.label, ''),
                    placement: (placement === 'title' || placement === 'both'
                        ? placement
                        : 'result') as HostActionPlacement
                };
            })
            .filter((item) => item.id && item.label)
    };
}

function normalizeUiCopy(rawCopy: Record<string, unknown>): UiCopy {
    const rawMicro = Array.isArray(rawCopy.microGuide) ? rawCopy.microGuide : [];
    const microGuide =
        rawMicro.length > 0
            ? rawMicro.map((item, idx) => {
                  const rec = asRecord(item);
                  return {
                      step: asString(rec.step, String(idx + 1)),
                      label: asString(rec.label, '')
                  };
              })
            : [
                  { step: '1', label: 'Menu' },
                  { step: '2', label: 'Kartu' },
                  { step: '3', label: 'Sajikan!' }
              ];

    const rawLabels = asRecord(rawCopy.receiptLabels);
    const rawTooltips = asRecord(rawCopy.intentTooltips);
    const rawShortTags = asRecord(rawCopy.intentShortTags);
    const rawTut = asRecord(rawCopy.tutorialUi);
    const rawTutVisual = asRecord(rawTut.visualLabels);
    const rawTutSlides = Array.isArray(rawTut.slides) ? rawTut.slides : [];
    const defaultTutSlides = [
        {
            title: '1. PILIH PESANAN',
            body: 'Pilih menu dari daftar pesanan untuk berburu bahan di arena.',
            tip: 'Pesanan dengan lebih banyak ronde memberi skor lebih tinggi.'
        },
        {
            title: '2. ENERGI & KARTU',
            body: 'Gunakan Energi untuk memainkan kartu. Ketuk untuk cek, lalu ketuk lagi atau geser ke atas.',
            tip: 'Energi terisi penuh setiap awal giliranmu.'
        },
        {
            title: '3. BACA NIAT LAWAN',
            body: 'Cek ikon niat di atas lawan. Saat energi habis, tekan AKHIRI GILIRAN.',
            tip: 'Perisai menahan serangan sebelum mengurangi nyawa!'
        },
        {
            title: '4. SELESAIKAN & SAJIKAN!',
            body: 'Kalahkan semua ronde untuk menyelesaikan pesanan dan meraih skor terbaik.',
            tip: 'Panduan ini bisa dibuka ulang dari beranda.'
        }
    ];
    const visuals: readonly TutorialVisual[] = ['order', 'cards', 'intents', 'serve'];
    const tutorialSlides = (rawTutSlides.length > 0 ? rawTutSlides : defaultTutSlides).map((s, idx) => {
        const rec = asRecord(s);
        const fb = defaultTutSlides[idx];
        return {
            title: asString(rec.title, fb?.title ?? ''),
            body: asString(rec.body, fb?.body ?? ''),
            tip: asString(rec.tip, fb?.tip ?? ''),
            visual: visuals.find((v) => v === rec.visual) ?? visuals[Math.min(idx, visuals.length - 1)]
        };
    });

    return {
        tagline: asString(rawCopy.tagline, ''),
        startButton: asString(rawCopy.startButton, 'MULAI'),
        tutorialButton: asString(rawCopy.tutorialButton, 'PANDUAN'),
        microGuide,
        taskBoardTitle: asString(rawCopy.taskBoardTitle, 'PESANAN'),
        taskBoardHint: asString(rawCopy.taskBoardHint, ''),
        taskProgressFormat: asString(rawCopy.taskProgressFormat, '{done}/{total}'),
        floorLabelFormat: asString(rawCopy.floorLabelFormat, '{level}. {name}'),
        taskEnemyFormat: asString(rawCopy.taskEnemyFormat, 'Lawan {enemyName}'),
        taskHpFormat: asString(rawCopy.taskHpFormat, 'Nyawa {maxHp}'),
        taskWaveFormat: asString(rawCopy.taskWaveFormat, '{waves} Ronde'),
        taskCtaPlay: asString(rawCopy.taskCtaPlay, 'MAIN'),
        taskCtaDone: asString(rawCopy.taskCtaDone, 'SELESAI'),
        taskCtaReplay: asString(rawCopy.taskCtaReplay, 'ULANGI'),
        taskCtaLocked: asString(rawCopy.taskCtaLocked, 'TERKUNCI'),
        taskNextLabel: asString(rawCopy.taskNextLabel, 'PESANAN BERIKUTNYA'),
        featuredLabel: asString(rawCopy.featuredLabel, 'MENU HARI INI'),
        brewingLabel: asString(rawCopy.brewingLabel, 'MERACIK...'),
        servedLabel: asString(rawCopy.servedLabel, 'SIAP!'),
        skipHint: asString(rawCopy.skipHint, 'Ketuk untuk lanjut'),
        newRecordLabel: asString(rawCopy.newRecordLabel, 'REKOR BARU!'),
        bestScoreFormat: asString(rawCopy.bestScoreFormat, 'Terbaik {score}'),
        defeatTip: asString(rawCopy.defeatTip, ''),
        backToTitleButton: asString(rawCopy.backToTitleButton, '< BALIK'),
        soundOnLabel: asString(rawCopy.soundOnLabel, 'SUARA ON'),
        soundOffLabel: asString(rawCopy.soundOffLabel, 'SUARA OFF'),
        installTitle: asString(rawCopy.installTitle, 'Pasang Game'),
        installBody: asString(rawCopy.installBody, 'Buka menu Bagikan di Safari, lalu pilih "Tambahkan ke Layar Utama".'),
        battleTargetFormat: asString(rawCopy.battleTargetFormat, '{menuName}'),
        turnFormat: asString(rawCopy.turnFormat, 'GILIRAN {turn}'),
        turnOwnerPlayer: asString(rawCopy.turnOwnerPlayer, 'GILIRANMU'),
        turnOwnerEnemy: asString(rawCopy.turnOwnerEnemy, 'MUSUH'),
        enemyTurnLockLabel: asString(rawCopy.enemyTurnLockLabel, 'GILIRAN MUSUH...'),
        waveFormat: asString(rawCopy.waveFormat, 'RONDE {wave}/{totalWaves}'),
        hpPrefix: asString(rawCopy.hpPrefix, ''),
        energyLabel: asString(rawCopy.energyLabel, 'ENERGI'),
        energyValueFormat: asString(rawCopy.energyValueFormat, '{energy}/{maxEnergy}'),
        buffActiveBadge: asString(rawCopy.buffActiveBadge, '{multiplier}x SERANG'),
        endTurnButton: asString(rawCopy.endTurnButton, 'AKHIRI GILIRAN'),
        endTurnConfirmLabel: asString(rawCopy.endTurnConfirmLabel, 'KETUK LAGI'),
        turnBannerPlayer: asString(rawCopy.turnBannerPlayer, 'GILIRANMU'),
        turnBannerEnemy: asString(rawCopy.turnBannerEnemy, 'GILIRAN MUSUH'),
        waveClearBanner: asString(rawCopy.waveClearBanner, 'RONDE SELESAI!'),
        helperDefault: asString(rawCopy.helperDefault, ''),
        helperNoEnergy: asString(rawCopy.helperNoEnergy, ''),
        helperEnemyAttack: asString(rawCopy.helperEnemyAttack, ''),
        helperEnemyDefend: asString(rawCopy.helperEnemyDefend, ''),
        helperEnemyAct: asString(rawCopy.helperEnemyAct, '{enemyName}: {intentLabel}'),
        helperCardInspect: asString(rawCopy.helperCardInspect, 'Ketuk lagi atau geser ke atas'),
        helperCardInspectFormat: asString(rawCopy.helperCardInspectFormat, '{cardName}: {description}'),
        coachTurn1CardHint: asString(rawCopy.coachTurn1CardHint, 'Ketuk kartu untuk main!'),
        coachTurn1EndHint: asString(rawCopy.coachTurn1EndHint, 'Ketuk AKHIRI GILIRAN'),
        dragPlayHint: asString(rawCopy.dragPlayHint, '✓ LEPAS UNTUK MAIN!'),
        dragHoldHint: asString(rawCopy.dragHoldHint, '↑ GESER KE ATAS'),
        previewBlockedAll: asString(rawCopy.previewBlockedAll, 'TERTAHAN ({blocked})'),
        previewShieldBreakHp: asString(rawCopy.previewShieldBreakHp, 'PERISAI -{blocked} • -{hp}'),
        exitConfirmTitle: asString(rawCopy.exitConfirmTitle, 'KELUAR PERTARUNGAN?'),
        exitConfirmBody: asString(rawCopy.exitConfirmBody, 'Progres saat ini akan hilang.'),
        exitConfirmYes: asString(rawCopy.exitConfirmYes, 'KELUAR'),
        exitConfirmNo: asString(rawCopy.exitConfirmNo, 'LANJUT'),
        deckPileLabel: asString(rawCopy.deckPileLabel, 'Sisa {count}'),
        discardPileLabel: asString(rawCopy.discardPileLabel, 'Buang {count}'),
        portalInviteQuote: asString(rawCopy.portalInviteQuote, ''),
        portalTapHint: asString(rawCopy.portalTapHint, 'MASUK!'),
        deckModalTitle: asString(rawCopy.deckModalTitle, 'SISA KARTU'),
        discardModalTitle: asString(rawCopy.discardModalTitle, 'KARTU DIBUANG'),
        emptyPileText: asString(rawCopy.emptyPileText, 'Tumpukan kosong.'),
        floatCritFormat: asString(rawCopy.floatCritFormat, 'TELAK -{value}!'),
        floatDamageFormat: asString(rawCopy.floatDamageFormat, '-{value}'),
        floatBlockFormat: asString(rawCopy.floatBlockFormat, '+{value} PERISAI'),
        floatHealFormat: asString(rawCopy.floatHealFormat, '+{value} NYAWA'),
        floatBlockedText: asString(rawCopy.floatBlockedText, 'TERTAHAN!'),
        cardBoostedDamageFormat: asString(rawCopy.cardBoostedDamageFormat, 'SERANG {value}!'),
        payoffDropFormat: asString(rawCopy.payoffDropFormat, '{dropItemName} -> {menuName}!'),
        victoryTitle: asString(rawCopy.victoryTitle, 'PESANAN SELESAI!'),
        defeatTitle: asString(rawCopy.defeatTitle, 'GAGAL SAJI!'),
        receiptHeader: asString(rawCopy.receiptHeader, 'STRUK PESANAN'),
        receiptFooter: asString(rawCopy.receiptFooter, ''),
        receiptStampVictory: asString(rawCopy.receiptStampVictory, 'SAJI!'),
        receiptStampDefeat: asString(rawCopy.receiptStampDefeat, 'BATAL'),
        receiptLabels: {
            menu: asString(rawLabels.menu, 'Menu'),
            monster: asString(rawLabels.monster, 'Lawan'),
            waves: asString(rawLabels.waves, 'Ronde'),
            turns: asString(rawLabels.turns, 'Giliran'),
            turnUnit: asString(rawLabels.turnUnit, 'x'),
            hpLeft: asString(rawLabels.hpLeft, 'Nyawa'),
            score: asString(rawLabels.score, 'Skor'),
            scoreUnit: asString(rawLabels.scoreUnit, 'POIN'),
            note: asString(rawLabels.note, 'Catatan'),
            scoreBase: asString(rawLabels.scoreBase, 'Pesanan'),
            scoreHp: asString(rawLabels.scoreHp, 'Sisa nyawa'),
            scoreBlock: asString(rawLabels.scoreBlock, 'Ditahan'),
            scoreTurns: asString(rawLabels.scoreTurns, 'Giliran')
        },
        nextTaskButton: asString(rawCopy.nextTaskButton, 'PESANAN LAIN'),
        nextOrderDirectButton: asString(rawCopy.nextOrderDirectButton, 'LANJUT'),
        retryButton: asString(rawCopy.retryButton, 'COBA LAGI'),
        backToBoardButton: asString(rawCopy.backToBoardButton, asString(rawCopy.nextTaskButton, 'DAFTAR MENU')),
        intentTooltips: {
            ATTACK: asString(rawTooltips.ATTACK, 'Serangan {value}'),
            HEAVY_ATTACK: asString(rawTooltips.HEAVY_ATTACK, 'Serangan {value}'),
            BLOCK: asString(rawTooltips.BLOCK, '+{value} Perisai')
        },
        intentShortTags: {
            ATTACK: asString(rawShortTags.ATTACK, 'SERANG'),
            HEAVY_ATTACK: asString(rawShortTags.HEAVY_ATTACK, 'BERAT'),
            BLOCK: asString(rawShortTags.BLOCK, 'PERISAI')
        },
        tutorialUi: {
            headerTitle: asString(rawTut.headerTitle, 'PANDUAN BERMAIN'),
            prevButton: asString(rawTut.prevButton, '< BALIK'),
            nextButton: asString(rawTut.nextButton, 'LANJUT >'),
            doneButton: asString(rawTut.doneButton, 'PAHAM'),
            tipPrefix: asString(rawTut.tipPrefix, 'Tips: '),
            visualLabels: {
                attack: asString(rawTutVisual.attack, 'Merah\nSerang'),
                block: asString(rawTutVisual.block, 'Biru\nPerisai'),
                heal: asString(rawTutVisual.heal, 'Hijau\nPulih'),
                buff: asString(rawTutVisual.buff, 'Emas\n2x Kuat'),
                intentAttack: asString(rawTutVisual.intentAttack, 'Serang\nPasang Perisai'),
                intentHeavy: asString(rawTutVisual.intentHeavy, 'Berat!\nFokus Tahan'),
                intentBlock: asString(rawTutVisual.intentBlock, 'Bertahan\nAyo Serang')
            },
            slides: tutorialSlides
        }
    };
}

function normalizeUiLayout(rawLayout: Record<string, unknown>, rawCopy: Record<string, unknown>, palette: ThemePalette): UiLayoutConfig {
    const title = asRecord(rawLayout.title);
    const board = asRecord(rawLayout.orderBoard);
    const battle = asRecord(rawLayout.battle);
    const result = asRecord(rawLayout.result);
    const mascot = asRecord(title.mascot);
    const rawQuotes = Array.isArray(mascot.quotes)
        ? mascot.quotes.filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        : [];
    const fallbackQuote = asString(rawCopy.portalInviteQuote, '');
    const quotes =
        rawQuotes.length > 0
            ? rawQuotes
            : fallbackQuote
              ? [fallbackQuote]
              : ['Tap portal to begin!'];
    const rawAssetMode = asString(mascot.assetMode, 'auto');
    const assetMode: 'auto' | 'portrait' | 'spritesheet' =
        rawAssetMode === 'portrait' || rawAssetMode === 'spritesheet' ? rawAssetMode : 'auto';

    return {
        title: {
            showPortalRing: asBoolean(title.showPortalRing, true),
            showMicroGuide: asBoolean(title.showMicroGuide, true),
            showGuideAsIcon: asBoolean(title.showGuideAsIcon, true),
            sparkleCount: asNumber(title.sparkleCount, 8),
            portalSheetKey: asString(title.portalSheetKey, 'portal_isekai'),
            portalFrameWidth: Math.max(16, asNumber(title.portalFrameWidth, 96)),
            portalFrameHeight: Math.max(16, asNumber(title.portalFrameHeight, 96)),
            portalFrameCount: Math.max(1, asNumber(title.portalFrameCount, 6)),
            portalGlowColor: asString(title.portalGlowColor, '#4FA8F5'),
            showPortalHint: asBoolean(title.showPortalHint, true),
            showFeaturedMenu: asBoolean(title.showFeaturedMenu, true),
            mascot: {
                enabled: asBoolean(mascot.enabled, true),
                interactive: asBoolean(mascot.interactive, true),
                assetMode,
                spriteKeyOverride: asString(mascot.spriteKeyOverride, ''),
                showAura: asBoolean(mascot.showAura, true),
                auraColor: asString(mascot.auraColor, palette.accent),
                idleBobPx: Math.max(0, asNumber(mascot.idleBobPx, 4)),
                idleBobMs: Math.max(400, asNumber(mascot.idleBobMs, 1400)),
                tapBounceScale: Math.max(1.01, asNumber(mascot.tapBounceScale, 1.09)),
                autoCollapseMs: Math.max(0, asNumber(mascot.autoCollapseMs, 4500)),
                tapSfxKey: asString(mascot.tapSfxKey, 'sfx_ui_tap'),
                idleHintText: asString(mascot.idleHintText, '...'),
                quotes
            }
        },
        orderBoard: {
            enableOrderBoard: asBoolean(board.enableOrderBoard, true),
            showDifficultyStars: asBoolean(board.showDifficultyStars, true),
            showEnemyPreview: asBoolean(board.showEnemyPreview, true),
            showRewardPoints: asBoolean(board.showRewardPoints, true),
            minimalTickets: asBoolean(board.minimalTickets, true),
            featureNextTicket: asBoolean(board.featureNextTicket, true),
            view: asString(board.view, 'list') === 'stairs' ? 'stairs' : 'list'
        },
        battle: {
            hudHeightRatio: asNumber(battle.hudHeightRatio, 0.1),
            stageHeightRatio: asNumber(battle.stageHeightRatio, 0.5),
            stripHeightRatio: asNumber(battle.stripHeightRatio, 0.08),
            handHeightRatio: asNumber(battle.handHeightRatio, 0.32),
            handMode: asString(battle.handMode, 'fan').toLowerCase() === 'grid' ? 'grid' : 'fan',
            handColumns: Math.max(1, Math.min(3, asNumber(battle.handColumns, 2))),
            fanCardScale: Math.max(1.5, Math.min(5, asNumber(battle.fanCardScale, 2.3))),
            fanSpacingPx: Math.max(80, Math.min(200, asNumber(battle.fanSpacingPx, 148))),
            fanArchDropPx: Math.max(0, Math.min(28, asNumber(battle.fanArchDropPx, 8))),
            fanAngleStep: Math.max(0, Math.min(12, asNumber(battle.fanAngleStep, 3.0))),
            fanInspectLiftPx: Math.max(16, Math.min(96, asNumber(battle.fanInspectLiftPx, 48))),
            fanInspectScale: Math.max(1.0, Math.min(1.4, asNumber(battle.fanInspectScale, 1.14))),
            showHelperStrip: asBoolean(battle.showHelperStrip, false),
            showTurnPill: asBoolean(battle.showTurnPill, false),
            showCoachBanner: asBoolean(battle.showCoachBanner, false),
            showPileButtons: asBoolean(battle.showPileButtons, false),
            simpleCardFaces: asBoolean(battle.simpleCardFaces, true),
            cardPlayMode: asString(battle.cardPlayMode, 'instant').toLowerCase() === 'inspect' ? 'inspect' : 'instant',
            autoEndTurn: asBoolean(battle.autoEndTurn, true),
            autoEndTurnDelayMs: Math.max(150, Math.min(2000, asNumber(battle.autoEndTurnDelayMs, 450))),
            heroScale: asNumber(battle.heroScale, 1.0),
            enemyScale: asNumber(battle.enemyScale, 1.0),
            heroX: clamp(asNumber(battle.heroX, 185), 60, 660),
            enemyX: clamp(asNumber(battle.enemyX, 535), 60, 660),
            showCardNames: asBoolean(battle.showCardNames, true),
            showEndTurnButton: asBoolean(battle.showEndTurnButton, true),
            cardHoldMs: Math.max(200, Math.min(1200, asNumber(battle.cardHoldMs, 380)))
        },
        result: {
            payoffMs: Math.max(600, Math.min(5000, asNumber(result.payoffMs, 2000))),
            showScoreBreakdown: asBoolean(result.showScoreBreakdown, true)
        }
    };
}

function normalizeCards(rawCards: unknown): CardDef[] {
    if (!Array.isArray(rawCards) || rawCards.length === 0) {
        throw new Error('Config invalid: "cards" must be a non-empty array.');
    }

    return rawCards.map((item, idx) => {
        const rec = asRecord(item);
        const categoryRaw = asString(rec.category, 'ATTACK').toUpperCase();
        const category =
            categoryRaw === 'DEFEND' || categoryRaw === 'UTILITY' ? categoryRaw : 'ATTACK';

        const rawEffects = Array.isArray(rec.effects) ? rec.effects : [];
        const effects: CardEffect[] = rawEffects.map((eff) => {
            const eRec = asRecord(eff);
            const effTypeRaw = asString(eRec.type, 'DAMAGE').toUpperCase();
            let effType: CardEffectType = 'DAMAGE';
            if (
                effTypeRaw === 'DAMAGE' ||
                effTypeRaw === 'BLOCK' ||
                effTypeRaw === 'HEAL' ||
                effTypeRaw === 'BUFF_NEXT_ATTACK_MULTIPLIER' ||
                effTypeRaw === 'DRAW'
            ) {
                effType = effTypeRaw;
            }
            return {
                type: effType,
                value: asNumber(eRec.value, 0)
            };
        });

        return {
            id: asString(rec.id, `card_${idx}`),
            name: asString(rec.name, `Card ${idx + 1}`),
            category,
            cost: Math.max(0, asNumber(rec.cost, 1)),
            iconKey: asString(rec.iconKey, ''),
            shortLabel: asString(rec.shortLabel, ''),
            description: asString(rec.description, ''),
            sfxKey: typeof rec.sfxKey === 'string' && rec.sfxKey.length > 0 ? rec.sfxKey : undefined,
            vfxKey: typeof rec.vfxKey === 'string' && rec.vfxKey.length > 0 ? rec.vfxKey : undefined,
            frameIndex: typeof rec.frameIndex === 'number' && rec.frameIndex >= 0 ? Math.floor(rec.frameIndex) : undefined,
            effects
        };
    });
}

function normalizeEnemies(rawEnemies: unknown, uiIcons: UiIconsMap): EnemyDef[] {
    if (!Array.isArray(rawEnemies) || rawEnemies.length === 0) {
        throw new Error('Config invalid: "enemies" must be a non-empty array.');
    }

    return rawEnemies.map((item, idx) => {
        const rec = asRecord(item);
        const rawIntents = Array.isArray(rec.intentLoop) ? rec.intentLoop : [];
        const intentLoop: EnemyIntent[] =
            rawIntents.length > 0
                ? rawIntents.map((intent) => {
                      const iRec = asRecord(intent);
                      const typeRaw = asString(iRec.type, 'ATTACK').toUpperCase();
                      let type: EnemyIntentType = 'ATTACK';
                      if (typeRaw === 'HEAVY_ATTACK' || typeRaw === 'BLOCK') {
                          type = typeRaw;
                      }
                      return {
                          type,
                          value: Math.max(0, asNumber(iRec.value, 5)),
                          iconKey: asString(
                              iRec.iconKey,
                              type === 'BLOCK'
                                  ? uiIcons.intentBlock
                                  : type === 'HEAVY_ATTACK'
                                    ? uiIcons.intentHeavy
                                    : uiIcons.intentAttack
                          ),
                          label: asString(iRec.label, type)
                      };
                  })
                : [{ type: 'ATTACK', value: 5, iconKey: uiIcons.intentAttack, label: 'ATTACK' }];

        const patternRaw = asString(rec.intentPattern, 'SEQUENTIAL').toUpperCase();

        return {
            id: asString(rec.id, `enemy_${idx}`),
            name: asString(rec.name, `Enemy ${idx + 1}`),
            title: asString(rec.title, ''),
            maxHp: Math.max(1, asNumber(rec.maxHp, 24)),
            spriteKey: asString(rec.spriteKey, ''),
            dropItemId: asString(rec.dropItemId, ''),
            dropItemName: asString(rec.dropItemName, ''),
            dropIconKey:
                typeof rec.dropIconKey === 'string' && rec.dropIconKey.length > 0
                    ? rec.dropIconKey
                    : undefined,
            attackSfxKey:
                typeof rec.attackSfxKey === 'string' && rec.attackSfxKey.length > 0
                    ? rec.attackSfxKey
                    : undefined,
            blockSfxKey:
                typeof rec.blockSfxKey === 'string' && rec.blockSfxKey.length > 0
                    ? rec.blockSfxKey
                    : undefined,
            intentPattern: patternRaw === 'RANDOM' ? 'RANDOM' : 'SEQUENTIAL',
            intentLoop
        };
    });
}

function normalizeTasks(rawTasks: unknown, enemies: EnemyDef[]): TaskDef[] {
    if (!Array.isArray(rawTasks) || rawTasks.length === 0) {
        throw new Error('Config invalid: "tasks" must be a non-empty array.');
    }

    const fallbackEnemyId = enemies[0].id;
    const enemyIds = new Set(enemies.map((enemy) => enemy.id));
    const knownEnemy = (id: string) => (enemyIds.has(id) ? id : fallbackEnemyId);

    return rawTasks.map((item, idx) => {
        const rec = asRecord(item);
        const rawWaves = Array.isArray(rec.waves) ? rec.waves : [];
        const baseEnemyId = asString(rec.enemyId, '');

        const waves: LevelWave[] =
            rawWaves.length > 0
                ? rawWaves.map((w) => {
                      const wRec = asRecord(w);
                      return {
                          enemyId: knownEnemy(asString(wRec.enemyId, baseEnemyId)),
                          hpMultiplier: Math.max(0.1, asNumber(wRec.hpMultiplier, 1)),
                          damageBonus: asNumber(wRec.damageBonus, 0),
                          healHeroPercent: Math.max(0, Math.min(100, asNumber(wRec.healHeroPercent, 0)))
                      };
                  })
                : [
                      {
                          enemyId: knownEnemy(baseEnemyId),
                          hpMultiplier: 1,
                          damageBonus: 0,
                          healHeroPercent: 0
                      }
                  ];

        const rawUnlock = asRecord(rec.unlockRule);
        const unlockTypeRaw = asString(rawUnlock.type, 'NONE').toUpperCase();
        const unlockRule: UnlockRule = {
            type:
                unlockTypeRaw === 'PREVIOUS_TASK' || unlockTypeRaw === 'TASKS_COMPLETED'
                    ? unlockTypeRaw
                    : 'NONE',
            requiredTaskIds: Array.isArray(rawUnlock.requiredTaskIds)
                ? rawUnlock.requiredTaskIds.filter((x): x is string => typeof x === 'string')
                : undefined,
            minCompletedCount:
                typeof rawUnlock.minCompletedCount === 'number' ? rawUnlock.minCompletedCount : undefined
        };

        const rawStage = asRecord(rec.stageOverride);
        const hasStageOverride = Object.keys(rawStage).length > 0;
        const rawMods = asRecord(rec.modifiers);

        return {
            id: asString(rec.id, `task_${idx}`),
            levelNumber: asNumber(rec.levelNumber, idx + 1),
            menuName: asString(rec.menuName, `Order ${idx + 1}`),
            menuIconKey: asString(rec.menuIconKey, ''),
            enemyId: waves[0].enemyId,
            waves,
            difficulty: Math.max(1, asNumber(rec.difficulty, 1)),
            flavorText: asString(rec.flavorText, ''),
            rewardPoints: Math.max(0, asNumber(rec.rewardPoints, 150)),
            receiptNote: asString(rec.receiptNote, ''),
            unlockRule,
            stageOverride: hasStageOverride
                ? {
                      bgKey: typeof rawStage.bgKey === 'string' ? rawStage.bgKey : undefined,
                      ambientFx:
                          typeof rawStage.ambientFx === 'string'
                              ? (rawStage.ambientFx as StageAmbientFxType)
                              : undefined,
                      bgmKey: typeof rawStage.bgmKey === 'string' ? rawStage.bgmKey : undefined,
                      bgStageTop: typeof rawStage.bgStageTop === 'string' ? rawStage.bgStageTop : undefined,
                      bgStageBottom:
                          typeof rawStage.bgStageBottom === 'string' ? rawStage.bgStageBottom : undefined,
                      bgFloor: typeof rawStage.bgFloor === 'string' ? rawStage.bgFloor : undefined
                  }
                : undefined,
            modifiers: {
                energyPerTurnDelta: asNumber(rawMods.energyPerTurnDelta, 0),
                heroMaxHpDelta: asNumber(rawMods.heroMaxHpDelta, 0)
            },
            mapOverride: normalizeMapOverride(asRecord(rec.mapOverride))
        };
    });
}

function normalizeMusic(raw: Record<string, unknown>): Record<string, MusicTrackConfig> {
    const music: Record<string, MusicTrackConfig> = {};
    for (const [key, value] of Object.entries(raw)) {
        const track = asRecord(value);
        const layers = (Array.isArray(track.layers) ? track.layers : [])
            .map((entry) => asRecord(entry))
            .map((entry) => ({
                url: sanitizeAssetUrl(asString(entry.url, '')),
                heat: clamp(asNumber(entry.heat, 0), 0, 1)
            }))
            .filter((entry) => entry.url)
            .sort((a, b) => a.heat - b.heat);
        if (layers.length === 0) continue;
        music[key] = {
            places: (Array.isArray(track.places) ? track.places : []).filter((p): p is string => typeof p === 'string'),
            gain: clamp(asNumber(track.gain, 0.7), 0, 2),
            loopStart: Math.max(0, asNumber(track.loopStart, 0)),
            loopSec: Math.max(0, asNumber(track.loopSec, 0)),
            layers
        };
    }
    return music;
}

function normalizeMusicHeat(raw: Record<string, unknown>): MusicHeatConfig {
    return {
        enabled: asBoolean(raw.enabled, true),
        base: clamp(asNumber(raw.base, 0.05), 0, 1),
        perDifficulty: clamp(asNumber(raw.perDifficulty, 0.26), 0, 1),
        depth: clamp(asNumber(raw.depth, 0.1), 0, 1),
        lastWave: clamp(asNumber(raw.lastWave, 0.2), 0, 1),
        danger: clamp(asNumber(raw.danger, 0.2), 0, 1),
        dangerHpRatio: clamp(asNumber(raw.dangerHpRatio, 0.35), 0, 1)
    };
}

function normalizeGameConfig(rawInput: unknown, demoOverride?: boolean | null): GameConfig {
    if (!isRecord(rawInput)) {
        throw new Error('Config invalid: Root JSON must be an object.');
    }

    const rawMeta = asRecord(rawInput.meta);
    const rawRender = asRecord(rawInput.render);
    const rawTheme = asRecord(rawInput.theme);
    const rawAssets = asRecord(rawInput.assets);
    const rawAudioSettings = asRecord(rawInput.audioSettings);
    const rawUi = asRecord(rawInput.ui);
    const rawRules = asRecord(rawInput.rules);
    const rawHero = asRecord(rawInput.hero);

    const palette = normalizePalette(asRecord(rawTheme.palette));
    const rawTypo = asRecord(rawTheme.typography);
    const typography: ThemeTypography = {
        fontFamily: asString(rawTypo.fontFamily, 'monospace'),
        fontUrl: sanitizeAssetUrl(asString(rawTypo.fontUrl, '')),
        bodyFontFamily: asString(rawTypo.bodyFontFamily, asString(rawTypo.fontFamily, 'monospace')),
        bodyFontUrl: sanitizeAssetUrl(asString(rawTypo.bodyFontUrl, '')),
        fallbackFont: asString(rawTypo.fallbackFont, 'monospace')
    };

    const meta: MetaConfig = {
        configId: asString(rawMeta.configId, 'default-config'),
        version: asString(rawMeta.version, '1.0.0'),
        locale: asString(rawMeta.locale, 'id-ID'),
        brandName: asString(rawMeta.brandName, 'Brand'),
        brandTag: asString(rawMeta.brandTag, asString(rawMeta.brandName, 'MINIGAME')),
        gameTitle: asString(rawMeta.gameTitle, 'GAME'),
        subtitle: asString(rawMeta.subtitle, ''),
        showDemoBar:
            demoOverride !== null && demoOverride !== undefined
                ? demoOverride
                : asBoolean(rawMeta.showDemoBar, true),
        saveProgress: asBoolean(rawMeta.saveProgress, true)
    };

    const render: RenderConfig = {
        style: asString(rawRender.style, 'pixel'),
        pixelArt: asBoolean(rawRender.pixelArt, true),
        smoothPixelArt: asBoolean(rawRender.smoothPixelArt, false),
        roundPixels: asBoolean(rawRender.roundPixels, true),
        logicalWidth: asNumber(rawRender.logicalWidth, 720),
        logicalHeight: asNumber(rawRender.logicalHeight, 1280),
        autoFullscreen: asBoolean(rawRender.autoFullscreen, true),
        idleFps: Math.max(0, Math.min(60, asNumber(rawRender.idleFps, 30))),
        backgroundColor: asString(rawRender.backgroundColor, palette.bgDark)
    };

    const rawImages = asRecord(rawAssets.images);
    const images: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawImages)) {
        if (typeof v === 'string') images[k] = sanitizeAssetUrl(v);
    }

    const rawAudio = asRecord(rawAssets.audio);
    const audio: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawAudio)) {
        if (typeof v === 'string') audio[k] = sanitizeAssetUrl(v);
    }

    const music = normalizeMusic(asRecord(rawAssets.music));

    const rawSheets = asRecord(rawAssets.spritesheets);
    const spritesheets: AssetsConfig['spritesheets'] = {};
    for (const [k, v] of Object.entries(rawSheets)) {
        if (isRecord(v) && typeof v.url === 'string') {
            spritesheets[k] = {
                url: sanitizeAssetUrl(v.url),
                frameWidth: asNumber(v.frameWidth, 64),
                frameHeight: asNumber(v.frameHeight, 64),
                packed: typeof v.packed === 'string' ? v.packed : undefined,
                displayScale:
                    typeof v.displayScale === 'number'
                        ? Math.max(0.25, Math.min(8, asNumber(v.displayScale, 1)))
                        : undefined,
                anchorY:
                    typeof v.anchorY === 'number'
                        ? Math.max(0, Math.min(1, asNumber(v.anchorY, 1)))
                        : undefined,
                animations: isRecord(v.animations)
                    ? (v.animations as AssetsConfig['spritesheets'][string]['animations'])
                    : undefined
            };
        }
    }

    const rawPixelFallbacks = asRecord(rawAssets.pixelFallbacks);
    const assets: AssetsConfig = {
        images,
        spritesheets,
        audio,
        music,
        pixelFallbacks:
            Object.keys(rawPixelFallbacks).length > 0
                ? {
                      customPalette: isRecord(rawPixelFallbacks.customPalette)
                          ? (rawPixelFallbacks.customPalette as Record<string, string>)
                          : undefined,
                      sprites: isRecord(rawPixelFallbacks.sprites)
                          ? (rawPixelFallbacks.sprites as Record<string, string[]>)
                          : undefined
                  }
                : undefined
    };

    const audioSettings: AudioSettingsConfig = {
        enabledByDefault: asBoolean(rawAudioSettings.enabledByDefault, true),
        bgmEnabled: asBoolean(rawAudioSettings.bgmEnabled, true),
        bgmVolume: Math.max(0, Math.min(1, asNumber(rawAudioSettings.bgmVolume, 0.35))),
        sfxVolume: Math.max(0, Math.min(1, asNumber(rawAudioSettings.sfxVolume, 0.75))),
        synthFallbackPreset: asString(rawAudioSettings.synthFallbackPreset, 'lofi_cafe'),
        heat: normalizeMusicHeat(asRecord(rawAudioSettings.heat))
    };

    const rawScoring = asRecord(rawRules.scoring);
    const rawJuice = asRecord(rawRules.juice);
    const rules: RulesConfig = {
        maxEnergyPerTurn: Math.max(1, asNumber(rawRules.maxEnergyPerTurn, 3)),
        handSize: Math.max(1, asNumber(rawRules.handSize, 4)),
        maxHandSize: Math.max(1, asNumber(rawRules.maxHandSize, asNumber(rawRules.handSize, 4))),
        resetBlockEachTurn: asBoolean(rawRules.resetBlockEachTurn, true),
        resetEnemyBlockEachTurn: asBoolean(rawRules.resetEnemyBlockEachTurn, false),
        discardRemainingHandOnEndTurn: asBoolean(rawRules.discardRemainingHandOnEndTurn, true),
        scoring: {
            useTaskRewardAsBase: asBoolean(rawScoring.useTaskRewardAsBase, true),
            fallbackBaseScore: asNumber(rawScoring.fallbackBaseScore, 200),
            hpBonusPerPoint: asNumber(rawScoring.hpBonusPerPoint, 10),
            turnPenaltyPerTurn: asNumber(rawScoring.turnPenaltyPerTurn, 25),
            blockBonusPerPoint: asNumber(rawScoring.blockBonusPerPoint, 3),
            minScore: asNumber(rawScoring.minScore, 100)
        },
        juice: {
            hitStopMs: Math.max(0, asNumber(rawJuice.hitStopMs, 60)),
            cameraShakeIntensity: Math.max(0, asNumber(rawJuice.cameraShakeIntensity, 0.008)),
            cameraShakeDurationMs: Math.max(0, asNumber(rawJuice.cameraShakeDurationMs, 120)),
            knockbackPx: Math.max(0, asNumber(rawJuice.knockbackPx, 18)),
            cardPlayAnimMs: Math.max(40, asNumber(rawJuice.cardPlayAnimMs, 150)),
            enemyTurnDelayMs: Math.max(60, asNumber(rawJuice.enemyTurnDelayMs, 360)),
            hitFlashColor: asString(rawJuice.hitFlashColor, '#FFFFFF'),
            hapticsEnabled: asBoolean(rawJuice.hapticsEnabled, true),
            heavyCinematic: asBoolean(rawJuice.heavyCinematic, true),
            heavyDamageThreshold: Math.max(1, asNumber(rawJuice.heavyDamageThreshold, 10)),
            windupZoom: Math.max(1, Math.min(2, asNumber(rawJuice.windupZoom, 1.32))),
            impactZoom: Math.max(1, Math.min(2, asNumber(rawJuice.impactZoom, 1.5))),
            heavyHitStopMs: Math.max(0, asNumber(rawJuice.heavyHitStopMs, 130)),
            heavyWindupMs: clamp(asNumber(rawJuice.heavyWindupMs, 420), 0, 3000),
            heavyLungeMs: clamp(asNumber(rawJuice.heavyLungeMs, 130), 40, 1000),
            heavyLungeScale: clamp(asNumber(rawJuice.heavyLungeScale, 2.6), 0, 5),
            heavyShakeScale: clamp(asNumber(rawJuice.heavyShakeScale, 1.7), 0, 5),
            heavyDim: clamp(asNumber(rawJuice.heavyDim, 0.55), 0, 1),
            finishingHoldScale: clamp(asNumber(rawJuice.finishingHoldScale, 1.8), 1, 5)
        }
    };

    const uiIcons = normalizeUiIcons(asRecord(rawUi.icons));
    const cards = withUniqueIds(normalizeCards(rawInput.cards));
    const enemies = withUniqueIds(normalizeEnemies(rawInput.enemies, uiIcons));
    const tasks = withUniqueIds(normalizeTasks(rawInput.tasks, enemies));
    const cardIds = new Set(cards.map((card) => card.id));
    const taskIds = new Set(tasks.map((task) => task.id));
    for (const task of tasks) {
        // A level that was taken out can no longer be required by another one
        const rule = task.unlockRule;
        if (rule.requiredTaskIds) rule.requiredTaskIds = rule.requiredTaskIds.filter((id) => taskIds.has(id));
    }

    const rawDeck = Array.isArray(rawHero.startingDeck)
        ? rawHero.startingDeck.filter((id): id is string => typeof id === 'string' && cardIds.has(id))
        : cards.map((c) => c.id);

    const hero: HeroDef = {
        id: asString(rawHero.id, 'hero_default'),
        name: asString(rawHero.name, 'Hero'),
        role: asString(rawHero.role, ''),
        maxHp: Math.max(1, asNumber(rawHero.maxHp, 30)),
        spriteKey: asString(rawHero.spriteKey, 'hero_default'),
        portraitKey:
            typeof rawHero.portraitKey === 'string' && rawHero.portraitKey.length > 0
                ? rawHero.portraitKey
                : undefined,
        weaponName: asString(rawHero.weaponName, ''),
        startingDeck: rawDeck.length > 0 ? rawDeck : cards.map((c) => c.id)
    };

    const rawRanks = Array.isArray(rawInput.receiptRanks) ? rawInput.receiptRanks : [];
    const receiptRanks: ReceiptRankDef[] = (
        rawRanks.length > 0
            ? rawRanks.map((r) => {
                  const rec = asRecord(r);
                  return {
                      maxTurns: asNumber(rec.maxTurns, 99),
                      title: asString(rec.title, 'RANK'),
                      comment: asString(rec.comment, '')
                  };
              })
            : [{ maxTurns: 99, title: 'SHIFT COMPLETE', comment: '' }]
    ).sort((a, b) => a.maxTurns - b.maxTurns);

    const rawDefeatRank = asRecord(rawInput.defeatRank);
    const defeatRank: DefeatRankDef = {
        title: asString(rawDefeatRank.title, 'TRY AGAIN'),
        comment: asString(rawDefeatRank.comment, '')
    };

    return {
        schemaVersion: asString(rawInput.schemaVersion, '1.0.0'),
        meta,
        render,
        theme: {
            palette,
            typography
        },
        assets,
        audioSettings,
        ui: {
            components: normalizeUiComponents(asRecord(rawUi.components), palette),
            icons: uiIcons,
            layout: normalizeUiLayout(asRecord(rawUi.layout), asRecord(rawUi.copy), palette),
            vfx: normalizeUiVfx(asRecord(rawUi.vfx)),
            stageMap: normalizeStageMap(asRecord(rawUi.stageMap)),
            slots: normalizeSlots(asRecord(rawUi.slots)),
            decorations: normalizeDecorations(rawUi.decorations, palette),
            sceneAssets: normalizeSceneAssets(asRecord(rawUi.sceneAssets)),
            loadingStory: normalizeLoadingStory(asRecord(rawUi.loadingStory)),
            hostActions: normalizeHostActions(asRecord(rawUi.hostActions)),
            copy: normalizeUiCopy(asRecord(rawUi.copy))
        },
        rules,
        hero,
        cards,
        enemies,
        tasks,
        receiptRanks,
        defeatRank
    };
}

export function resolveConfigBundle(
    rawInput: unknown,
    requestedPresetKey?: string,
    demoOverride?: boolean | null
): ResolvedConfigBundle {
    if (!isRecord(rawInput)) {
        throw new Error('Config invalid: Root JSON must be an object.');
    }

    if (isMasterConfig(rawInput)) {
        const rawShared = asRecord(rawInput.shared);
        const rawPresets = asRecord(rawInput.presets);
        const presetKeys = Object.keys(rawPresets);
        if (presetKeys.length === 0) {
            throw new Error('Master config invalid: "presets" must contain at least one preset.');
        }

        const defaultKey = asString(rawInput.defaultPreset, presetKeys[0]);
        const activePresetKey =
            requestedPresetKey && rawPresets[requestedPresetKey]
                ? requestedPresetKey
                : rawPresets[defaultKey]
                  ? defaultKey
                  : presetKeys[0];

        const presets: PresetDescriptor[] = presetKeys.map((key) => {
            const pObj = asRecord(rawPresets[key]);
            const pMeta = asRecord(pObj.meta);
            return {
                key,
                label: asString(pObj.label, asString(pMeta.brandName, key))
            };
        });

        const selectedRaw = asRecord(rawPresets[activePresetKey]);
        const merged = deepMergeObjects(rawShared, selectedRaw);
        if (!merged.schemaVersion && typeof rawInput.schemaVersion === 'string') {
            merged.schemaVersion = rawInput.schemaVersion;
        }
        const mergedMeta = asRecord(merged.meta);
        if (mergedMeta.showDemoBar === undefined && typeof rawInput.showDemoBar === 'boolean') {
            merged.meta = { ...mergedMeta, showDemoBar: rawInput.showDemoBar };
        }

        const activeConfig = normalizeGameConfig(merged, demoOverride);
        return {
            isMaster: true,
            activePresetKey,
            presets,
            activeConfig,
            rawSource: rawInput
        };
    }

    const activeConfig = normalizeGameConfig(rawInput, demoOverride);
    const fallbackKey = requestedPresetKey || 'master';
    return {
        isMaster: false,
        activePresetKey: fallbackKey,
        presets: [{ key: fallbackKey, label: activeConfig.meta.brandName }],
        activeConfig,
        rawSource: rawInput
    };
}

interface QueryResolution {
    presetKey?: string;
    configUrl: string;
    demoOverride: boolean | null;
}

export function resolveQueryParams(): QueryResolution {
    if (typeof window === 'undefined') {
        return { configUrl: MASTER_CONFIG_URL, demoOverride: null };
    }

    const params = new URLSearchParams(window.location.search);
    const customUrl = params.get('configUrl');
    const rawPreset = params.get('preset') ?? params.get('config');
    const presetParam = rawPreset ? rawPreset.toLowerCase() : undefined;
    const demoParam = params.get('demo');

    let demoOverride: boolean | null = null;
    if (demoParam === '1' || demoParam === 'true') demoOverride = true;
    else if (demoParam === '0' || demoParam === 'false') demoOverride = false;

    return {
        presetKey: presetParam && presetParam !== 'master' ? presetParam : undefined,
        configUrl: sanitizeConfigUrl(customUrl),
        demoOverride
    };
}

/** `?fallback=1` skips every asset file, to check the drawn and synthesised stand-ins. */
export function isForceFallbackEnabled(): boolean {
    const params = new URLSearchParams(window.location.search);
    return params.get('fallback') === '1' || params.get('forceFallback') === '1';
}

/** The Studio is open: always on the dev server unless ?demo=0, and on a deployed build only with ?demo=1. */
export function isStudioSession(): boolean {
    const { demoOverride } = resolveQueryParams();
    return import.meta.env.PROD ? demoOverride === true : demoOverride !== false;
}

/** Shipped files keep their name between releases, so the release is part of the address and caches never mix two. */
export function assetUrl(url: string): string {
    return __ASSET_VERSION__ && url.startsWith('./assets/') && !url.includes('?') ? `${url}?v=${__ASSET_VERSION__}` : url;
}

/** A stalled connection must end in the retry screen, not in endless waiting. */
const CONFIG_TIMEOUT_MS = 15000;

export async function fetchConfigBundleFromUrl(
    url: string,
    requestedPresetKey?: string,
    demoOverride?: boolean | null
): Promise<ResolvedConfigBundle> {
    const separator = url.includes('?') ? '&' : '?';
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), CONFIG_TIMEOUT_MS);
    try {
        const response = await fetch(`${url}${separator}_t=${Date.now()}`, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) {
            throw new Error(`Failed to load gameconfig from "${url}" (HTTP ${response.status}).`);
        }
        const raw = (await response.json()) as unknown;
        return resolveConfigBundle(raw, requestedPresetKey, demoOverride);
    } finally {
        window.clearTimeout(timer);
    }
}
