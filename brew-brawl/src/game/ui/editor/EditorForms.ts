import {
    ClipboardList,
    Image as ImageIcon,
    Palette,
    Play,
    Plus,
    ReceiptText,
    Swords,
    Tag,
    Upload,
    UserRound,
    Volume2,
    X,
    type IconNode
} from 'lucide';
import type {
    CardCategory,
    CardDef,
    CardEffectType,
    EnemyDef,
    EnemyIntentType,
    GameConfig,
    TaskDef,
    UnlockRuleType
} from '../../types/config';
import type { StudioSceneTarget, UnitAnimState } from '../../types/game';
import { makeLucideIcon } from './lucideIcons';
import {
    createAddRowButton,
    createCollapsibleAdvanced,
    createColorCardField,
    createDangerButton,
    createGroupCard,
    createNumberStepperField,
    createSectionHeader,
    createSelectField,
    createTextField,
    createTextureCanvas,
    createToggleSwitchField,
    el
} from './uiPrimitives';

export type EditorSectionId =
    | 'identity'
    | 'theme'
    | 'cards'
    | 'orders'
    | 'assets'
    | 'rules';

export interface NavSectionMeta {
    id: EditorSectionId;
    label: string;
    icon: IconNode;
    defaultScene?: StudioSceneTarget;
}

export const STUDIO_NAV_SECTIONS: NavSectionMeta[] = [
    { id: 'identity', label: 'Brand & Teks', icon: Tag, defaultScene: 'TitleScene' },
    { id: 'theme', label: 'Tema & Warna', icon: Palette },
    { id: 'cards', label: 'Hero & Kartu', icon: Swords, defaultScene: 'BattleScene' },
    { id: 'orders', label: 'Menu & Monster', icon: ClipboardList, defaultScene: 'OrderBoardScene' },
    { id: 'assets', label: 'Gambar & Audio', icon: ImageIcon },
    { id: 'rules', label: 'Aturan & Struk', icon: ReceiptText, defaultScene: 'ResultScene' }
];

export interface EditorSelectionState {
    section: EditorSectionId;
    identityTab: 'brand' | 'copy';
    orderTab: 'orders' | 'monsters';
    heroSelected: boolean;
    cardIndex: number;
    taskIndex: number;
    enemyIndex: number;
}

export interface JsonScopeBridge {
    label: string;
    extract: (root: Record<string, unknown>) => unknown;
    merge: (root: Record<string, unknown>, updated: unknown) => Record<string, unknown>;
}

function isObj(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function slugifyId(prefix: string, name: string): string {
    const clean = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    return `${prefix}_${clean || Date.now().toString(36)}`;
}

const FRIENDLY_ASSET_LABELS: Record<string, string> = {
    brand_logo: 'Logo Brand Utama',
    bg_title: 'Latar Layar Judul (Portal)',
    bg_board: 'Latar Papan Pesanan',
    bg_battle: 'Latar Arena Default',
    bg_battle_forest: 'Latar Biome Hutan Matcha',
    bg_battle_barren: 'Latar Biome Gurun Sangrai',
    bg_battle_meadow: 'Latar Biome Padang Rumput',
    bg_battle_volcano: 'Latar Biome Gunung Berapi',
    ui_btn_primary: 'Tekstur Tombol Utama',
    ui_btn_secondary: 'Tekstur Tombol Sekunder',
    ui_btn_endturn: 'Tekstur Tombol Akhiri Giliran',
    ui_btn_hud: 'Tekstur Tombol Ikon Atas (HUD)',
    ui_panel: 'Tekstur Panel & Kartu',
    ui_card_frame: 'Bingkai Kartu Fallback',
    ui_card_sheet: 'Sheet Frame Kartu (8 Gaya)',
    ui_receipt_paper: 'Tekstur Kertas Struk',
    portal_isekai: 'Animasi Portal Isekai',
    hero_barista: 'Sprite Tempur Hero',
    hero_barista_portrait: 'Maskot Hero di Meja Counter',
    icon_energy: 'Ikon Energi',
    icon_shield: 'Ikon Perisai (Block)',
    icon_buff: 'Ikon Buff 2x ATK',
    icon_sound_on: 'Ikon Suara Aktif',
    icon_sound_off: 'Ikon Suara Mati',
    icon_back: 'Ikon Tombol Kembali',
    icon_star_filled: 'Ikon Bintang Penuh',
    icon_star_empty: 'Ikon Bintang Kosong',
    icon_check: 'Ikon Centang Selesai',
    intent_attack: 'Ikon Niat Serang',
    intent_heavy: 'Ikon Niat Serangan Kuat',
    intent_block: 'Ikon Niat Bertahan',
    bgm_title: 'Musik Layar Judul',
    bgm_board: 'Musik Papan Pesanan',
    bgm_battle: 'Musik Pertarungan',
    sfx_ui_tap: 'Suara Ketuk Tombol',
    sfx_card_play: 'Suara Main Kartu',
    sfx_hit: 'Suara Serangan Hero',
    sfx_enemy_hit: 'Suara Serangan Monster',
    sfx_block: 'Suara Pasang Perisai',
    sfx_buff: 'Suara Aktifkan Buff',
    sfx_heal: 'Suara Pulih HP',
    sfx_serve: 'Suara Sajikan Menu',
    sfx_victory: 'Suara Menang Shift',
    sfx_defeat: 'Suara Gagal Shift'
};

function getFriendlyAssetName(key: string): string {
    if (FRIENDLY_ASSET_LABELS[key]) return FRIENDLY_ASSET_LABELS[key];
    return key
        .replace(/^(bg_|ui_|icon_|menu_|enemy_|hero_|bgm_|sfx_)/, '')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export interface EditorWorkbenchCallbacks {
    getEditableRoot: () => Record<string, unknown>;
    getNormalized: () => GameConfig;
    commitMutation: (mutator: (draft: Record<string, unknown>) => void) => void;
    drawTexture: (canvas: HTMLCanvasElement, key: string, frameIndex?: number) => void;
    requestImageUpload: (textureKey: string, mode?: 'image' | 'spritesheet') => void;
    previewUnitAnim?: (unit: 'hero' | 'enemy', animName: UnitAnimState) => void;
    previewAudio: (audioKey: string) => void;
    onSectionChanged: (
        section: EditorSectionId,
        targetScene?: StudioSceneTarget,
        sceneOpts?: { taskId?: string; enemyId?: string }
    ) => void;
}

export class NonItEditorController {
    private state: EditorSelectionState = {
        section: 'cards',
        identityTab: 'brand',
        orderTab: 'monsters',
        heroSelected: false,
        cardIndex: 0,
        taskIndex: 0,
        enemyIndex: 0
    };

    private livePreviewHost: HTMLElement | null = null;
    private liveThemeSwatchHost: HTMLElement | null = null;
    private previewAnimTimer: number | null = null;
    private activeUnitAnim: UnitAnimState = 'idle';

    constructor(
        private readonly navRail: HTMLElement,
        private readonly centerPane: HTMLElement,
        private readonly cb: EditorWorkbenchCallbacks
    ) {}

    public setSection(section: EditorSectionId, jumpScene = true): void {
        this.state.section = section;
        this.render(false);
        if (!jumpScene) {
            this.cb.onSectionChanged(section, undefined);
            return;
        }

        const cfg = this.cb.getNormalized();
        if (section === 'orders') {
            if (this.state.orderTab === 'monsters') {
                const enemy = cfg.enemies[this.clampIdx(this.state.enemyIndex, cfg.enemies.length)];
                this.cb.onSectionChanged(section, 'BattleScene', enemy ? { enemyId: enemy.id } : undefined);
            } else {
                this.cb.onSectionChanged(section, 'OrderBoardScene');
            }
            return;
        }

        const meta = STUDIO_NAV_SECTIONS.find((s) => s.id === section);
        this.cb.onSectionChanged(section, meta?.defaultScene);
    }

    public getJsonScope(): JsonScopeBridge {
        const cfg = this.cb.getNormalized();
        switch (this.state.section) {
            case 'cards': {
                if (this.state.heroSelected) {
                    return {
                        label: cfg.hero.name,
                        extract: (root) => root.hero ?? cfg.hero,
                        merge: (root, updated) => ({ ...root, hero: updated })
                    };
                }
                const idx = this.clampIdx(this.state.cardIndex, cfg.cards.length);
                const card = cfg.cards[idx];
                return {
                    label: card?.name ?? 'Kartu',
                    extract: (root) => {
                        const list = Array.isArray(root.cards) ? root.cards : [];
                        return list[idx] ?? card;
                    },
                    merge: (root, updated) => {
                        const list = Array.isArray(root.cards) ? [...root.cards] : [];
                        list[idx] = updated;
                        return { ...root, cards: list };
                    }
                };
            }
            case 'orders': {
                if (this.state.orderTab === 'monsters') {
                    const idx = this.clampIdx(this.state.enemyIndex, cfg.enemies.length);
                    const enemy = cfg.enemies[idx];
                    return {
                        label: enemy?.name ?? 'Monster',
                        extract: (root) => {
                            const list = Array.isArray(root.enemies) ? root.enemies : [];
                            return list[idx] ?? enemy;
                        },
                        merge: (root, updated) => {
                            const list = Array.isArray(root.enemies) ? [...root.enemies] : [];
                            list[idx] = updated;
                            return { ...root, enemies: list };
                        }
                    };
                }
                const idx = this.clampIdx(this.state.taskIndex, cfg.tasks.length);
                const task = cfg.tasks[idx];
                return {
                    label: task?.menuName ?? 'Level',
                    extract: (root) => {
                        const list = Array.isArray(root.tasks) ? root.tasks : [];
                        return list[idx] ?? task;
                    },
                    merge: (root, updated) => {
                        const list = Array.isArray(root.tasks) ? [...root.tasks] : [];
                        list[idx] = updated;
                        return { ...root, tasks: list };
                    }
                };
            }
            case 'identity':
                return {
                    label: 'Brand & Teks',
                    extract: (root) => ({
                        meta: root.meta ?? cfg.meta,
                        ui: {
                            layout: isObj(root.ui) ? root.ui.layout : cfg.ui.layout,
                            copy: isObj(root.ui) ? root.ui.copy : cfg.ui.copy
                        }
                    }),
                    merge: (root, updated) => {
                        if (!isObj(updated)) return root;
                        const prevUi = isObj(root.ui) ? root.ui : {};
                        const nextUi = isObj(updated.ui) ? updated.ui : {};
                        return { ...root, meta: updated.meta ?? root.meta, ui: { ...prevUi, ...nextUi } };
                    }
                };
            case 'theme':
                return {
                    label: 'Tema & Warna',
                    extract: (root) => root.theme ?? cfg.theme,
                    merge: (root, updated) => ({ ...root, theme: updated })
                };
            case 'assets':
                return {
                    label: 'Gambar & Audio',
                    extract: (root) => ({
                        assets: root.assets ?? cfg.assets,
                        audioSettings: root.audioSettings ?? cfg.audioSettings
                    }),
                    merge: (root, updated) => {
                        if (!isObj(updated)) return root;
                        return {
                            ...root,
                            assets: updated.assets ?? root.assets,
                            audioSettings: updated.audioSettings ?? root.audioSettings
                        };
                    }
                };
            case 'rules':
                return {
                    label: 'Aturan & Struk',
                    extract: (root) => ({
                        rules: root.rules ?? cfg.rules,
                        receiptRanks: root.receiptRanks ?? cfg.receiptRanks,
                        defeatRank: root.defeatRank ?? cfg.defeatRank
                    }),
                    merge: (root, updated) => {
                        if (!isObj(updated)) return root;
                        return {
                            ...root,
                            rules: updated.rules ?? root.rules,
                            receiptRanks: updated.receiptRanks ?? root.receiptRanks,
                            defeatRank: updated.defeatRank ?? root.defeatRank
                        };
                    }
                };
        }
    }

    public render(preserveScroll = true): void {
        const scrollTop = preserveScroll ? this.centerPane.scrollTop : 0;
        this.stopSpriteAnimTimer();
        this.renderNavRail();
        this.livePreviewHost = null;
        this.liveThemeSwatchHost = null;
        this.centerPane.innerHTML = '';

        const cfg = this.cb.getNormalized();
        switch (this.state.section) {
            case 'identity':
                this.renderIdentitySection(cfg);
                break;
            case 'theme':
                this.renderThemeSection(cfg);
                break;
            case 'cards':
                this.renderCardsSection(cfg);
                break;
            case 'orders':
                this.renderOrdersMonstersSection(cfg);
                break;
            case 'assets':
                this.renderAssetsSection(cfg);
                break;
            case 'rules':
                this.renderRulesSection(cfg);
                break;
        }

        this.refreshAllCanvases();
        if (preserveScroll) {
            this.centerPane.scrollTop = scrollTop;
        }
    }

    public refreshLivePreviewsOnly(): void {
        const cfg = this.cb.getNormalized();
        if (this.livePreviewHost) {
            if (this.state.section === 'cards') {
                if (this.state.heroSelected) {
                    this.populateSpriteStage(this.livePreviewHost, cfg.hero.spriteKey, 'Karakter Hero', 'hero');
                } else {
                    const card = cfg.cards[this.clampIdx(this.state.cardIndex, cfg.cards.length)];
                    if (card) this.populateWysiwygCard(this.livePreviewHost, card, cfg);
                }
            } else if (this.state.section === 'orders') {
                if (this.state.orderTab === 'monsters') {
                    const enemy = cfg.enemies[this.clampIdx(this.state.enemyIndex, cfg.enemies.length)];
                    if (enemy) this.populateSpriteStage(this.livePreviewHost, enemy.spriteKey, `Sprite: ${enemy.name}`, 'enemy');
                } else {
                    const task = cfg.tasks[this.clampIdx(this.state.taskIndex, cfg.tasks.length)];
                    if (task) this.populateSpriteStage(this.livePreviewHost, task.menuIconKey, `Ikon: ${task.menuName}`);
                }
            }
        }
        if (this.liveThemeSwatchHost) {
            this.populateThemeSwatch(this.liveThemeSwatchHost, cfg);
        }
        this.refreshAllCanvases();
    }

    public refreshAllCanvases(): void {
        this.centerPane.querySelectorAll<HTMLCanvasElement>('canvas[data-tex-key]').forEach((cv) => {
            const key = cv.dataset.texKey;
            if (key) this.cb.drawTexture(cv, key);
        });
    }

    private clampIdx(idx: number, len: number): number {
        if (len <= 0) return 0;
        return Math.max(0, Math.min(len - 1, idx));
    }

    private renderNavRail(): void {
        this.navRail.innerHTML = '';
        this.navRail.appendChild(el('div', 'nav-rail-heading', 'Area Studio'));

        for (const item of STUDIO_NAV_SECTIONS) {
            const btn = el('button', `nav-item${this.state.section === item.id ? ' active' : ''}`);
            btn.type = 'button';
            btn.dataset.nav = item.id;
            btn.append(makeLucideIcon(item.icon, 15), el('span', undefined, item.label));
            btn.addEventListener('click', () => this.setSection(item.id, true));
            this.navRail.appendChild(btn);
        }
    }

    // --- 1. BRAND & TEKS ---

    private renderIdentitySection(cfg: GameConfig): void {
        this.centerPane.appendChild(
            createSectionHeader(
                'Identitas & Bahasa',
                'Judul Game, Fitur Visual & Teks Layar',
                'Preview otomatis mengikuti area yang dipilih'
            )
        );

        const subBar = el('div', 'sub-switch-bar');
        const tabBrand = el(
            'button',
            `sub-switch-btn${this.state.identityTab === 'brand' ? ' active' : ''}`,
            'Brand & Tampilan'
        );
        tabBrand.type = 'button';
        tabBrand.addEventListener('click', () => {
            this.state.identityTab = 'brand';
            this.render(false);
        });
        const tabCopy = el(
            'button',
            `sub-switch-btn${this.state.identityTab === 'copy' ? ' active' : ''}`,
            'Semua Teks & Tombol'
        );
        tabCopy.type = 'button';
        tabCopy.addEventListener('click', () => {
            this.state.identityTab = 'copy';
            this.render(false);
        });
        subBar.append(tabBrand, tabCopy);
        this.centerPane.appendChild(subBar);

        if (this.state.identityTab === 'brand') {
            const brandGroup = createGroupCard('Identitas Brand / Kampanye');
            const grid = el('div', 'form-grid');
            grid.append(
                createTextField('Nama Brand / Kafe', cfg.meta.brandName, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'meta').brandName = val;
                    })
                ),
                createTextField('Label Badge Atas', cfg.meta.brandTag, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'meta').brandTag = val;
                    })
                ),
                createTextField('Judul Utama Game', cfg.meta.gameTitle, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'meta').gameTitle = val;
                    })
                ),
                createTextField('Subjudul', cfg.meta.subtitle, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'meta').subtitle = val;
                    })
                )
            );
            brandGroup.appendChild(grid);

            const layoutGroup = createGroupCard('Fitur Layar (Aktif / Nonaktifkan)');
            layoutGroup.append(
                createToggleSwitchField(
                    'Lingkaran Portal di Layar Awal',
                    cfg.ui.layout.title.showPortalRing,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'title').showPortalRing = val;
                        })
                ),
                createToggleSwitchField(
                    'Panduan 3 Langkah di Layar Awal',
                    cfg.ui.layout.title.showMicroGuide,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'title').showMicroGuide = val;
                        })
                ),
                createToggleSwitchField(
                    'Maskot Interaktif di Layar Awal',
                    cfg.ui.layout.title.mascot.interactive,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            const t = this.ensureObj(lay, 'title');
                            this.ensureObj(t, 'mascot').interactive = val;
                        }),
                    'Bubble chat hanya muncul penuh saat maskot ditekan (idle tampil "...")'
                ),
                createToggleSwitchField(
                    'Aura Dinamis Maskot Layar Awal',
                    cfg.ui.layout.title.mascot.showAura,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            const t = this.ensureObj(lay, 'title');
                            this.ensureObj(t, 'mascot').showAura = val;
                        })
                ),
                createToggleSwitchField(
                    'Papan Daftar Pesanan (Order Board)',
                    cfg.ui.layout.orderBoard.enableOrderBoard,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'orderBoard').enableOrderBoard = val;
                        }),
                    'Jika dimatikan, pemain langsung masuk ke pertarungan pertama'
                ),
                createToggleSwitchField(
                    'Bintang Kesulitan & Preview Monster di Tiket',
                    cfg.ui.layout.orderBoard.showEnemyPreview,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            const ob = this.ensureObj(lay, 'orderBoard');
                            ob.showEnemyPreview = val;
                            ob.showDifficultyStars = val;
                        })
                ),
                createToggleSwitchField(
                    'Teks Petunjuk Bantuan di Battle',
                    cfg.ui.layout.battle.showHelperStrip,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'battle').showHelperStrip = val;
                        })
                ),
                createSelectField(
                    'Model Tangan Kartu (Combat Hand)',
                    cfg.ui.layout.battle.handMode,
                    [
                        { value: 'fan', label: 'Kipas Melengkung (Slay the Spire / Mobile)' },
                        { value: 'grid', label: 'Grid 2×2 Klasik' }
                    ],
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'battle').handMode = val === 'grid' ? 'grid' : 'fan';
                        })
                )
            );

            const advGrid = el('div', 'form-grid');
            advGrid.append(
                createNumberStepperField('Skala Karakter Hero', cfg.ui.layout.battle.heroScale, 0.5, 2, 0.1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').heroScale = Number(val.toFixed(2));
                    })
                ),
                createNumberStepperField('Skala Monster', cfg.ui.layout.battle.enemyScale, 0.5, 2, 0.1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').enemyScale = Number(val.toFixed(2));
                    })
                ),
                createNumberStepperField('Skala Kartu Kipas (1.8-3.0)', cfg.ui.layout.battle.fanCardScale, 1.8, 3.0, 0.1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').fanCardScale = Number(val.toFixed(2));
                    })
                ),
                createNumberStepperField('Sudut Kipas per Kartu (°)', cfg.ui.layout.battle.fanAngleStep, 0, 10, 0.5, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').fanAngleStep = Number(val.toFixed(1));
                    })
                ),
                createNumberStepperField('Jumlah Kolom Grid (1-3)', cfg.ui.layout.battle.handColumns, 1, 3, 1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').handColumns = Math.max(1, Math.min(3, Math.round(val)));
                    })
                )
            );

            this.centerPane.append(
                brandGroup,
                layoutGroup,
                createCollapsibleAdvanced('Pengaturan Skala & Tata Letak Lanjutan', [advGrid])
            );
            return;
        }

        // Copywriting tab
        const c = cfg.ui.copy;
        const groups: Array<{ title: string; fields: Array<{ key: keyof typeof c; label: string }> }> = [
            {
                title: 'Layar Awal (Portal)',
                fields: [
                    { key: 'tagline', label: 'Tagline Utama' },
                    { key: 'portalTapHint', label: 'Petunjuk Tap Portal' },
                    { key: 'startButton', label: 'Teks Tombol Mulai' },
                    { key: 'tutorialButton', label: 'Teks Tombol Tutorial' }
                ]
            },
            {
                title: 'Papan Pesanan (Order Board)',
                fields: [
                    { key: 'taskBoardTitle', label: 'Judul Papan' },
                    { key: 'taskBoardHint', label: 'Subjudul Petunjuk' },
                    { key: 'taskCtaPlay', label: 'Tombol Main' },
                    { key: 'taskCtaReplay', label: 'Tombol Ulangi' },
                    { key: 'taskCtaDone', label: 'Label Selesai' },
                    { key: 'taskCtaLocked', label: 'Label Terkunci' },
                    { key: 'backToTitleButton', label: 'Tombol Kembali' }
                ]
            },
            {
                title: 'Arena Pertarungan (Battle)',
                fields: [
                    { key: 'energyLabel', label: 'Label Energi' },
                    { key: 'endTurnButton', label: 'Tombol Akhiri Giliran' },
                    { key: 'turnBannerPlayer', label: 'Banner Giliranmu' },
                    { key: 'turnBannerEnemy', label: 'Banner Monster Menyerang' },
                    { key: 'helperDefault', label: 'Pesan Bantuan Default' },
                    { key: 'helperNoEnergy', label: 'Pesan Energi Habis' }
                ]
            },
            {
                title: 'Layar Struk / Hasil',
                fields: [
                    { key: 'victoryTitle', label: 'Judul Menang' },
                    { key: 'defeatTitle', label: 'Judul Kalah' },
                    { key: 'receiptStampVictory', label: 'Stempel Struk Menang' },
                    { key: 'receiptStampDefeat', label: 'Stempel Struk Kalah' },
                    { key: 'receiptHeader', label: 'Header Struk' },
                    { key: 'receiptFooter', label: 'Ucapan Penutup Struk' },
                    { key: 'nextOrderDirectButton', label: 'Tombol Order Berikutnya' },
                    { key: 'nextTaskButton', label: 'Tombol Ambil Order Lain' },
                    { key: 'retryButton', label: 'Tombol Coba Lagi' }
                ]
            }
        ];

        for (const grp of groups) {
            const box = createGroupCard(grp.title);
            const grid = el('div', 'form-grid');
            for (const f of grp.fields) {
                const val = c[f.key];
                if (typeof val !== 'string') continue;
                    grid.appendChild(
                    createTextField(f.label, val, (next) =>
                        this.cb.commitMutation((d) => {
                            const ui = this.ensureObj(d, 'ui');
                            this.ensureObj(ui, 'copy')[f.key] = next;
                            if (f.key === 'portalInviteQuote') {
                                const lay = this.ensureObj(ui, 'layout');
                                const t = this.ensureObj(lay, 'title');
                                const m = this.ensureObj(t, 'mascot');
                                const prevQuotes = Array.isArray(m.quotes) ? [...(m.quotes as string[])] : [];
                                if (next.trim()) {
                                    prevQuotes[0] = next;
                                    m.quotes = prevQuotes;
                                }
                            }
                        })
                    )
                );
            }
            box.appendChild(grid);
            this.centerPane.appendChild(box);
        }

        // Mascot Interactive Bubble Quotes Editor (Non-IT friendly list)
        const mascotCfg = cfg.ui.layout.title.mascot;
        const mascotBox = createGroupCard('Dialog Interaktif Maskot (Saat Ditekan)');
        const mMetaGrid = el('div', 'form-grid');
        mMetaGrid.append(
            createTextField('Teks Bubble Saat Diam (Idle)', mascotCfg.idleHintText, (val) =>
                this.cb.commitMutation((d) => {
                    const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                    const t = this.ensureObj(lay, 'title');
                    this.ensureObj(t, 'mascot').idleHintText = val || '...';
                })
            ),
            createNumberStepperField(
                'Tutup Otomatis Setelah (Detik)',
                Number((mascotCfg.autoCollapseMs / 1000).toFixed(1)),
                0,
                15,
                0.5,
                (sec) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        const t = this.ensureObj(lay, 'title');
                        this.ensureObj(t, 'mascot').autoCollapseMs = Math.max(0, Math.round(sec * 1000));
                    }),
                'Isi 0 agar dialog tetap terbuka sampai ditekan lagi'
            )
        );
        const quoteList = el('div', 'subitem-list');
        mascotCfg.quotes.forEach((qText, qIdx) => {
            const row = el('div', 'subitem-row');
            const input = el('input', 'field-input');
            input.type = 'text';
            input.value = qText;
            input.placeholder = `Dialog sapaan / tips #${qIdx + 1}`;
            input.addEventListener('input', () =>
                this.cb.commitMutation((d) => {
                    const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                    const t = this.ensureObj(lay, 'title');
                    const m = this.ensureObj(t, 'mascot');
                    const arr = Array.isArray(m.quotes) ? [...(m.quotes as string[])] : [...mascotCfg.quotes];
                    arr[qIdx] = input.value;
                    m.quotes = arr;
                })
            );
            const del = createDangerButton('Hapus', () => {
                if (mascotCfg.quotes.length <= 1) return;
                this.cb.commitMutation((d) => {
                    const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                    const t = this.ensureObj(lay, 'title');
                    const m = this.ensureObj(t, 'mascot');
                    const arr = Array.isArray(m.quotes) ? [...(m.quotes as string[])] : [...mascotCfg.quotes];
                    arr.splice(qIdx, 1);
                    m.quotes = arr;
                });
                this.render();
            });
            del.disabled = mascotCfg.quotes.length <= 1;
            row.append(el('span', 'rank-index-badge', `#${qIdx + 1}`), input, del);
            quoteList.appendChild(row);
        });
        mascotBox.append(
            mMetaGrid,
            quoteList,
            createAddRowButton('Tambah Dialog Maskot', () => {
                this.cb.commitMutation((d) => {
                    const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                    const t = this.ensureObj(lay, 'title');
                    const m = this.ensureObj(t, 'mascot');
                    const arr = Array.isArray(m.quotes) ? [...(m.quotes as string[])] : [...mascotCfg.quotes];
                    arr.push('Ayo pilih order di papan dan racik menu terbaikmu!');
                    m.quotes = arr;
                });
                this.render();
            })
        );
        this.centerPane.appendChild(mascotBox);
    }

    // --- 2. TEMA & WARNA ---

    private renderThemeSection(cfg: GameConfig): void {
        this.centerPane.appendChild(
            createSectionHeader(
                'Tema Visual Game',
                'Palet Warna Brand & Contoh Komponen',
                'Warna Studio tetap netral agar warna game terlihat akurat'
            )
        );

        const split = el('div', 'theme-split');
        const leftCol = el('div', 'subitem-list');

        const p = cfg.theme.palette;
        const mainColors: Array<{ key: keyof typeof p; label: string }> = [
            { key: 'primary', label: 'Warna Aksi Utama (Tombol & Judul)' },
            { key: 'accent', label: 'Warna Sorotan (Energi & Badge PTS)' },
            { key: 'panelBg', label: 'Latar Kartu, Panel & Struk' },
            { key: 'bgStageTop', label: 'Latar Atas Arena' },
            { key: 'cardAttack', label: 'Kartu Serang (Merah)' },
            { key: 'cardDefend', label: 'Kartu Bertahan (Biru)' },
            { key: 'cardUtility', label: 'Kartu Pulih / Bantu' }
        ];

        for (const item of mainColors) {
            leftCol.appendChild(
                createColorCardField(item.label, p[item.key], (hex) => {
                    this.cb.commitMutation((d) => {
                        const theme = this.ensureObj(d, 'theme');
                        this.ensureObj(theme, 'palette')[item.key] = hex;
                    });
                })
            );
        }

        const advColorsGrid = el('div', 'form-grid');
        const extraColors: Array<{ key: keyof typeof p; label: string }> = [
            { key: 'primaryDark', label: 'Warna Utama Gelap' },
            { key: 'secondary', label: 'Warna Sekunder (Area Kartu)' },
            { key: 'bgStageBottom', label: 'Gradasi Bawah Arena' },
            { key: 'hpBarHero', label: 'Bar HP Hero' },
            { key: 'hpBarEnemy', label: 'Bar HP Monster' }
        ];
        for (const item of extraColors) {
            advColorsGrid.appendChild(
                createColorCardField(item.label, p[item.key], (hex) => {
                    this.cb.commitMutation((d) => {
                        const theme = this.ensureObj(d, 'theme');
                        this.ensureObj(theme, 'palette')[item.key] = hex;
                    });
                })
            );
        }
        leftCol.appendChild(createCollapsibleAdvanced('Warna Lanjutan (HP Bar & Gradasi)', [advColorsGrid]));

        const rightCol = el('div', 'wysiwyg-controls-col');
        const swatchWrap = el('div');
        this.liveThemeSwatchHost = swatchWrap;
        this.populateThemeSwatch(swatchWrap, cfg);

        // Tier 2: Non-IT Typography Selector (Display/Hero Font vs Body/Description Font)
        const typoGroup = createGroupCard('Tipografi Game (Judul vs Deskripsi)');
        const displayOptions = [
            { value: 'Silkscreen', label: 'Silkscreen — Pixel Retro (Cocok untuk Judul & Angka)' },
            { value: 'sans-serif', label: 'Sans-Serif OS — Modern Bersih' },
            { value: 'serif', label: 'Serif — Editorial Klasik' },
            { value: 'monospace', label: 'Monospace — Gaya Terminal' }
        ];
        if (!displayOptions.some((o) => o.value === cfg.theme.typography.fontFamily)) {
            displayOptions.unshift({
                value: cfg.theme.typography.fontFamily,
                label: `${cfg.theme.typography.fontFamily} (Custom)`
            });
        }
        const bodyOptions = [
            { value: 'sans-serif', label: 'Sans-Serif — Bersih & Mudah Dibaca (Disarankan)' },
            { value: 'serif', label: 'Serif — Klasik Hangat' },
            { value: 'monospace', label: 'Monospace — Teknis' },
            { value: 'Silkscreen', label: 'Silkscreen — Pixel (Hanya untuk teks sangat singkat)' }
        ];
        if (cfg.theme.typography.bodyFontFamily && !bodyOptions.some((o) => o.value === cfg.theme.typography.bodyFontFamily)) {
            bodyOptions.unshift({
                value: cfg.theme.typography.bodyFontFamily,
                label: `${cfg.theme.typography.bodyFontFamily} (Custom)`
            });
        }

        const typoSelectGrid = el('div', 'form-grid');
        typoSelectGrid.append(
            createSelectField('Font Judul, Angka & Tombol', cfg.theme.typography.fontFamily, displayOptions, (val) =>
                this.cb.commitMutation((d) => {
                    const theme = this.ensureObj(d, 'theme');
                    const typo = this.ensureObj(theme, 'typography');
                    typo.fontFamily = val;
                    if (val !== 'Silkscreen') {
                        typo.fontUrl = '';
                    } else if (!typo.fontUrl) {
                        typo.fontUrl = './assets/fonts/Silkscreen-Regular.ttf';
                    }
                })
            ),
            createSelectField(
                'Font Deskripsi, Tips & Dialog',
                cfg.theme.typography.bodyFontFamily || 'sans-serif',
                bodyOptions,
                (val) =>
                    this.cb.commitMutation((d) => {
                        const theme = this.ensureObj(d, 'theme');
                        this.ensureObj(theme, 'typography').bodyFontFamily = val;
                    })
            )
        );
        typoGroup.append(
            typoSelectGrid,
            el(
                'div',
                'field-hint',
                'Tips: Gunakan Silkscreen untuk Judul/Tombol dan Sans-Serif untuk deskripsi agar nyaman dibaca di HP.'
            )
        );

        // Tier 2: Dynamic Button Style & Sizing Controls
        const btnGroup = createGroupCard('Gaya & Ukuran Tombol Game');
        const comps = cfg.ui.components;
        const btnGrid = el('div', 'form-grid');
        btnGrid.append(
            createColorCardField('Warna Dasar Tombol Utama', comps.primaryButton.states.idleTint, (hex) =>
                this.cb.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    const c = this.ensureObj(this.ensureObj(ui, 'components'), 'primaryButton');
                    this.ensureObj(c, 'states').idleTint = hex;
                })
            ),
            createColorCardField('Warna Teks Tombol Utama', comps.primaryButton.textColor, (hex) =>
                this.cb.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    this.ensureObj(this.ensureObj(ui, 'components'), 'primaryButton').textColor = hex;
                })
            ),
            createNumberStepperField('Ukuran Teks Tombol Utama', comps.primaryButton.fontSize, 14, 34, 1, (val) =>
                this.cb.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    this.ensureObj(this.ensureObj(ui, 'components'), 'primaryButton').fontSize = Math.round(val);
                })
            ),
            createColorCardField('Warna Dasar Tombol Sekunder', comps.secondaryButton.states.idleTint, (hex) =>
                this.cb.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    const c = this.ensureObj(this.ensureObj(ui, 'components'), 'secondaryButton');
                    this.ensureObj(c, 'states').idleTint = hex;
                })
            ),
            createColorCardField('Warna Teks Tombol Sekunder', comps.secondaryButton.textColor, (hex) =>
                this.cb.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    this.ensureObj(this.ensureObj(ui, 'components'), 'secondaryButton').textColor = hex;
                })
            ),
            createNumberStepperField('Ukuran Teks Tombol Sekunder', comps.secondaryButton.fontSize, 14, 28, 1, (val) =>
                this.cb.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    this.ensureObj(this.ensureObj(ui, 'components'), 'secondaryButton').fontSize = Math.round(val);
                })
            ),
            createColorCardField('Tombol Akhiri Giliran (Normal)', comps.endTurnButton.states.idleTint, (hex) =>
                this.cb.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    const c = this.ensureObj(this.ensureObj(ui, 'components'), 'endTurnButton');
                    this.ensureObj(c, 'states').idleTint = hex;
                })
            ),
            createColorCardField(
                'Tombol Akhiri Giliran (Siap/Energi Habis)',
                comps.endTurnButton.readyBgTint || cfg.theme.palette.success,
                (hex) =>
                    this.cb.commitMutation((d) => {
                        const ui = this.ensureObj(d, 'ui');
                        this.ensureObj(this.ensureObj(ui, 'components'), 'endTurnButton').readyBgTint = hex;
                    })
            ),
            createNumberStepperField('Ukuran Teks Akhiri Giliran', comps.endTurnButton.fontSize, 14, 26, 1, (val) =>
                this.cb.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    this.ensureObj(this.ensureObj(ui, 'components'), 'endTurnButton').fontSize = Math.round(val);
                })
            )
        );
        btnGroup.appendChild(btnGrid);

        const fontAdvGrid = el('div', 'form-grid');
        fontAdvGrid.append(
            createTextField('Custom Nama Font Judul', cfg.theme.typography.fontFamily, (val) =>
                this.cb.commitMutation((d) => {
                    const theme = this.ensureObj(d, 'theme');
                    this.ensureObj(theme, 'typography').fontFamily = val;
                })
            ),
            createTextField('Path File Font Judul (.ttf/.woff2)', cfg.theme.typography.fontUrl, (val) =>
                this.cb.commitMutation((d) => {
                    const theme = this.ensureObj(d, 'theme');
                    this.ensureObj(theme, 'typography').fontUrl = val;
                }), { mono: true }
            ),
            createTextField('Custom Font Deskripsi', cfg.theme.typography.bodyFontFamily, (val) =>
                this.cb.commitMutation((d) => {
                    const theme = this.ensureObj(d, 'theme');
                    this.ensureObj(theme, 'typography').bodyFontFamily = val;
                })
            ),
            createTextField('Path File Font Deskripsi (.ttf/.woff2)', cfg.theme.typography.bodyFontUrl, (val) =>
                this.cb.commitMutation((d) => {
                    const theme = this.ensureObj(d, 'theme');
                    this.ensureObj(theme, 'typography').bodyFontUrl = val;
                }), { mono: true }
            )
        );
        rightCol.append(
            swatchWrap,
            typoGroup,
            btnGroup,
            createCollapsibleAdvanced('Tipografi Custom Lanjutan (File Font Lokal/CDN)', [fontAdvGrid])
        );

        split.append(leftCol, rightCol);
        this.centerPane.appendChild(split);
    }

    private populateThemeSwatch(container: HTMLElement, cfg: GameConfig): void {
        const p = cfg.theme.palette;
        const comps = cfg.ui.components;
        const displayFont = cfg.theme.typography.fontFamily
            ? `"${cfg.theme.typography.fontFamily}", ${cfg.theme.typography.fallbackFont || 'monospace'}`
            : 'monospace';
        const bodyFont = cfg.theme.typography.bodyFontFamily || 'sans-serif';

        container.innerHTML = '';
        const box = el('div', 'theme-live-swatch-box');
        box.style.background = `linear-gradient(180deg, ${p.bgStageTop}, ${p.bgStageBottom})`;

        box.appendChild(el('div', 'wb-kicker', 'Contoh Komponen Real-Time'));

        const ticket = el('div', 'swatch-ticket');
        ticket.style.backgroundColor = p.panelBg;
        ticket.style.color = p.textPrimary;

        const top = el('div', 'swatch-ticket-top');
        const menuTitleEl = el('span', undefined, cfg.tasks[0]?.menuName ?? 'Pesanan 1');
        menuTitleEl.style.fontFamily = displayFont;
        const scoreUnit = cfg.ui.copy.receiptLabels.scoreUnit || 'PTS';
        const pts = el('span', 'swatch-pts-badge', `+${cfg.tasks[0]?.rewardPoints ?? 150} ${scoreUnit}`);
        pts.style.backgroundColor = p.accent;
        pts.style.color = p.ink;
        pts.style.fontFamily = displayFont;
        top.append(menuTitleEl, pts);

        const bodySample = el('div', 'field-hint', cfg.tasks[0]?.flavorText || 'Contoh deskripsi pesanan yang bersih dan mudah dibaca.');
        bodySample.style.fontFamily = bodyFont;
        bodySample.style.color = p.textMuted;

        const hpTrack = el('div', 'swatch-hp-track');
        const hpFill = el('div', 'swatch-hp-fill');
        hpFill.style.backgroundColor = p.hpBarHero;
        hpTrack.appendChild(hpFill);
        ticket.append(top, bodySample, hpTrack);

        const btn = el('div', 'swatch-cta-preview', cfg.ui.copy.startButton || 'MULAI');
        btn.style.backgroundColor = comps.primaryButton.states.idleTint !== '#FFFFFF'
            ? comps.primaryButton.states.idleTint
            : p.primary;
        btn.style.color = comps.primaryButton.textColor || p.textLight;
        btn.style.fontFamily = displayFont;

        const secBtn = el('div', 'swatch-cta-preview', cfg.ui.copy.tutorialButton || 'TUTORIAL');
        secBtn.style.backgroundColor = comps.secondaryButton.states.idleTint !== '#FFFFFF'
            ? comps.secondaryButton.states.idleTint
            : p.secondary;
        secBtn.style.color = comps.secondaryButton.textColor || p.textPrimary;
        secBtn.style.fontFamily = displayFont;

        box.append(ticket, btn, secBtn);
        container.appendChild(box);
    }

    // --- 3. HERO & KARTU ---

    private renderCardsSection(cfg: GameConfig): void {
        this.centerPane.appendChild(
            createSectionHeader(
                'Karakter & Skill Pemain',
                'Susunan Deck & Efek Kartu',
                'Klik kartu atau hero untuk edit & uji langsung'
            )
        );

        this.state.cardIndex = this.clampIdx(this.state.cardIndex, cfg.cards.length);

        const strip = el('div', 'visual-strip-block');
        strip.appendChild(el('div', 'strip-section-label', `Pilih Item (${cfg.cards.length} Kartu + 1 Hero)`));

        const grid = el('div', 'visual-card-grid');

        const heroTile = el('button', `visual-tile${this.state.heroSelected ? ' active' : ''}`);
        heroTile.type = 'button';
        const heroTop = el('div', 'visual-tile-top');
        const heroStripe = el('span', 'tile-stripe');
        heroStripe.style.backgroundColor = cfg.theme.palette.primary;
        const heroBadge = el('span', 'tile-cost-badge');
        heroBadge.appendChild(makeLucideIcon(UserRound, 12));
        heroTop.append(heroStripe, heroBadge);

        const heroWrap = el('div', 'tile-canvas-wrap');
        heroWrap.appendChild(createTextureCanvas(cfg.hero.spriteKey, 46));
        heroTile.append(heroTop, heroWrap, el('div', 'tile-name', cfg.hero.name), el('div', 'tile-meta', `HP ${cfg.hero.maxHp} • Hero`));
        heroTile.addEventListener('click', () => {
            this.state.heroSelected = true;
            this.render(false);
        });
        grid.appendChild(heroTile);

        cfg.cards.forEach((card, idx) => {
            const tile = el('button', `visual-tile${!this.state.heroSelected && this.state.cardIndex === idx ? ' active' : ''}`);
            tile.type = 'button';
            const cardColor = this.getCardColor(cfg, card);

            const top = el('div', 'visual-tile-top');
            const stripe = el('span', 'tile-stripe');
            stripe.style.backgroundColor = cardColor;
            top.append(stripe, el('span', 'tile-cost-badge', String(card.cost)));

            const iconWrap = el('div', 'tile-canvas-wrap');
            iconWrap.appendChild(createTextureCanvas(card.iconKey, 44));

            const statEl = el('div', 'tile-meta', card.shortLabel || card.category);
            statEl.style.color = cardColor;

            tile.append(top, iconWrap, el('div', 'tile-name', card.name), statEl);
            tile.addEventListener('click', () => {
                this.state.heroSelected = false;
                this.state.cardIndex = idx;
                this.render(false);
            });
            grid.appendChild(tile);
        });

        const addTile = el('button', 'visual-add-tile');
        addTile.type = 'button';
        addTile.append(makeLucideIcon(Plus, 20), el('span', undefined, 'Tambah Kartu'));
        addTile.addEventListener('click', () => this.addNewCard());
        grid.appendChild(addTile);

        strip.appendChild(grid);
        this.centerPane.appendChild(strip);

        const split = el('div', 'wysiwyg-split');
        const previewCol = el('div', 'wysiwyg-preview-col');
        const previewSlot = el('div');
        this.livePreviewHost = previewSlot;
        const controlsCol = el('div', 'wysiwyg-controls-col');

        if (this.state.heroSelected) {
            this.populateSpriteStage(previewSlot, cfg.hero.spriteKey, 'Karakter Hero', 'hero');
            const sheetBtn = el('button', 'icon-action-btn');
            sheetBtn.type = 'button';
            sheetBtn.append(makeLucideIcon(Upload, 14), el('span', undefined, 'Upload Spritesheet'));
            sheetBtn.addEventListener('click', () => this.cb.requestImageUpload(cfg.hero.spriteKey, 'spritesheet'));
            const uploadBtn = el('button', 'icon-action-btn');
            uploadBtn.type = 'button';
            uploadBtn.append(makeLucideIcon(Upload, 14), el('span', undefined, 'Ganti Gambar Statis'));
            uploadBtn.addEventListener('click', () => this.cb.requestImageUpload(cfg.hero.spriteKey, 'image'));
            previewCol.append(previewSlot, sheetBtn, uploadBtn);
            this.buildHeroControls(controlsCol, cfg);
        } else {
            const card = cfg.cards[this.state.cardIndex];
            if (card) {
                this.populateWysiwygCard(previewSlot, card, cfg);
                const uploadBtn = el('button', 'icon-action-btn');
                uploadBtn.type = 'button';
                uploadBtn.append(makeLucideIcon(Upload, 14), el('span', undefined, 'Ganti Ikon Kartu'));
                uploadBtn.addEventListener('click', () => this.cb.requestImageUpload(card.iconKey));
                previewCol.append(previewSlot, uploadBtn);
                this.buildCardControls(controlsCol, cfg, this.state.cardIndex, card);
            }
        }

        split.append(previewCol, controlsCol);
        this.centerPane.appendChild(split);
    }

    private populateWysiwygCard(container: HTMLElement, card: CardDef, cfg: GameConfig): void {
        container.innerHTML = '';
        container.appendChild(el('div', 'wysiwyg-col-label', 'Pratinjau Kartu Live'));

        const color = this.getCardColor(cfg, card);
        const box = el('div', 'wysiwyg-pixel-card');
        box.style.backgroundColor = cfg.theme.palette.panelBg;
        box.style.color = cfg.theme.palette.textPrimary;

        const stripe = el('div', 'wysiwyg-card-stripe');
        stripe.style.backgroundColor = color;

        const head = el('div', 'wysiwyg-card-head');
        head.append(el('span', 'wysiwyg-card-title', card.name), el('span', 'wysiwyg-card-cost', String(card.cost)));

        const mid = el('div', 'wysiwyg-card-mid');
        const iconBox = el('div', 'wysiwyg-icon-box');
        iconBox.style.backgroundColor = cfg.theme.palette.secondary;
        iconBox.appendChild(createTextureCanvas(card.iconKey, 36));
        const statPill = el('div', 'wysiwyg-stat-pill', card.shortLabel || '-');
        statPill.style.backgroundColor = color;
        mid.append(iconBox, statPill);

        box.append(stripe, head, mid, el('p', 'wysiwyg-card-desc', card.description || '-'));
        container.appendChild(box);
    }

    private stopSpriteAnimTimer(): void {
        if (this.previewAnimTimer !== null) {
            window.clearInterval(this.previewAnimTimer);
            this.previewAnimTimer = null;
        }
    }

    private populateSpriteStage(
        container: HTMLElement,
        textureKey: string,
        label: string,
        unitKind?: 'hero' | 'enemy'
    ): void {
        this.stopSpriteAnimTimer();
        container.innerHTML = '';
        container.appendChild(el('div', 'wysiwyg-col-label', label));
        const stage = el('div', 'wysiwyg-sprite-stage');
        const cv = createTextureCanvas(textureKey, 132);
        stage.appendChild(cv);
        container.appendChild(stage);

        if (!unitKind) return;

        const cfg = this.cb.getNormalized();
        const sheet = cfg.assets.spritesheets[textureKey];
        const anims = sheet?.animations;

        const bar = el('div', 'anim-preview-bar');
        const states: Array<{ id: UnitAnimState; label: string }> = [
            { id: 'idle', label: 'Idle' },
            { id: 'attack', label: 'Serang' },
            { id: 'hit', label: 'Hit' },
            { id: 'dead', label: 'Mati' }
        ];

        const playLocalAnim = (animName: UnitAnimState) => {
            this.stopSpriteAnimTimer();
            this.activeUnitAnim = animName;
            bar.querySelectorAll<HTMLButtonElement>('.anim-state-btn').forEach((b) => {
                b.classList.toggle('active', b.dataset.anim === animName);
            });
            this.cb.previewUnitAnim?.(unitKind, animName);

            const animDef = anims?.[animName] ?? (animName === 'dead' ? anims?.ko : undefined);
            if (!animDef) {
                this.cb.drawTexture(cv, textureKey, 0);
                return;
            }

            let cur = animDef.start;
            this.cb.drawTexture(cv, textureKey, cur);
            const intervalMs = Math.max(70, Math.round(1000 / Math.max(1, animDef.frameRate)));
            this.previewAnimTimer = window.setInterval(() => {
                if (!cv.isConnected) {
                    this.stopSpriteAnimTimer();
                    return;
                }
                if (cur < animDef.end) {
                    cur += 1;
                    this.cb.drawTexture(cv, textureKey, cur);
                } else if (animDef.repeat === -1) {
                    cur = animDef.start;
                    this.cb.drawTexture(cv, textureKey, cur);
                } else {
                    this.stopSpriteAnimTimer();
                }
            }, intervalMs);
        };

        states.forEach((st) => {
            const btn = el('button', `anim-state-btn${this.activeUnitAnim === st.id ? ' active' : ''}`, st.label);
            btn.type = 'button';
            btn.dataset.anim = st.id;
            btn.addEventListener('click', () => playLocalAnim(st.id));
            bar.appendChild(btn);
        });
        container.appendChild(bar);
        playLocalAnim(this.activeUnitAnim);
    }

    private getCharacterSpriteOptions(cfg: GameConfig): Array<{ value: string; label: string }> {
        const known = new Set<string>([
            'hero_barista',
            'enemy_bean_grizzly',
            'enemy_leaf_slime',
            'enemy_butter_golem',
            'enemy_chashu_boar',
            'enemy_nori_kraken',
            cfg.hero.spriteKey,
            ...cfg.enemies.map((e) => e.spriteKey),
            ...Object.keys(cfg.assets.spritesheets)
        ]);
        return Array.from(known)
            .filter((key) => Boolean(key) && !key.startsWith('portal_') && !key.startsWith('ui_'))
            .map((key) => {
                const hasAnim = Boolean(cfg.assets.spritesheets[key]);
                return { value: key, label: hasAnim ? `${key} (Animasi 4-State)` : key };
            });
    }

    private buildSpritesheetTechFields(cfg: GameConfig, targetKey: string): HTMLElement {
        const sheet = cfg.assets.spritesheets[targetKey];
        const wrap = el('div', 'subitem-list');
        if (!sheet) {
            wrap.appendChild(
                el(
                    'div',
                    'field-hint',
                    'Unit ini memakai gambar statis 1 frame. Klik "Upload Spritesheet" untuk mengaktifkan animasi Idle, Serang, Hit, dan Mati.'
                )
            );
            return wrap;
        }

        const mutateSheet = (fn: (s: Record<string, unknown>) => void) => {
            this.cb.commitMutation((d) => {
                const assets = this.ensureObj(d, 'assets');
                const sheets = this.ensureObj(assets, 'spritesheets');
                const cur = this.ensureObj(sheets, targetKey);
                fn(cur);
            });
        };

        const row1 = el('div', 'form-grid');
        row1.append(
            createTextField(
                'URL Spritesheet Animasi',
                sheet.url,
                (val) => mutateSheet((s) => { s.url = val; }),
                { fullSpan: true, mono: true }
            ),
            createNumberStepperField('Lebar Frame (px)', sheet.frameWidth, 8, 512, 8, (val) =>
                mutateSheet((s) => { s.frameWidth = Math.max(8, Math.round(val)); })
            ),
            createNumberStepperField('Tinggi Frame (px)', sheet.frameHeight, 8, 512, 8, (val) =>
                mutateSheet((s) => { s.frameHeight = Math.max(8, Math.round(val)); })
            )
        );
        wrap.appendChild(row1);

        const anims = sheet.animations ?? {};
        const animDefs: Array<{ key: UnitAnimState; label: string }> = [
            { key: 'idle', label: 'Animasi Idle' },
            { key: 'attack', label: 'Animasi Serang' },
            { key: 'hit', label: 'Animasi Hit' },
            { key: 'dead', label: 'Animasi Mati' }
        ];
        const animGrid = el('div', 'form-grid');
        animDefs.forEach((a) => {
            const cur = anims[a.key] ?? { start: 0, end: 0, frameRate: 8, repeat: a.key === 'idle' ? -1 : 0 };
            animGrid.append(
                createNumberStepperField(`${a.label} (Frame Awal)`, cur.start, 0, 99, 1, (val) =>
                    mutateSheet((s) => {
                        const aMap = this.ensureObj(s, 'animations');
                        const entry = this.ensureObj(aMap, a.key);
                        entry.start = Math.max(0, Math.round(val));
                    })
                ),
                createNumberStepperField(`${a.label} (Frame Akhir)`, cur.end, 0, 99, 1, (val) =>
                    mutateSheet((s) => {
                        const aMap = this.ensureObj(s, 'animations');
                        const entry = this.ensureObj(aMap, a.key);
                        entry.end = Math.max(0, Math.round(val));
                    })
                )
            );
        });
        wrap.appendChild(animGrid);
        return wrap;
    }

    private buildHeroControls(col: HTMLElement, cfg: GameConfig): void {
        const root = this.cb.getEditableRoot();
        const imgs = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const heroUrl = typeof imgs[cfg.hero.spriteKey] === 'string' ? (imgs[cfg.hero.spriteKey] as string) : '';

        const grp = createGroupCard('Profil Karakter Pemain');
        const grid = el('div', 'form-grid');
        grid.append(
            createTextField('Nama Karakter', cfg.hero.name, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').name = val;
                })
            ),
            createTextField('Peran / Jabatan', cfg.hero.role, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').role = val;
                })
            ),
            createNumberStepperField('Nyawa Maksimal (HP)', cfg.hero.maxHp, 1, 999, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').maxHp = Math.max(1, Math.round(val));
                })
            ),
            createTextField('Nama Senjata', cfg.hero.weaponName, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').weaponName = val;
                })
            )
        );
        grp.appendChild(grid);

        const deckGrp = createGroupCard('Susunan Kartu Awal (Starting Deck)');
        const chipWrap = el('div', 'deck-chip-list');
        cfg.hero.startingDeck.forEach((cid, i) => {
            const cDef = cfg.cards.find((c) => c.id === cid);
            const chip = el('span', 'deck-chip');
            chip.appendChild(el('span', undefined, cDef ? cDef.name : cid));
            const rm = el('button');
            rm.type = 'button';
            rm.title = 'Keluarkan dari deck';
            rm.appendChild(makeLucideIcon(X, 13));
            rm.addEventListener('click', () => {
                if (cfg.hero.startingDeck.length <= 1) return;
                this.cb.commitMutation((d) => {
                    const hObj = this.ensureObj(d, 'hero');
                    const deck = Array.isArray(hObj.startingDeck) ? [...hObj.startingDeck] : [];
                    deck.splice(i, 1);
                    hObj.startingDeck = deck;
                });
                this.render();
            });
            chip.appendChild(rm);
            chipWrap.appendChild(chip);
        });

        let pickedId = cfg.cards[0]?.id ?? '';
        const addRow = el('div', 'subitem-row two-col');
        addRow.appendChild(
            createSelectField(
                'Tambahkan Kartu ke Deck',
                pickedId,
                cfg.cards.map((c) => ({ value: c.id, label: `${c.name} (${c.shortLabel})` })),
                (val) => {
                    pickedId = val;
                }
            )
        );
        addRow.appendChild(
            createAddRowButton('Masukkan ke Deck', () => {
                if (!pickedId) return;
                this.cb.commitMutation((d) => {
                    const hObj = this.ensureObj(d, 'hero');
                    const deck = Array.isArray(hObj.startingDeck) ? [...hObj.startingDeck] : [];
                    deck.push(pickedId);
                    hObj.startingDeck = deck;
                });
                this.render();
            })
        );
        deckGrp.append(chipWrap, addRow);

        const spriteChoice = createSelectField(
            'Pilih Sprite / Animasi Karakter (Battle)',
            cfg.hero.spriteKey,
            this.getCharacterSpriteOptions(cfg),
            (val) => {
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').spriteKey = val;
                });
                this.render(false);
                this.cb.onSectionChanged('cards', 'BattleScene');
            }
        );
        grp.appendChild(spriteChoice);

        const portraitKey = cfg.hero.portraitKey || 'hero_barista_portrait';
        const portraitRow = el('div', 'subitem-row two-col');
        const portraitThumbWrap = el('div', 'tile-canvas-wrap');
        portraitThumbWrap.appendChild(createTextureCanvas(portraitKey, 64));
        const portraitUploadBtn = el('button', 'icon-action-btn');
        portraitUploadBtn.type = 'button';
        portraitUploadBtn.append(makeLucideIcon(Upload, 14), el('span', undefined, 'Ganti Art Portal Hero'));
        portraitUploadBtn.addEventListener('click', () => {
            this.cb.commitMutation((d) => {
                const heroObj = this.ensureObj(d, 'hero');
                if (!heroObj.portraitKey) heroObj.portraitKey = portraitKey;
            });
            this.cb.requestImageUpload(portraitKey, 'image');
        });
        portraitRow.append(portraitThumbWrap, portraitUploadBtn);
        grp.append(
            el('div', 'field-label', 'Art Karakter Layar Portal (Statis Non-Gameplay)'),
            portraitRow
        );

        const advGrid = el('div', 'form-grid');
        advGrid.append(
            createTextField('Sprite Key Hero', cfg.hero.spriteKey, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').spriteKey = val;
                }), { mono: true }
            ),
            createTextField('Portrait Key Portal Hero', cfg.hero.portraitKey ?? '', (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').portraitKey = val;
                }), { mono: true }
            ),
            createTextField('Path File PNG Statis Hero', heroUrl, (val) =>
                this.cb.commitMutation((d) => {
                    const assets = this.ensureObj(d, 'assets');
                    this.ensureObj(assets, 'images')[cfg.hero.spriteKey] = val;
                }), { mono: true }
            )
        );

        col.append(
            grp,
            deckGrp,
            createCollapsibleAdvanced('Pengaturan Teknis Aset & Animasi Hero', [
                advGrid,
                this.buildSpritesheetTechFields(cfg, cfg.hero.spriteKey)
            ])
        );
    }

    private buildCardControls(col: HTMLElement, cfg: GameConfig, idx: number, card: CardDef): void {
        const root = this.cb.getEditableRoot();
        const imgs = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const iconUrl = typeof imgs[card.iconKey] === 'string' ? (imgs[card.iconKey] as string) : '';

        const delBtn =
            cfg.cards.length > 1
                ? createDangerButton('Hapus Kartu', () => {
                      this.cb.commitMutation((draft) => {
                          const list = this.ensureArray(draft, 'cards') as CardDef[];
                          list.splice(idx, 1);
                          const hObj = this.ensureObj(draft, 'hero');
                          if (Array.isArray(hObj.startingDeck)) {
                              hObj.startingDeck = hObj.startingDeck.filter((id) => id !== card.id);
                          }
                      });
                      this.state.cardIndex = Math.max(0, idx - 1);
                      this.render(false);
                  })
                : undefined;

        const grp = createGroupCard('Info Utama Kartu', delBtn);
        const grid = el('div', 'form-grid');
        grid.append(
            createTextField('Nama Kartu / Skill', card.name, (val) =>
                this.mutateCard(idx, (c) => {
                    c.name = val;
                })
            ),
            createSelectField(
                'Kategori Warna',
                card.category,
                [
                    { value: 'ATTACK', label: 'Serang (Merah)' },
                    { value: 'DEFEND', label: 'Bertahan (Biru)' },
                    { value: 'UTILITY', label: 'Pulih / Buff' }
                ],
                (val) =>
                    this.mutateCard(idx, (c) => {
                        c.category = val as CardCategory;
                    })
            ),
            createNumberStepperField('Biaya Energi', card.cost, 0, 10, 1, (val) =>
                this.mutateCard(idx, (c) => {
                    c.cost = Math.max(0, Math.round(val));
                })
            ),
            createTextField('Teks Badge Kekuatan', card.shortLabel, (val) =>
                this.mutateCard(idx, (c) => {
                    c.shortLabel = val;
                }), { hint: 'Contoh: DMG 6, BLK +6, HEAL +6' }
            ),
            createTextField('Deskripsi Singkat', card.description, (val) =>
                this.mutateCard(idx, (c) => {
                    c.description = val;
                }), { fullSpan: true, hint: 'Maks 2 baris agar rapi di layar HP' }
            )
        );
        grp.appendChild(grid);

        const effGrp = createGroupCard('Efek Skill Saat Kartu Dipakai');
        const list = el('div', 'subitem-list');
        card.effects.forEach((eff, eIdx) => {
            const row = el('div', 'subitem-row two-col');
            row.append(
                createSelectField(
                    'Jenis Efek',
                    eff.type,
                    [
                        { value: 'DAMAGE', label: 'Serang Monster (Damage)' },
                        { value: 'BLOCK', label: 'Tambah Perisai (Block)' },
                        { value: 'HEAL', label: 'Pulihkan Nyawa (Heal)' },
                        { value: 'BUFF_NEXT_ATTACK_MULTIPLIER', label: 'Gandakan Serangan Berikutnya' },
                        { value: 'DRAW', label: 'Ambil Kartu Tambahan (Draw)' }
                    ],
                    (val) =>
                        this.mutateCard(idx, (c) => {
                            c.effects[eIdx].type = val as CardEffectType;
                        })
                ),
                createNumberStepperField('Nilai Kekuatan', eff.value, 0, 99, 1, (val) =>
                    this.mutateCard(idx, (c) => {
                        c.effects[eIdx].value = Math.max(0, Math.round(val));
                    })
                )
            );
            const rm = createDangerButton('Hapus', () => {
                if (card.effects.length <= 1) return;
                this.mutateCard(idx, (c) => {
                    c.effects.splice(eIdx, 1);
                });
                this.render();
            });
            rm.disabled = card.effects.length <= 1;
            row.appendChild(rm);
            list.appendChild(row);
        });
        effGrp.append(
            list,
            createAddRowButton('Tambah Efek Skill', () => {
                this.mutateCard(idx, (c) => {
                    c.effects.push({ type: 'DAMAGE', value: 4 });
                });
                this.render();
            })
        );

        const advGrid = el('div', 'form-grid');
        advGrid.append(
            createTextField('Icon Key', card.iconKey, (val) =>
                this.mutateCard(idx, (c) => {
                    c.iconKey = val;
                }), { mono: true }
            ),
            createTextField('Path File PNG Ikon', iconUrl, (val) =>
                this.cb.commitMutation((d) => {
                    const assets = this.ensureObj(d, 'assets');
                    this.ensureObj(assets, 'images')[card.iconKey] = val;
                }), { mono: true }
            )
        );

        col.append(grp, effGrp, createCollapsibleAdvanced('Pengaturan Teknis Ikon Kartu', [advGrid]));
    }

    // --- 4. MENU & MONSTER ---

    private renderOrdersMonstersSection(cfg: GameConfig): void {
        this.centerPane.appendChild(
            createSectionHeader(
                'Katalog Lawan & Level',
                'Monster & Papan Pesanan',
                'Pilih Monster untuk langsung meninjau stage pertarungannya'
            )
        );

        const subBar = el('div', 'sub-switch-bar');
        const tabMonsters = el(
            'button',
            `sub-switch-btn${this.state.orderTab === 'monsters' ? ' active' : ''}`,
            `Monster (${cfg.enemies.length})`
        );
        tabMonsters.type = 'button';
        tabMonsters.addEventListener('click', () => {
            this.state.orderTab = 'monsters';
            this.render(false);
            const enemy = cfg.enemies[this.clampIdx(this.state.enemyIndex, cfg.enemies.length)];
            this.cb.onSectionChanged('orders', 'BattleScene', enemy ? { enemyId: enemy.id } : undefined);
        });

        const tabOrders = el(
            'button',
            `sub-switch-btn${this.state.orderTab === 'orders' ? ' active' : ''}`,
            `Menu & Level (${cfg.tasks.length})`
        );
        tabOrders.type = 'button';
        tabOrders.addEventListener('click', () => {
            this.state.orderTab = 'orders';
            this.render(false);
            this.cb.onSectionChanged('orders', 'OrderBoardScene');
        });

        subBar.append(tabMonsters, tabOrders);
        this.centerPane.appendChild(subBar);

        if (this.state.orderTab === 'monsters') {
            this.renderMonstersTab(cfg);
        } else {
            this.renderOrdersTab(cfg);
        }
    }

    private renderMonstersTab(cfg: GameConfig): void {
        this.state.enemyIndex = this.clampIdx(this.state.enemyIndex, cfg.enemies.length);

        const strip = el('div', 'visual-strip-block');
        const grid = el('div', 'visual-card-grid');

        cfg.enemies.forEach((enemy, i) => {
            const tile = el('button', `visual-tile${this.state.enemyIndex === i ? ' active' : ''}`);
            tile.type = 'button';
            const top = el('div', 'visual-tile-top');
            const stripe = el('span', 'tile-stripe');
            stripe.style.backgroundColor = cfg.theme.palette.hpBarEnemy;
            top.append(stripe, el('span', 'tile-cost-badge', String(enemy.maxHp)));

            const wrap = el('div', 'tile-canvas-wrap');
            wrap.appendChild(createTextureCanvas(enemy.spriteKey, 48));
            tile.append(top, wrap, el('div', 'tile-name', enemy.name), el('div', 'tile-meta', `HP ${enemy.maxHp} • ${enemy.intentLoop.length} Aksi`));
            tile.addEventListener('click', () => {
                this.state.enemyIndex = i;
                this.render(false);
                // Live-sync right device preview directly to this monster's battle stage
                this.cb.onSectionChanged('orders', 'BattleScene', { enemyId: enemy.id });
            });
            grid.appendChild(tile);
        });

        const addTile = el('button', 'visual-add-tile');
        addTile.type = 'button';
        addTile.append(makeLucideIcon(Plus, 20), el('span', undefined, 'Tambah Monster'));
        addTile.addEventListener('click', () => this.addNewMonster());
        grid.appendChild(addTile);

        strip.appendChild(grid);
        this.centerPane.appendChild(strip);

        const idx = this.state.enemyIndex;
        const enemy = cfg.enemies[idx];
        if (!enemy) return;

        const split = el('div', 'wysiwyg-split');
        const previewCol = el('div', 'wysiwyg-preview-col');
        const previewSlot = el('div');
        this.livePreviewHost = previewSlot;
        this.populateSpriteStage(previewSlot, enemy.spriteKey, `Sprite: ${enemy.name}`, 'enemy');

        const sheetBtn = el('button', 'icon-action-btn');
        sheetBtn.type = 'button';
        sheetBtn.append(makeLucideIcon(Upload, 14), el('span', undefined, 'Upload Spritesheet'));
        sheetBtn.addEventListener('click', () => this.cb.requestImageUpload(enemy.spriteKey, 'spritesheet'));

        const uploadBtn = el('button', 'icon-action-btn');
        uploadBtn.type = 'button';
        uploadBtn.append(makeLucideIcon(Upload, 14), el('span', undefined, 'Ganti Gambar Statis'));
        uploadBtn.addEventListener('click', () => this.cb.requestImageUpload(enemy.spriteKey, 'image'));
        previewCol.append(previewSlot, sheetBtn, uploadBtn);

        const controlsCol = el('div', 'wysiwyg-controls-col');
        const root = this.cb.getEditableRoot();
        const imgs = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const spriteUrl = typeof imgs[enemy.spriteKey] === 'string' ? (imgs[enemy.spriteKey] as string) : '';

        const delBtn =
            cfg.enemies.length > 1
                ? createDangerButton('Hapus Monster', () => {
                      this.cb.commitMutation((d) => {
                          const list = this.ensureArray(d, 'enemies') as EnemyDef[];
                          list.splice(idx, 1);
                      });
                      const nextIdx = Math.max(0, idx - 1);
                      this.state.enemyIndex = nextIdx;
                      this.render(false);
                      const nextEnemy = this.cb.getNormalized().enemies[nextIdx];
                      if (nextEnemy) {
                          this.cb.onSectionChanged('orders', 'BattleScene', { enemyId: nextEnemy.id });
                      }
                  })
                : undefined;

        const infoGrp = createGroupCard(`Profil Monster: ${enemy.name}`, delBtn);
        const gridForm = el('div', 'form-grid');
        gridForm.append(
            createTextField('Nama Monster', enemy.name, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.name = val;
                })
            ),
            createTextField('Julukan / Deskripsi Pendek', enemy.title, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.title = val;
                })
            ),
            createNumberStepperField('Nyawa Maksimal (HP)', enemy.maxHp, 1, 999, 1, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.maxHp = Math.max(1, Math.round(val));
                })
            ),
            createTextField('Hadiah Drop Bahan', enemy.dropItemName, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.dropItemName = val;
                }), { hint: 'Ditampilkan saat monster berhasil dikalahkan' }
            ),
            createSelectField(
                'Pola Serangan',
                enemy.intentPattern,
                [
                    { value: 'SEQUENTIAL', label: 'Berurutan (1 -> 2 -> 3)' },
                    { value: 'RANDOM', label: 'Acak Tiap Giliran' }
                ],
                (val) =>
                    this.mutateEnemy(idx, (e) => {
                        e.intentPattern = val === 'RANDOM' ? 'RANDOM' : 'SEQUENTIAL';
                    })
            ),
            createSelectField(
                'Pilih Sprite / Animasi Monster',
                enemy.spriteKey,
                this.getCharacterSpriteOptions(cfg),
                (val) => {
                    this.mutateEnemy(idx, (e) => {
                        e.spriteKey = val;
                    });
                    this.render(false);
                    this.cb.onSectionChanged('orders', 'BattleScene', { enemyId: enemy.id });
                }
            )
        );
        infoGrp.appendChild(gridForm);

        const intentGrp = createGroupCard('Daftar Aksi / Skill Monster');
        const list = el('div', 'subitem-list');
        enemy.intentLoop.forEach((intent, iIdx) => {
            const row = el('div', 'subitem-row');
            row.append(
                createSelectField(
                    'Jenis Aksi',
                    intent.type,
                    [
                        { value: 'ATTACK', label: 'Serang Biasa' },
                        { value: 'HEAVY_ATTACK', label: 'Serangan Berat' },
                        { value: 'BLOCK', label: 'Perisai (Block)' }
                    ],
                    (val) =>
                        this.mutateEnemy(idx, (e) => {
                            const nextType = val as EnemyIntentType;
                            e.intentLoop[iIdx].type = nextType;
                            e.intentLoop[iIdx].iconKey =
                                nextType === 'BLOCK'
                                    ? cfg.ui.icons.intentBlock
                                    : nextType === 'HEAVY_ATTACK'
                                      ? cfg.ui.icons.intentHeavy
                                      : cfg.ui.icons.intentAttack;
                        })
                ),
                createNumberStepperField('Nilai DMG/BLK', intent.value, 0, 99, 1, (val) =>
                    this.mutateEnemy(idx, (e) => {
                        e.intentLoop[iIdx].value = Math.max(0, Math.round(val));
                    })
                ),
                createTextField('Nama Jurus', intent.label, (val) =>
                    this.mutateEnemy(idx, (e) => {
                        e.intentLoop[iIdx].label = val;
                    })
                )
            );
            const rm = createDangerButton('Hapus', () => {
                if (enemy.intentLoop.length <= 1) return;
                this.mutateEnemy(idx, (e) => {
                    e.intentLoop.splice(iIdx, 1);
                });
                this.render();
            });
            rm.disabled = enemy.intentLoop.length <= 1;
            row.appendChild(rm);
            list.appendChild(row);
        });
        intentGrp.append(
            list,
            createAddRowButton('Tambah Aksi Monster', () => {
                this.mutateEnemy(idx, (e) => {
                    e.intentLoop.push({
                        type: 'ATTACK',
                        value: 6,
                        iconKey: cfg.ui.icons.intentAttack,
                        label: 'Serangan Baru'
                    });
                });
                this.render();
            })
        );

        const advGrid = el('div', 'form-grid');
        advGrid.append(
            createTextField('Sprite Key', enemy.spriteKey, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.spriteKey = val;
                }), { mono: true }
            ),
            createTextField('Path File PNG Monster', spriteUrl, (val) =>
                this.cb.commitMutation((d) => {
                    const assets = this.ensureObj(d, 'assets');
                    this.ensureObj(assets, 'images')[enemy.spriteKey] = val;
                }), { mono: true }
            )
        );

        controlsCol.append(
            infoGrp,
            intentGrp,
            createCollapsibleAdvanced('Pengaturan Teknis Aset & Animasi Monster', [
                advGrid,
                this.buildSpritesheetTechFields(cfg, enemy.spriteKey)
            ])
        );
        split.append(previewCol, controlsCol);
        this.centerPane.appendChild(split);
    }

    private renderOrdersTab(cfg: GameConfig): void {
        this.state.taskIndex = this.clampIdx(this.state.taskIndex, cfg.tasks.length);

        const strip = el('div', 'visual-strip-block');
        const grid = el('div', 'visual-card-grid');

        cfg.tasks.forEach((task, i) => {
            const tile = el('button', `visual-tile${this.state.taskIndex === i ? ' active' : ''}`);
            tile.type = 'button';
            const top = el('div', 'visual-tile-top');
            const stripe = el('span', 'tile-stripe');
            stripe.style.backgroundColor = cfg.theme.palette.accent;
            top.append(stripe, el('span', 'tile-cost-badge', `#${task.levelNumber}`));

            const wrap = el('div', 'tile-canvas-wrap');
            wrap.appendChild(createTextureCanvas(task.menuIconKey, 46));
            tile.append(top, wrap, el('div', 'tile-name', task.menuName), el('div', 'tile-meta', `${task.rewardPoints} PTS • ${task.waves.length} Wave`));
            tile.addEventListener('click', () => {
                this.state.taskIndex = i;
                this.render(false);
            });
            grid.appendChild(tile);
        });

        const addTile = el('button', 'visual-add-tile');
        addTile.type = 'button';
        addTile.append(makeLucideIcon(Plus, 20), el('span', undefined, 'Tambah Level'));
        addTile.addEventListener('click', () => this.addNewTask());
        grid.appendChild(addTile);

        strip.appendChild(grid);
        this.centerPane.appendChild(strip);

        const idx = this.state.taskIndex;
        const task = cfg.tasks[idx];
        if (!task) return;

        const split = el('div', 'wysiwyg-split');
        const previewCol = el('div', 'wysiwyg-preview-col');
        const previewSlot = el('div');
        this.livePreviewHost = previewSlot;
        this.populateSpriteStage(previewSlot, task.menuIconKey, `Ikon: ${task.menuName}`);

        const uploadBtn = el('button', 'icon-action-btn');
        uploadBtn.type = 'button';
        uploadBtn.append(makeLucideIcon(Upload, 14), el('span', undefined, 'Ganti Gambar Menu'));
        uploadBtn.addEventListener('click', () => this.cb.requestImageUpload(task.menuIconKey));
        previewCol.append(previewSlot, uploadBtn);

        const controlsCol = el('div', 'wysiwyg-controls-col');
        const root = this.cb.getEditableRoot();
        const imgs = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const menuUrl = typeof imgs[task.menuIconKey] === 'string' ? (imgs[task.menuIconKey] as string) : '';

        const delBtn =
            cfg.tasks.length > 1
                ? createDangerButton('Hapus Level', () => {
                      this.cb.commitMutation((d) => {
                          const list = this.ensureArray(d, 'tasks') as TaskDef[];
                          list.splice(idx, 1);
                      });
                      this.state.taskIndex = Math.max(0, idx - 1);
                      this.render(false);
                  })
                : undefined;

        const testStageBtn = el('button', 'demo-btn primary-btn', 'Uji Battle Level Ini');
        testStageBtn.type = 'button';
        testStageBtn.addEventListener('click', () => {
            this.cb.onSectionChanged('orders', 'BattleScene', { taskId: task.id });
        });

        const infoGrp = createGroupCard(`Detail Level #${task.levelNumber}: ${task.menuName}`, delBtn);
        infoGrp.querySelector('.controls-group-head')?.appendChild(testStageBtn);

        const gridForm = el('div', 'form-grid');
        gridForm.append(
            createTextField('Nama Menu / Produk', task.menuName, (val) =>
                this.mutateTask(idx, (t) => {
                    t.menuName = val;
                })
            ),
            createNumberStepperField('Nomor Level', task.levelNumber, 1, 99, 1, (val) =>
                this.mutateTask(idx, (t) => {
                    t.levelNumber = Math.max(1, Math.round(val));
                })
            ),
            createNumberStepperField('Bintang Kesulitan (1-3)', task.difficulty, 1, 3, 1, (val) =>
                this.mutateTask(idx, (t) => {
                    t.difficulty = Math.max(1, Math.min(3, Math.round(val)));
                })
            ),
            createNumberStepperField('Poin Hadiah (PTS)', task.rewardPoints, 0, 9999, 10, (val) =>
                this.mutateTask(idx, (t) => {
                    t.rewardPoints = Math.max(0, Math.round(val));
                })
            ),
            createSelectField(
                'Lingkungan Arena Tempur (Biome)',
                task.stageOverride?.bgKey || 'bg_battle',
                [
                    { value: 'bg_battle_meadow', label: 'Padang Rumput (Meadow)' },
                    { value: 'bg_battle_forest', label: 'Hutan Magis (Mystic Forest)' },
                    { value: 'bg_battle_barren', label: 'Tanah Gersang (Barren Lands)' },
                    { value: 'bg_battle_volcano', label: 'Gunung Berapi (Volcano Ridge)' },
                    { value: 'bg_battle', label: 'Interior Kafe Malam (Klasik)' }
                ],
                (val) => {
                    const ambientMap: Record<string, string> = {
                        bg_battle_meadow: 'breeze',
                        bg_battle_forest: 'fireflies',
                        bg_battle_barren: 'dust',
                        bg_battle_volcano: 'embers',
                        bg_battle: 'steam'
                    };
                    this.cb.commitMutation((d) => {
                        const assets = this.ensureObj(d, 'assets');
                        const imgs = this.ensureObj(assets, 'images');
                        if (!imgs[val]) {
                            imgs[val] = `./assets/backgrounds/${val}.png`;
                        }
                        const list = this.ensureArray(d, 'tasks') as TaskDef[];
                        const cur = list[idx];
                        if (cur) {
                            cur.stageOverride = {
                                ...(cur.stageOverride ?? {}),
                                bgKey: val,
                                ambientFx: (ambientMap[val] ?? 'steam') as NonNullable<TaskDef['stageOverride']>['ambientFx']
                            };
                        }
                    });
                    this.cb.onSectionChanged('orders', 'BattleScene', { taskId: task.id });
                }
            ),
            createTextField('Teks Cerita di Tiket Order', task.flavorText, (val) =>
                this.mutateTask(idx, (t) => {
                    t.flavorText = val;
                }), { fullSpan: true }
            ),
            createTextField('Catatan di Struk Kemenangan', task.receiptNote, (val) =>
                this.mutateTask(idx, (t) => {
                    t.receiptNote = val;
                }), { fullSpan: true }
            )
        );
        infoGrp.appendChild(gridForm);

        const waveGrp = createGroupCard('Monster yang Dilawan (Waves)');
        const wList = el('div', 'subitem-list');
        task.waves.forEach((wave, wIdx) => {
            const row = el('div', 'subitem-row');
            row.append(
                createSelectField(
                    `Wave ${wIdx + 1}: Monster`,
                    wave.enemyId,
                    cfg.enemies.map((e) => ({ value: e.id, label: `${e.name} (${e.maxHp} HP)` })),
                    (val) =>
                        this.mutateTask(idx, (t) => {
                            const waves = t.waves && t.waves.length > 0 ? [...t.waves] : [wave];
                            waves[wIdx] = { ...waves[wIdx], enemyId: val };
                            t.waves = waves;
                            if (wIdx === 0) t.enemyId = val;
                        })
                ),
                createNumberStepperField('Pengali HP', wave.hpMultiplier, 0.2, 5, 0.1, (val) =>
                    this.mutateTask(idx, (t) => {
                        const waves = t.waves && t.waves.length > 0 ? [...t.waves] : [wave];
                        waves[wIdx] = { ...waves[wIdx], hpMultiplier: Math.max(0.1, Number(val.toFixed(2))) };
                        t.waves = waves;
                    })
                ),
                createNumberStepperField('Bonus DMG Musuh', wave.damageBonus, -10, 50, 1, (val) =>
                    this.mutateTask(idx, (t) => {
                        const waves = t.waves && t.waves.length > 0 ? [...t.waves] : [wave];
                        waves[wIdx] = { ...waves[wIdx], damageBonus: Math.round(val) };
                        t.waves = waves;
                    })
                )
            );
            const rm = createDangerButton('Hapus', () => {
                if (task.waves.length <= 1) return;
                this.mutateTask(idx, (t) => {
                    const waves = [...(t.waves ?? task.waves)];
                    waves.splice(wIdx, 1);
                    t.waves = waves;
                    t.enemyId = waves[0]?.enemyId ?? t.enemyId;
                });
                this.render();
            });
            rm.disabled = task.waves.length <= 1;
            row.appendChild(rm);
            wList.appendChild(row);
        });
        waveGrp.append(
            wList,
            createAddRowButton('Tambah Wave Lanjutan', () => {
                this.mutateTask(idx, (t) => {
                    const waves = t.waves && t.waves.length > 0 ? [...t.waves] : [...task.waves];
                    waves.push({
                        enemyId: cfg.enemies[0]?.id ?? task.enemyId,
                        hpMultiplier: 1.2,
                        damageBonus: 1,
                        healHeroPercent: 25
                    });
                    t.waves = waves;
                });
                this.render();
            })
        );

        const advGrid = el('div', 'form-grid');
        advGrid.append(
            createSelectField(
                'Aturan Terbuka (Unlock)',
                task.unlockRule.type,
                [
                    { value: 'NONE', label: 'Langsung Terbuka' },
                    { value: 'PREVIOUS_TASK', label: 'Selesaikan Level Sebelumnya' },
                    { value: 'TASKS_COMPLETED', label: 'Jumlah Level Selesai' }
                ],
                (val) =>
                    this.mutateTask(idx, (t) => {
                        t.unlockRule = { ...(t.unlockRule ?? {}), type: val as UnlockRuleType };
                    })
            ),
            createTextField('Path File PNG Menu', menuUrl, (val) =>
                this.cb.commitMutation((d) => {
                    const assets = this.ensureObj(d, 'assets');
                    this.ensureObj(assets, 'images')[task.menuIconKey] = val;
                }), { mono: true }
            )
        );

        controlsCol.append(
            infoGrp,
            waveGrp,
            createCollapsibleAdvanced('Pengaturan Teknis & Syarat Level', [advGrid])
        );
        split.append(previewCol, controlsCol);
        this.centerPane.appendChild(split);
    }

    // --- 5. GAMBAR & AUDIO ---

    private renderAssetsSection(cfg: GameConfig): void {
        this.centerPane.appendChild(
            createSectionHeader(
                'Galeri Gambar & Suara',
                'Ganti Aset Visual & Audio Secara Langsung',
                'Klik Ganti Gambar untuk menguji file PNG langsung dari komputer'
            )
        );

        const galleryGrp = createGroupCard('Semua Aset Gambar Aktif');
        const galleryGrid = el('div', 'asset-gallery-grid');

        const root = this.cb.getEditableRoot();
        const imgs = isObj(root.assets) && isObj(root.assets.images) ? (root.assets.images as Record<string, string>) : cfg.assets.images;

        for (const [key] of Object.entries(imgs)) {
            const card = el('div', 'asset-card');
            const thumb = el('div', 'asset-card-thumb');
            thumb.appendChild(createTextureCanvas(key, 128));

            const uploadBtn = el('button', 'icon-action-btn');
            uploadBtn.type = 'button';
            uploadBtn.style.width = '100%';
            uploadBtn.style.justifyContent = 'center';
            uploadBtn.append(makeLucideIcon(Upload, 13), el('span', undefined, 'Ganti Gambar'));
            uploadBtn.addEventListener('click', () => this.cb.requestImageUpload(key));

            card.append(
                thumb,
                el('div', 'tile-name', getFriendlyAssetName(key)),
                el('div', 'asset-card-key', key),
                uploadBtn
            );
            galleryGrid.appendChild(card);
        }
        galleryGrp.appendChild(galleryGrid);

        const audioGrp = createGroupCard('Pengaturan & Pratinjau Audio');
        audioGrp.append(
            createToggleSwitchField('Aktifkan Suara Saat Mulai', cfg.audioSettings.enabledByDefault, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'audioSettings').enabledByDefault = val;
                })
            ),
            createToggleSwitchField('Aktifkan Musik Latar (BGM)', cfg.audioSettings.bgmEnabled, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'audioSettings').bgmEnabled = val;
                })
            )
        );

        const setGrid = el('div', 'form-grid');
        setGrid.append(
            createNumberStepperField('Volume Musik (0 - 1)', cfg.audioSettings.bgmVolume, 0, 1, 0.05, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'audioSettings').bgmVolume = Math.max(0, Math.min(1, Number(val.toFixed(2))));
                })
            ),
            createNumberStepperField('Volume Efek Suara (0 - 1)', cfg.audioSettings.sfxVolume, 0, 1, 0.05, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'audioSettings').sfxVolume = Math.max(0, Math.min(1, Number(val.toFixed(2))));
                })
            ),
            createSelectField(
                'Nada Synth Bawaan',
                cfg.audioSettings.synthFallbackPreset,
                [
                    { value: 'lofi_cafe', label: 'Lofi Cafe (Hangat)' },
                    { value: 'arcade_bright', label: 'Arcade Ceria' },
                    { value: 'taiko_dojo', label: 'Taiko Dojo (Tegas)' }
                ],
                (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'audioSettings').synthFallbackPreset = val;
                    })
            )
        );
        audioGrp.appendChild(setGrid);

        const audioCards = el('div', 'audio-card-grid');
        const audioMap = isObj(root.assets) && isObj(root.assets.audio) ? (root.assets.audio as Record<string, string>) : cfg.assets.audio;
        for (const [aKey, aUrl] of Object.entries(audioMap)) {
            const item = el('div', 'audio-row-card');
            const top = el('div', 'audio-row-top');
            const left = el('div', 'demo-brand-group');
            left.append(makeLucideIcon(Volume2, 14), el('span', 'tile-name', getFriendlyAssetName(aKey)));

            const playBtn = el('button', 'demo-btn primary-btn');
            playBtn.type = 'button';
            playBtn.append(makeLucideIcon(Play, 12), el('span', undefined, 'Putar'));
            playBtn.addEventListener('click', () => this.cb.previewAudio(aKey));

            top.append(left, playBtn);
            item.append(top, el('div', 'field-hint mono-input', `${aKey} • ${aUrl}`));
            audioCards.appendChild(item);
        }
        audioGrp.appendChild(audioCards);

        this.centerPane.append(galleryGrp, audioGrp);
    }

    // --- 6. ATURAN & STRUK ---

    private renderRulesSection(cfg: GameConfig): void {
        this.centerPane.appendChild(
            createSectionHeader(
                'Aturan Main & Hasil Akhir',
                'Predikat Struk & Balance Pertarungan',
                'Preview Struk di kanan mengikuti perubahan langsung'
            )
        );

        const ranksGrp = createGroupCard('Predikat Kemenangan (Berdasarkan Total Turn)');
        const rList = el('div', 'subitem-list');

        cfg.receiptRanks.forEach((rank, rIdx) => {
            const card = el('div', 'rank-card-item');
            const top = el('div', 'rank-card-top');
            const titleWrap = el('div', 'demo-brand-group');
            titleWrap.style.flex = '1';
            titleWrap.appendChild(el('span', 'rank-index-badge', `#${rIdx + 1}`));

            const titleInput = el('input', 'field-input');
            titleInput.type = 'text';
            titleInput.value = rank.title;
            titleInput.addEventListener('input', () =>
                this.cb.commitMutation((d) => {
                    const arr = this.ensureArray(d, 'receiptRanks') as Array<Record<string, unknown>>;
                    arr[rIdx].title = titleInput.value;
                })
            );
            titleWrap.appendChild(titleInput);

            const turnStepper = createNumberStepperField('Maks Turn', rank.maxTurns, 1, 999, 1, (val) =>
                this.cb.commitMutation((d) => {
                    const arr = this.ensureArray(d, 'receiptRanks') as Array<Record<string, unknown>>;
                    arr[rIdx].maxTurns = Math.max(1, Math.round(val));
                })
            );

            const rm = createDangerButton('Hapus', () => {
                if (cfg.receiptRanks.length <= 1) return;
                this.cb.commitMutation((d) => {
                    this.ensureArray(d, 'receiptRanks').splice(rIdx, 1);
                });
                this.render();
            });
            rm.disabled = cfg.receiptRanks.length <= 1;

            top.append(titleWrap, turnStepper, rm);

            const commentInput = el('input', 'field-input');
            commentInput.type = 'text';
            commentInput.value = rank.comment;
            commentInput.placeholder = 'Komentar pada struk...';
            commentInput.addEventListener('input', () =>
                this.cb.commitMutation((d) => {
                    const arr = this.ensureArray(d, 'receiptRanks') as Array<Record<string, unknown>>;
                    arr[rIdx].comment = commentInput.value;
                })
            );

            card.append(top, commentInput);
            rList.appendChild(card);
        });

        const defCard = el('div', 'rank-card-item');
        defCard.appendChild(el('div', 'wb-kicker', 'Predikat Saat Kalah'));
        const defGrid = el('div', 'form-grid');
        defGrid.append(
            createTextField('Judul Rank Kalah', cfg.defeatRank.title, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'defeatRank').title = val;
                })
            ),
            createTextField('Pesan Penyemangat', cfg.defeatRank.comment, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'defeatRank').comment = val;
                })
            )
        );
        defCard.appendChild(defGrid);
        ranksGrp.append(rList, defCard);

        const rulesGrp = createGroupCard('Aturan Energi & Kartu');
        const rGrid = el('div', 'form-grid');
        rGrid.append(
            createNumberStepperField('Energi per Giliran', cfg.rules.maxEnergyPerTurn, 1, 10, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'rules').maxEnergyPerTurn = Math.max(1, Math.round(val));
                })
            ),
            createNumberStepperField('Kartu Diambil Awal Giliran', cfg.rules.handSize, 1, 6, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'rules').handSize = Math.max(1, Math.round(val));
                })
            ),
            createNumberStepperField('Maksimal Kartu di Tangan', cfg.rules.maxHandSize, 1, 6, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'rules').maxHandSize = Math.max(1, Math.round(val));
                })
            )
        );
        rulesGrp.append(
            rGrid,
            createToggleSwitchField('Reset Perisai Pemain Tiap Giliran', cfg.rules.resetBlockEachTurn, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'rules').resetBlockEachTurn = val;
                })
            ),
            createToggleSwitchField('Buang Sisa Kartu Saat Akhiri Giliran', cfg.rules.discardRemainingHandOnEndTurn, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'rules').discardRemainingHandOnEndTurn = val;
                })
            ),
            createToggleSwitchField(
                'Getar Haptic Mobile Saat Bertarung',
                cfg.rules.juice.hapticsEnabled,
                (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(this.ensureObj(d, 'rules'), 'juice').hapticsEnabled = val;
                    }),
                'Memberikan efek getar ringan di Android WebView saat kartu dimainkan & hit'
            )
        );

        const advGrid = el('div', 'form-grid');
        advGrid.append(
            createNumberStepperField('Bonus Skor per Sisa HP', cfg.rules.scoring.hpBonusPerPoint, 0, 100, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(this.ensureObj(d, 'rules'), 'scoring').hpBonusPerPoint = Math.round(val);
                })
            ),
            createNumberStepperField('Penalti Skor per Turn', cfg.rules.scoring.turnPenaltyPerTurn, 0, 100, 5, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(this.ensureObj(d, 'rules'), 'scoring').turnPenaltyPerTurn = Math.round(val);
                })
            ),
            createNumberStepperField('Jeda Hit-Stop Animasi (ms)', cfg.rules.juice.hitStopMs, 0, 300, 10, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(this.ensureObj(d, 'rules'), 'juice').hitStopMs = Math.max(0, Math.round(val));
                })
            )
        );

        this.centerPane.append(
            ranksGrp,
            rulesGrp,
            createCollapsibleAdvanced('Formula Skor & Efek Pukulan Lanjutan', [advGrid])
        );
    }

    // --- ADD & MUTATE ---

    private addNewMonster(): void {
        const cfg = this.cb.getNormalized();
        const n = cfg.enemies.length + 1;
        const id = slugifyId('enemy', `monster_${n}`);
        this.cb.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'enemies') as EnemyDef[];
            list.push({
                id,
                name: `Monster Baru ${n}`,
                title: 'Penantang Baru',
                maxHp: 26,
                spriteKey: id,
                dropItemId: `drop_${n}`,
                dropItemName: `Bahan Rahasia ${n}`,
                intentPattern: 'SEQUENTIAL',
                intentLoop: [
                    { type: 'ATTACK', value: 6, iconKey: cfg.ui.icons.intentAttack, label: 'Serangan Dasar' },
                    { type: 'BLOCK', value: 5, iconKey: cfg.ui.icons.intentBlock, label: 'Pertahanan' }
                ]
            });
            const assets = this.ensureObj(draft, 'assets');
            this.ensureObj(assets, 'images')[id] = `./assets/characters/enemies/${id}.png`;
        });
        this.state.enemyIndex = cfg.enemies.length;
        this.render(false);
        this.cb.onSectionChanged('orders', 'BattleScene', { enemyId: id });
    }

    private addNewCard(): void {
        const cfg = this.cb.getNormalized();
        const n = cfg.cards.length + 1;
        const id = slugifyId('card', `skill_${n}`);
        const iconKey = `icon_skill_${n}`;
        this.cb.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'cards') as CardDef[];
            list.push({
                id,
                name: `Skill Baru ${n}`,
                category: 'ATTACK',
                cost: 1,
                iconKey,
                shortLabel: 'DMG 7',
                description: 'Serangan baru siap uji coba.',
                effects: [{ type: 'DAMAGE', value: 7 }]
            });
            const hObj = this.ensureObj(draft, 'hero');
            const deck = Array.isArray(hObj.startingDeck) ? [...hObj.startingDeck] : [];
            deck.push(id);
            hObj.startingDeck = deck;

            const assets = this.ensureObj(draft, 'assets');
            this.ensureObj(assets, 'images')[iconKey] = `./assets/icons/cards/${iconKey}.png`;
        });
        this.state.heroSelected = false;
        this.state.cardIndex = cfg.cards.length;
        this.render(false);
    }

    private addNewTask(): void {
        const cfg = this.cb.getNormalized();
        const n = cfg.tasks.length + 1;
        const id = slugifyId('task', `order_${n}`);
        const iconKey = `menu_order_${n}`;
        const defaultEnemyId = cfg.enemies[0]?.id ?? 'enemy_bean_grizzly';
        this.cb.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'tasks') as Array<Record<string, unknown>>;
            list.push({
                id,
                levelNumber: n,
                menuName: `Menu Baru ${n}`,
                menuIconKey: iconKey,
                enemyId: defaultEnemyId,
                waves: [{ enemyId: defaultEnemyId, hpMultiplier: 1, damageBonus: 0, healHeroPercent: 0 }],
                difficulty: 1,
                flavorText: 'Pesanan baru siap diburu!',
                rewardPoints: 200,
                receiptNote: 'Disajikan hangat.',
                unlockRule: { type: 'NONE' }
            });
            const assets = this.ensureObj(draft, 'assets');
            this.ensureObj(assets, 'images')[iconKey] = `./assets/items/${iconKey}.png`;
        });
        this.state.taskIndex = cfg.tasks.length;
        this.render(false);
    }

    private mutateEnemy(idx: number, fn: (enemy: EnemyDef) => void): void {
        this.cb.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'enemies') as EnemyDef[];
            const target = list[idx];
            if (target) fn(target);
        });
    }

    private mutateCard(idx: number, fn: (card: CardDef) => void): void {
        this.cb.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'cards') as CardDef[];
            const target = list[idx];
            if (target) fn(target);
        });
    }

    private mutateTask(idx: number, fn: (task: TaskDef) => void): void {
        this.cb.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'tasks') as TaskDef[];
            const target = list[idx];
            if (target) fn(target);
        });
    }

    private getCardColor(cfg: GameConfig, card: CardDef): string {
        const p = cfg.theme.palette;
        if (card.category === 'ATTACK') return p.cardAttack;
        if (card.category === 'DEFEND') return p.cardDefend;
        const hasBuff = card.effects.some((e) => e.type === 'BUFF_NEXT_ATTACK_MULTIPLIER');
        return hasBuff ? p.cardBuff : p.cardUtility;
    }

    private ensureObj(parent: Record<string, unknown>, key: string): Record<string, unknown> {
        if (!isObj(parent[key])) parent[key] = {};
        return parent[key] as Record<string, unknown>;
    }

    private ensureArray(parent: Record<string, unknown>, key: string): unknown[] {
        if (!Array.isArray(parent[key])) parent[key] = [];
        return parent[key] as unknown[];
    }
}
