import {
    Blocks,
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
import { musicHeat } from '../../systems/MusicDirector';
import { renderComponentInspector, renderFocusedComponent, type InspectorHost, type InspectorState } from './ComponentInspector';
import { resolvePick, type PickTarget } from './pickTargets';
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
    | 'rules'
    | 'components';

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
    { id: 'rules', label: 'Aturan & Struk', icon: ReceiptText, defaultScene: 'ResultScene' },
    { id: 'components', label: 'Semua Komponen', icon: Blocks }
];

export type UiComponentKey =
    | 'primaryButton'
    | 'secondaryButton'
    | 'endTurnButton'
    | 'hudButton'
    | 'panel'
    | 'cardFrame'
    | 'receiptPaper';

export interface EditorSelectionState {
    section: EditorSectionId;
    identityTab: 'brand' | 'portal' | 'copy';
    copySceneFilter: 'title' | 'board' | 'battle' | 'result' | 'tutorial';
    themeTab: 'palette' | 'typography' | 'components';
    componentKey: UiComponentKey;
    orderTab: 'orders' | 'monsters';
    assetTab: 'images' | 'audio';
    assetCategory: 'all' | 'backgrounds' | 'ui' | 'characters' | 'items' | 'icons';
    assetSearch: string;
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
    portal_isekai: 'Animasi Portal',
    hero_barista: 'Sprite Tempur Hero',
    hero_barista_portrait: 'Maskot Hero di Meja Counter',
    icon_energy: 'Ikon Energi',
    icon_shield: 'Ikon Perisai (Block)',
    icon_buff: 'Ikon Buff 2x ATK',
    icon_sound_on: 'Ikon Suara Aktif',
    icon_sound_off: 'Ikon Suara Mati',
    icon_back: 'Ikon Tombol Kembali',
    icon_install: 'Ikon Pasang Aplikasi',
    icon_star_filled: 'Ikon Bintang Penuh',
    icon_star_empty: 'Ikon Bintang Kosong',
    icon_check: 'Ikon Centang Selesai',
    intent_attack: 'Ikon Niat Serang',
    intent_heavy: 'Ikon Niat Serangan Kuat',
    intent_block: 'Ikon Niat Bertahan',
    bgm_title: 'Musik Layar Judul',
    bgm_board: 'Musik Papan Pesanan',
    bgm_battle: 'Musik Pertarungan Umum',
    bgm_battle_meadow: 'Musik Gudang Kopi',
    bgm_battle_forest: 'Musik Gua Teh',
    bgm_battle_barren: 'Musik Dapur Kaldu',
    bgm_battle_volcano: 'Musik Oven Raksasa',
    bgm_result: 'Musik Struk',
    sfx_windup: 'Suara Ancang-ancang Serangan Berat',
    sfx_heavy_hit: 'Suara Serangan Berat',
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
    previewAudio: (audioKey: string, heat?: number) => void;
    /** The editor left the component that was pressed in the preview. */
    onFocusCleared: () => void;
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
        copySceneFilter: 'title',
        themeTab: 'palette',
        componentKey: 'primaryButton',
        orderTab: 'monsters',
        assetTab: 'images',
        assetCategory: 'all',
        assetSearch: '',
        heroSelected: false,
        cardIndex: 0,
        taskIndex: 0,
        enemyIndex: 0
    };

    private readonly inspector: InspectorState = { tab: 'tree', search: '', open: new Set(), slotScene: 'title' };
    /** Component pressed in the preview: only its own controls are shown. */
    private focusRef: string | null = null;
    private bulkCount = 10;
    private bulkHpStep = 3;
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
        this.clearFocus();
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

    /** Opens the controls of one component without moving the preview to another screen. */
    public openComponent(ref: string): void {
        const target = resolvePick(ref, this.cb.getNormalized());
        if (!target) return;
        this.focusRef = ref;
        if (target.kind === 'hero' || target.kind === 'card') {
            this.state.section = 'cards';
            this.state.heroSelected = target.kind === 'hero';
            if (target.kind === 'card') this.state.cardIndex = target.index;
        } else if (target.kind === 'enemy') {
            this.state.section = 'orders';
            this.state.orderTab = 'monsters';
            this.state.enemyIndex = target.index;
        } else if (target.kind === 'task') {
            this.state.section = 'orders';
            this.state.orderTab = 'orders';
            this.state.taskIndex = target.index;
        } else {
            this.state.section = 'components';
            this.inspector.open.clear();
        }
        this.render(false);
    }

    public describeComponent(ref: string): string {
        return resolvePick(ref, this.cb.getNormalized())?.label ?? '';
    }

    private clearFocus(): void {
        if (this.focusRef === null) return;
        this.focusRef = null;
        this.cb.onFocusCleared();
    }

    private renderFocusHeader(target: PickTarget): void {
        const bar = el('div', 'focus-bar');
        const back = el('button', 'demo-btn', '← Semua menu');
        back.type = 'button';
        back.addEventListener('click', () => {
            this.clearFocus();
            this.render(false);
        });
        bar.append(back, el('h1', 'wb-title', target.label));
        this.centerPane.appendChild(bar);
    }

    private inspectorHost(cfg: GameConfig): InspectorHost {
        return {
            cfg,
            root: this.cb.getEditableRoot(),
            state: this.inspector,
            commit: (mutator) => this.cb.commitMutation(mutator),
            rerender: () => this.render(),
            jump: (scene) => this.cb.onSectionChanged('components', scene),
            replaceImage: (key) => this.cb.requestImageUpload(key, cfg.assets.spritesheets[key] ? 'spritesheet' : 'image'),
            listen: (key) => this.cb.previewAudio(key)
        };
    }

    public getJsonScope(): JsonScopeBridge {
        const cfg = this.cb.getNormalized();
        switch (this.state.section) {
            case 'components':
                return {
                    label: 'Seluruh Konfigurasi',
                    extract: (root) => root,
                    merge: (root, updated) => (isObj(updated) ? updated : root)
                };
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
                    label: 'Tema, Font & Komponen',
                    extract: (root) => ({
                        theme: root.theme ?? cfg.theme,
                        uiComponents: isObj(root.ui) ? root.ui.components : cfg.ui.components
                    }),
                    merge: (root, updated) => {
                        if (!isObj(updated)) return root;
                        const prevUi = isObj(root.ui) ? root.ui : {};
                        return {
                            ...root,
                            theme: updated.theme ?? root.theme,
                            ui: updated.uiComponents ? { ...prevUi, components: updated.uiComponents } : root.ui
                        };
                    }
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
        const target = this.focusRef ? resolvePick(this.focusRef, cfg) : null;
        if (this.focusRef && !target) this.clearFocus();
        this.centerPane.classList.toggle('focus-mode', target !== null);
        if (target) this.renderFocusHeader(target);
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
            case 'components':
                if (target?.kind === 'fields') {
                    renderFocusedComponent(this.inspectorHost(cfg), this.centerPane, target.fields, target.slot);
                    break;
                }
                this.centerPane.appendChild(
                    createSectionHeader(
                        'Bongkar Pasang',
                        'Semua Komponen Game',
                        'Setiap bagian bisa diubah, dipindah, digandakan, atau dilepas'
                    )
                );
                renderComponentInspector(this.inspectorHost(cfg), this.centerPane);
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
                'Identitas & Layar',
                'Brand, Portal, Maskot & Teks per Layar',
                'Pilih sub-area di bawah agar pengaturan tetap ringkas dan terorganisir'
            )
        );

        const subBar = el('div', 'sub-switch-bar');
        const tabs: Array<{ id: EditorSelectionState['identityTab']; label: string }> = [
            { id: 'brand', label: 'Identitas Brand' },
            { id: 'portal', label: 'Portal, Maskot & Layar' },
            { id: 'copy', label: 'Teks per Layar' }
        ];
        for (const t of tabs) {
            const btn = el(
                'button',
                `sub-switch-btn${this.state.identityTab === t.id ? ' active' : ''}`,
                t.label
            );
            btn.type = 'button';
            btn.addEventListener('click', () => {
                this.state.identityTab = t.id;
                this.render(false);
            });
            subBar.appendChild(btn);
        }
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
                createTextField('Subjudul (Opsional)', cfg.meta.subtitle, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'meta').subtitle = val;
                    })
                )
            );
            brandGroup.appendChild(grid);

            const studioGroup = createGroupCard('Mode Workbench Studio');
            studioGroup.appendChild(
                createToggleSwitchField(
                    'Izinkan Mode Studio di Desktop',
                    cfg.meta.showDemoBar,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            this.ensureObj(d, 'meta').showDemoBar = val;
                        }),
                    'Pada perangkat mobile WebView produksi, Studio otomatis disembunyikan kecuali ?demo=1'
                )
            );

            this.centerPane.append(brandGroup, studioGroup);
            return;
        }

        if (this.state.identityTab === 'portal') {
            const titleCfg = cfg.ui.layout.title;
            const mascotCfg = titleCfg.mascot;

            // 1. Portal Isekai Integrated Inspector
            const portalGroup = createGroupCard('Komponen Portal (Layar Judul)');
            const portalRow = el('div', 'unit-preview-row');
            const portalThumb = el('div', 'unit-thumb-stage');
            portalThumb.appendChild(createTextureCanvas(titleCfg.portalSheetKey || 'portal_isekai', 76));
            const portalActions = el('div', 'subitem-list');
            const swapPortalBtn = el('button', 'icon-action-btn');
            swapPortalBtn.type = 'button';
            swapPortalBtn.append(makeLucideIcon(Upload, 13), el('span', undefined, 'Ganti Tekstur Portal'));
            swapPortalBtn.addEventListener('click', () =>
                this.cb.requestImageUpload(titleCfg.portalSheetKey || 'portal_isekai')
            );
            portalActions.append(
                el('div', 'field-hint', `Key tekstur aktif: ${titleCfg.portalSheetKey || 'portal_isekai'}`),
                swapPortalBtn
            );
            portalRow.append(portalThumb, portalActions);

            const portalGrid = el('div', 'form-grid');
            portalGrid.append(
                createColorCardField('Warna Cahaya Portal', titleCfg.portalGlowColor, (hex) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'title').portalGlowColor = hex;
                    })
                ),
                createNumberStepperField('Jumlah Partikel Portal', titleCfg.sparkleCount, 0, 24, 1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'title').sparkleCount = Math.max(0, Math.round(val));
                    })
                ),
                createTextField('Petunjuk Tap Portal', cfg.ui.copy.portalTapHint, (val) =>
                    this.cb.commitMutation((d) => {
                        const ui = this.ensureObj(d, 'ui');
                        this.ensureObj(ui, 'copy').portalTapHint = val;
                    })
                )
            );
            const portalAdv = el('div', 'form-grid');
            portalAdv.append(
                createTextField('Key Tekstur Portal', titleCfg.portalSheetKey, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'title').portalSheetKey = val;
                    }), { mono: true }
                ),
                createNumberStepperField('Lebar Frame (px)', titleCfg.portalFrameWidth, 16, 512, 8, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'title').portalFrameWidth = Math.max(16, Math.round(val));
                    })
                ),
                createNumberStepperField('Tinggi Frame (px)', titleCfg.portalFrameHeight, 16, 512, 8, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'title').portalFrameHeight = Math.max(16, Math.round(val));
                    })
                ),
                createNumberStepperField('Total Frame Animasi', titleCfg.portalFrameCount, 1, 24, 1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'title').portalFrameCount = Math.max(1, Math.round(val));
                    })
                )
            );

            portalGroup.append(
                createToggleSwitchField('Tampilkan Portal', titleCfg.showPortalRing, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'title').showPortalRing = val;
                    })
                ),
                portalRow,
                portalGrid,
                createCollapsibleAdvanced('Pengaturan Teknis Frame Portal', [portalAdv])
            );

            // 2. Mascot Interactive Inspector
            const mascotGroup = createGroupCard('Komponen Maskot Interaktif (Layar Judul)');
            const mascotTexKey =
                mascotCfg.spriteKeyOverride || cfg.hero.portraitKey || cfg.hero.spriteKey;
            const mascotRow = el('div', 'unit-preview-row');
            const mascotThumb = el('div', 'unit-thumb-stage');
            mascotThumb.appendChild(createTextureCanvas(mascotTexKey, 76));
            const mascotActions = el('div', 'subitem-list');
            const swapMascotBtn = el('button', 'icon-action-btn');
            swapMascotBtn.type = 'button';
            swapMascotBtn.append(makeLucideIcon(Upload, 13), el('span', undefined, 'Ganti Gambar Maskot'));
            swapMascotBtn.addEventListener('click', () => this.cb.requestImageUpload(mascotTexKey));
            mascotActions.append(
                el('div', 'field-hint', `Asset aktif: ${mascotTexKey}`),
                swapMascotBtn
            );
            mascotRow.append(mascotThumb, mascotActions);

            const mascotGrid = el('div', 'form-grid');
            mascotGrid.append(
                createSelectField(
                    'Sumber Aset Maskot',
                    mascotCfg.assetMode,
                    [
                        { value: 'auto', label: 'Otomatis (Portrait jika ada)' },
                        { value: 'portrait', label: 'Portrait Meja Counter' },
                        { value: 'spritesheet', label: 'Spritesheet Tempur Beranimasi' }
                    ],
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            const t = this.ensureObj(lay, 'title');
                            this.ensureObj(t, 'mascot').assetMode = val;
                        })
                ),
                createColorCardField('Warna Aura Maskot', mascotCfg.auraColor, (hex) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        const t = this.ensureObj(lay, 'title');
                        this.ensureObj(t, 'mascot').auraColor = hex;
                    })
                ),
                createTextField('Teks Bubble Saat Diam (Idle)', mascotCfg.idleHintText, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        const t = this.ensureObj(lay, 'title');
                        this.ensureObj(t, 'mascot').idleHintText = val || '...';
                    })
                ),
                createNumberStepperField(
                    'Tutup Dialog Otomatis (Detik)',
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
                    '0 = tetap terbuka sampai ditekan lagi'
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

            mascotGroup.append(
                createToggleSwitchField('Tampilkan Maskot di Layar Judul', mascotCfg.enabled, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        const t = this.ensureObj(lay, 'title');
                        this.ensureObj(t, 'mascot').enabled = val;
                    })
                ),
                createToggleSwitchField(
                    'Maskot Interaktif (Tap untuk Sapaan)',
                    mascotCfg.interactive,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            const t = this.ensureObj(lay, 'title');
                            this.ensureObj(t, 'mascot').interactive = val;
                        }),
                    'Bubble tampil ringkas "..." sebelum maskot ditekan'
                ),
                createToggleSwitchField('Aura Cahaya & Uap Counter', mascotCfg.showAura, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        const t = this.ensureObj(lay, 'title');
                        this.ensureObj(t, 'mascot').showAura = val;
                    })
                ),
                mascotRow,
                mascotGrid,
                el('div', 'wb-kicker', 'Daftar Dialog Sapaan & Tips Maskot'),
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

            // 3. Quick Experience Presets & Basic Toggles (Non-Coder Friendly)
            const presetCard = createGroupCard('Pilih Gaya Permainan (1 Klik)');
            const presetHint = el(
                'p',
                'studio-helper-text',
                'Pilih preset siap pakai untuk langsung menyesuaikan tingkat kemudahan bagi pelanggan kafe.'
            );
            presetHint.style.cssText = 'margin:0 0 10px;font-size:12px;color:var(--studio-text-muted);line-height:1.45;';
            const presetRow = el('div', 'studio-preset-row');
            const applyStylePreset = (mode: 'casual' | 'classic') => {
                this.cb.commitMutation((d) => {
                    const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                    const t = this.ensureObj(lay, 'title');
                    const ob = this.ensureObj(lay, 'orderBoard');
                    const b = this.ensureObj(lay, 'battle');
                    // Card size on screen stays the same whatever the resolution of the card art
                    const cellW = this.cb.getNormalized().ui.components.cardSheet.cellWidth;
                    if (mode === 'casual') {
                        t.showGuideAsIcon = true;
                        t.showMicroGuide = false;
                        ob.minimalTickets = true;
                        b.autoEndTurn = true;
                        b.cardPlayMode = 'instant';
                        b.simpleCardFaces = true;
                        b.showPileButtons = false;
                        b.showTurnPill = false;
                        b.showCoachBanner = false;
                        b.showHelperStrip = false;
                        b.fanCardScale = Number((163 / cellW).toFixed(1));
                        b.fanSpacingPx = 148;
                        b.fanAngleStep = 3.0;
                    } else {
                        t.showGuideAsIcon = false;
                        ob.minimalTickets = false;
                        b.autoEndTurn = false;
                        b.cardPlayMode = 'inspect';
                        b.simpleCardFaces = false;
                        b.showPileButtons = true;
                        b.showTurnPill = true;
                        b.showCoachBanner = true;
                        b.showHelperStrip = true;
                        b.fanCardScale = Number((177 / cellW).toFixed(1));
                        b.fanSpacingPx = 132;
                        b.fanAngleStep = 4.5;
                    }
                });
                this.render();
            };
            const btnCasual = el('button', 'demo-btn primary-btn', 'Mode Kasual 3 Detik');
            btnCasual.type = 'button';
            btnCasual.addEventListener('click', () => applyStylePreset('casual'));
            const btnClassic = el('button', 'demo-btn ghost-btn', 'Mode Klasik Lengkap');
            btnClassic.type = 'button';
            btnClassic.addEventListener('click', () => applyStylePreset('classic'));
            presetRow.append(btnCasual, btnClassic);
            presetCard.append(presetHint, presetRow);

            const layoutGroup = createGroupCard('Pengaturan Dasar Alur Main');
            layoutGroup.append(
                createToggleSwitchField(
                    'Tampilkan Daftar Menu / Pesanan',
                    cfg.ui.layout.orderBoard.enableOrderBoard,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'orderBoard').enableOrderBoard = val;
                        }),
                    'Jika dimatikan, pelanggan langsung masuk ke tantangan pertama'
                ),
                createToggleSwitchField(
                    'Otomatis Ganti Giliran saat Energi Habis',
                    cfg.ui.layout.battle.autoEndTurn,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'battle').autoEndTurn = val;
                        }),
                    'Cocok untuk pemain awam agar tidak bingung menekan Akhiri Giliran'
                ),
                createSelectField(
                    'Cara Memainkan Kartu',
                    cfg.ui.layout.battle.cardPlayMode,
                    [
                        { value: 'instant', label: '1x Ketuk Langsung Main (Paling Mudah)' },
                        { value: 'inspect', label: 'Ketuk Lihat → Ketuk/Geser Main' }
                    ],
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'battle').cardPlayMode = val === 'inspect' ? 'inspect' : 'instant';
                        })
                ),
                createToggleSwitchField(
                    'Tampilan Tiket Menu Ringkas',
                    cfg.ui.layout.orderBoard.minimalTickets,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'orderBoard').minimalTickets = val;
                        }),
                    'Hanya menampilkan ikon, nama menu, bintang, dan tombol main'
                )
            );

            const advToggleWrap = el('div', 'form-stack');
            advToggleWrap.append(
                createToggleSwitchField('Panduan 3 Langkah di Layar Awal', titleCfg.showMicroGuide, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'title').showMicroGuide = val;
                    })
                ),
                createToggleSwitchField(
                    'Tombol Panduan jadi Ikon "?" di Sudut Atas',
                    titleCfg.showGuideAsIcon,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'title').showGuideAsIcon = val;
                        })
                ),
                createToggleSwitchField(
                    'Bintang Kesulitan & Gambar Lawan di Tiket',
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
                    'Wajah Kartu Ringkas (Ikon + Angka)',
                    cfg.ui.layout.battle.simpleCardFaces,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'battle').simpleCardFaces = val;
                        })
                ),
                createToggleSwitchField('Tampilkan Jumlah Sisa Kartu', cfg.ui.layout.battle.showPileButtons, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').showPileButtons = val;
                    })
                ),
                createToggleSwitchField('Tampilkan Label Giliran di Atas', cfg.ui.layout.battle.showTurnPill, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').showTurnPill = val;
                    })
                ),
                createToggleSwitchField('Tampilkan Petunjuk Melayang', cfg.ui.layout.battle.showCoachBanner, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').showCoachBanner = val;
                    })
                ),
                createSelectField(
                    'Tampilan Pilih Level',
                    cfg.ui.layout.orderBoard.view,
                    [
                        { value: 'stairs', label: 'Tangga Dungeon (pintu per level)' },
                        { value: 'list', label: 'Daftar Tiket' }
                    ],
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                            this.ensureObj(lay, 'orderBoard').view = val === 'stairs' ? 'stairs' : 'list';
                        })
                ),
                createToggleSwitchField('Rincian Skor di Struk', cfg.ui.layout.result.showScoreBreakdown, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'result').showScoreBreakdown = val;
                    })
                ),
                createToggleSwitchField('Simpan Progres di Perangkat Pemain', cfg.meta.saveProgress, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'meta').saveProgress = val;
                    })
                ),
                createToggleSwitchField('Layar Penuh Otomatis di HP', cfg.render.autoFullscreen, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'render').autoFullscreen = val;
                    })
                ),
                createToggleSwitchField('Hemat Baterai Saat Layar Diam', cfg.render.idleFps > 0, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'render').idleFps = val ? 30 : 0;
                    })
                ),
                createToggleSwitchField('Tombol ke Platform (Judul & Struk)', cfg.ui.hostActions.enabled, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(this.ensureObj(d, 'ui'), 'hostActions').enabled = val;
                    })
                ),
                createToggleSwitchField('Teks Bantuan di Area Pertarungan', cfg.ui.layout.battle.showHelperStrip, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').showHelperStrip = val;
                    })
                ),
                createSelectField(
                    'Posisi Tangan Kartu',
                    cfg.ui.layout.battle.handMode,
                    [
                        { value: 'fan', label: 'Kipas Melengkung (Rekomendasi HP)' },
                        { value: 'grid', label: 'Kotak 2×2' }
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
                createNumberStepperField('Ukuran Karakter Utama', cfg.ui.layout.battle.heroScale, 0.5, 2, 0.1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').heroScale = Number(val.toFixed(2));
                    })
                ),
                createNumberStepperField('Ukuran Monster', cfg.ui.layout.battle.enemyScale, 0.5, 2, 0.1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').enemyScale = Number(val.toFixed(2));
                    })
                ),
                createNumberStepperField('Ukuran Kartu Kipas', cfg.ui.layout.battle.fanCardScale, 1.8, 3.0, 0.1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').fanCardScale = Number(val.toFixed(2));
                    })
                ),
                createNumberStepperField('Kemiringan Kipas (°)', cfg.ui.layout.battle.fanAngleStep, 0, 10, 0.5, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').fanAngleStep = Number(val.toFixed(1));
                    })
                ),
                createNumberStepperField('Jumlah Kolom Grid', cfg.ui.layout.battle.handColumns, 1, 3, 1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').handColumns = Math.max(1, Math.min(3, Math.round(val)));
                    })
                )
            );

            this.centerPane.append(
                presetCard,
                layoutGroup,
                portalGroup,
                mascotGroup,
                createCollapsibleAdvanced('Pengaturan Tampilan & Skala Lanjutan', [advToggleWrap, advGrid])
            );
            return;
        }

        // Copywriting tab — Filtered by Scene to eliminate scrolling clutter
        const sceneBar = el('div', 'sub-switch-bar');
        const sceneTabs: Array<{ id: EditorSelectionState['copySceneFilter']; label: string }> = [
            { id: 'title', label: 'Layar Judul' },
            { id: 'board', label: 'Papan Order' },
            { id: 'battle', label: 'Arena Battle' },
            { id: 'result', label: 'Struk Hasil' },
            { id: 'tutorial', label: 'Tutorial' }
        ];
        for (const st of sceneTabs) {
            const btn = el(
                'button',
                `sub-switch-btn${this.state.copySceneFilter === st.id ? ' active' : ''}`,
                st.label
            );
            btn.type = 'button';
            btn.addEventListener('click', () => {
                this.state.copySceneFilter = st.id;
                this.render(false);
            });
            sceneBar.appendChild(btn);
        }
        this.centerPane.appendChild(sceneBar);

        const c = cfg.ui.copy;
        const sceneCopyMap: Record<
            Exclude<EditorSelectionState['copySceneFilter'], 'tutorial'>,
            { title: string; fields: Array<{ key: keyof typeof c; label: string }> }
        > = {
            title: {
                title: 'Teks Layar Judul (Portal)',
                fields: [
                    { key: 'tagline', label: 'Tagline Utama' },
                    { key: 'portalTapHint', label: 'Petunjuk Tap Portal' },
                    { key: 'startButton', label: 'Tombol Mulai' },
                    { key: 'tutorialButton', label: 'Tombol Tutorial' }
                ]
            },
            board: {
                title: 'Teks Papan Pesanan (Order Board)',
                fields: [
                    { key: 'taskBoardTitle', label: 'Judul Papan' },
                    { key: 'taskBoardHint', label: 'Subjudul Petunjuk' },
                    { key: 'taskCtaPlay', label: 'Tombol Main' },
                    { key: 'taskCtaReplay', label: 'Tombol Ulangi' },
                    { key: 'taskCtaDone', label: 'Badge Selesai' },
                    { key: 'taskCtaLocked', label: 'Label Terkunci' },
                    { key: 'backToTitleButton', label: 'Tombol Kembali' }
                ]
            },
            battle: {
                title: 'Teks Arena Pertarungan (Battle)',
                fields: [
                    { key: 'energyLabel', label: 'Label Energi' },
                    { key: 'turnOwnerPlayer', label: 'Status Giliran Pemain' },
                    { key: 'turnOwnerEnemy', label: 'Status Giliran Musuh' },
                    { key: 'endTurnButton', label: 'Tombol Akhiri Giliran' },
                    { key: 'endTurnConfirmLabel', label: 'Konfirmasi Akhiri Giliran' },
                    { key: 'turnBannerPlayer', label: 'Banner Giliranmu' },
                    { key: 'turnBannerEnemy', label: 'Banner Monster Menyerang' },
                    { key: 'waveClearBanner', label: 'Banner Wave Selesai' },
                    { key: 'helperDefault', label: 'Pesan Bantuan Default' },
                    { key: 'helperNoEnergy', label: 'Pesan Energi Habis' },
                    { key: 'coachTurn1CardHint', label: 'Hint Cepat Turn 1: Kartu' },
                    { key: 'coachTurn1EndHint', label: 'Hint Cepat Turn 1: Akhiri' },
                    { key: 'dragHoldHint', label: 'Petunjuk Geser Kartu' },
                    { key: 'dragPlayHint', label: 'Petunjuk Lepas Kartu' },
                    { key: 'exitConfirmTitle', label: 'Judul Konfirmasi Keluar' },
                    { key: 'exitConfirmBody', label: 'Isi Konfirmasi Keluar' }
                ]
            },
            result: {
                title: 'Teks Layar Struk / Hasil',
                fields: [
                    { key: 'victoryTitle', label: 'Judul Menang' },
                    { key: 'defeatTitle', label: 'Judul Kalah' },
                    { key: 'receiptStampVictory', label: 'Stempel Struk Menang' },
                    { key: 'receiptStampDefeat', label: 'Stempel Struk Kalah' },
                    { key: 'receiptHeader', label: 'Header Struk' },
                    { key: 'receiptFooter', label: 'Ucapan Penutup Struk' },
                    { key: 'nextOrderDirectButton', label: 'Tombol Order Berikutnya' },
                    { key: 'nextTaskButton', label: 'Tombol Kembali Pilih Order' },
                    { key: 'retryButton', label: 'Tombol Coba Lagi' }
                ]
            }
        };

        if (this.state.copySceneFilter === 'tutorial') {
            const tut = c.tutorialUi;
            const tutBox = createGroupCard('Teks Modal Tutorial');
            const tGrid = el('div', 'form-grid');
            tGrid.append(
                createTextField('Judul Modal Tutorial', tut.headerTitle, (val) =>
                    this.cb.commitMutation((d) => {
                        const copy = this.ensureObj(this.ensureObj(d, 'ui'), 'copy');
                        this.ensureObj(copy, 'tutorialUi').headerTitle = val;
                    })
                ),
                createTextField('Tombol Sebelumnya', tut.prevButton, (val) =>
                    this.cb.commitMutation((d) => {
                        const copy = this.ensureObj(this.ensureObj(d, 'ui'), 'copy');
                        this.ensureObj(copy, 'tutorialUi').prevButton = val;
                    })
                ),
                createTextField('Tombol Lanjut', tut.nextButton, (val) =>
                    this.cb.commitMutation((d) => {
                        const copy = this.ensureObj(this.ensureObj(d, 'ui'), 'copy');
                        this.ensureObj(copy, 'tutorialUi').nextButton = val;
                    })
                ),
                createTextField('Tombol Selesai', tut.doneButton, (val) =>
                    this.cb.commitMutation((d) => {
                        const copy = this.ensureObj(this.ensureObj(d, 'ui'), 'copy');
                        this.ensureObj(copy, 'tutorialUi').doneButton = val;
                    })
                )
            );
            tutBox.appendChild(tGrid);

            const slidesList = el('div', 'subitem-list');
            tut.slides.forEach((sl, sIdx) => {
                const card = el('div', 'rank-card-item');
                card.appendChild(el('div', 'wb-kicker', `Slide Tutorial #${sIdx + 1}`));
                const sGrid = el('div', 'form-grid');
                const updateSlide = (patch: Partial<typeof sl>) => {
                    this.cb.commitMutation((d) => {
                        const copy = this.ensureObj(this.ensureObj(d, 'ui'), 'copy');
                        const tObj = this.ensureObj(copy, 'tutorialUi');
                        const arr = Array.isArray(tObj.slides)
                            ? [...(tObj.slides as Array<Record<string, unknown>>)]
                            : tut.slides.map((x) => ({ ...x }));
                        arr[sIdx] = { ...(arr[sIdx] ?? sl), ...patch };
                        tObj.slides = arr;
                    });
                };
                sGrid.append(
                    createTextField('Judul Slide', sl.title, (val) => updateSlide({ title: val })),
                    createTextField('Penjelasan', sl.body, (val) => updateSlide({ body: val })),
                    createTextField('Tips Bawah', sl.tip, (val) => updateSlide({ tip: val }))
                );
                card.appendChild(sGrid);
                slidesList.appendChild(card);
            });
            tutBox.appendChild(slidesList);
            this.centerPane.appendChild(tutBox);
            return;
        }

        const activeGroup = sceneCopyMap[this.state.copySceneFilter];
        const box = createGroupCard(activeGroup.title);
        const grid = el('div', 'form-grid');
        for (const f of activeGroup.fields) {
            const val = c[f.key];
            if (typeof val !== 'string') continue;
            grid.appendChild(
                createTextField(f.label, val, (next) =>
                    this.cb.commitMutation((d) => {
                        const ui = this.ensureObj(d, 'ui');
                        this.ensureObj(ui, 'copy')[f.key] = next;
                    })
                )
            );
        }
        box.appendChild(grid);
        this.centerPane.appendChild(box);
    }

    // --- 2. TEMA, TIPOGRAFI & KOMPONEN ---

    private renderThemeSection(cfg: GameConfig): void {
        this.centerPane.appendChild(
            createSectionHeader(
                'Sistem Desain Game',
                'Palet Warna, Tipografi & Komponen UI',
                'Semua warna, font, tombol, panel, dan kertas struk bisa diubah langsung'
            )
        );

        const subBar = el('div', 'sub-switch-bar');
        const tabs: Array<{ id: EditorSelectionState['themeTab']; label: string }> = [
            { id: 'palette', label: 'Palet Warna' },
            { id: 'typography', label: 'Tipografi' },
            { id: 'components', label: 'Komponen UI & Tombol' }
        ];
        for (const t of tabs) {
            const btn = el(
                'button',
                `sub-switch-btn${this.state.themeTab === t.id ? ' active' : ''}`,
                t.label
            );
            btn.type = 'button';
            btn.addEventListener('click', () => {
                this.state.themeTab = t.id;
                this.render(false);
            });
            subBar.appendChild(btn);
        }
        this.centerPane.appendChild(subBar);

        if (this.state.themeTab === 'palette') {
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
                { key: 'hpBarEnemy', label: 'Bar HP Monster' },
                { key: 'shieldBar', label: 'Bar Perisai (Block)' },
                { key: 'success', label: 'Warna Berhasil / Menang' },
                { key: 'danger', label: 'Warna Bahaya / Kalah' }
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
            leftCol.appendChild(createCollapsibleAdvanced('Warna Lanjutan (HP Bar, Status & Gradasi)', [advColorsGrid]));

            const rightCol = el('div', 'wysiwyg-controls-col');
            const swatchWrap = el('div');
            this.liveThemeSwatchHost = swatchWrap;
            this.populateThemeSwatch(swatchWrap, cfg);
            rightCol.appendChild(swatchWrap);

            split.append(leftCol, rightCol);
            this.centerPane.appendChild(split);
            return;
        }

        if (this.state.themeTab === 'typography') {
            const typo = cfg.theme.typography;
            const BUILTIN_DISPLAY = ['Silkscreen', 'sans-serif', 'serif', 'monospace'];
            const BUILTIN_BODY = ['sans-serif', 'serif', 'monospace', 'Silkscreen'];

            const isCustomDisplay = !BUILTIN_DISPLAY.includes(typo.fontFamily);
            const isCustomBody = !BUILTIN_BODY.includes(typo.bodyFontFamily || 'sans-serif');

            // Card 1: Display / Hero Font
            const dispGroup = createGroupCard('Font Judul, Angka & Tombol (Display Font)');
            const dispOptions = [
                { value: 'Silkscreen', label: 'Silkscreen — Pixel Retro (Bawaan Game)' },
                { value: 'sans-serif', label: 'Sans-Serif OS — Modern Bersih' },
                { value: 'serif', label: 'Serif — Editorial Klasik' },
                { value: 'monospace', label: 'Monospace — Gaya Terminal' },
                { value: '__custom__', label: 'Custom (Ketik Nama / Path Font Sendiri)...' }
            ];
            const dispSelectVal = isCustomDisplay ? '__custom__' : typo.fontFamily;
            const dispPreview = el('div', 'typo-sample-box');
            const dispSampleTxt = el(
                'div',
                'typo-sample-display',
                `${cfg.meta.gameTitle} • 123 PTS • ${cfg.ui.copy.startButton}`
            );
            dispSampleTxt.style.fontFamily = typo.fontFamily
                ? `"${typo.fontFamily}", ${typo.fallbackFont || 'monospace'}`
                : 'monospace';
            dispPreview.append(
                el('div', 'wb-kicker', 'Pratinjau Teks Judul & Tombol'),
                dispSampleTxt
            );

            dispGroup.append(
                createSelectField('Pilih Gaya Font Judul', dispSelectVal, dispOptions, (val) => {
                    this.cb.commitMutation((d) => {
                        const t = this.ensureObj(this.ensureObj(d, 'theme'), 'typography');
                        if (val === '__custom__') {
                            if (BUILTIN_DISPLAY.includes(String(t.fontFamily || ''))) {
                                t.fontFamily = 'CustomGameFont';
                            }
                        } else {
                            t.fontFamily = val;
                            t.fontUrl = val === 'Silkscreen' ? './assets/fonts/Silkscreen-Regular.ttf' : '';
                        }
                    });
                    this.render(false);
                }),
                dispPreview
            );

            if (isCustomDisplay) {
                const customDispGrid = el('div', 'form-grid');
                customDispGrid.append(
                    createTextField('Nama Font Family Custom', typo.fontFamily, (val) =>
                        this.cb.commitMutation((d) => {
                            this.ensureObj(this.ensureObj(d, 'theme'), 'typography').fontFamily = val;
                        })
                    ),
                    createTextField('Path / URL File Font (.ttf/.woff2)', typo.fontUrl, (val) =>
                        this.cb.commitMutation((d) => {
                            this.ensureObj(this.ensureObj(d, 'theme'), 'typography').fontUrl = val;
                        }), { mono: true }
                    )
                );
                dispGroup.appendChild(customDispGrid);
            } else {
                dispGroup.appendChild(
                    el('div', 'field-hint', 'Pilih "Custom..." di dropdown jika ingin memakai file .ttf/.woff2 sendiri.')
                );
            }

            // Card 2: Body / Description Font
            const bodyGroup = createGroupCard('Font Deskripsi, Tips & Dialog Maskot (Body Font)');
            const bodyOptions = [
                { value: 'sans-serif', label: 'Sans-Serif — Bersih & Mudah Dibaca (Disarankan)' },
                { value: 'serif', label: 'Serif — Klasik Hangat' },
                { value: 'monospace', label: 'Monospace — Teknis' },
                { value: 'Silkscreen', label: 'Silkscreen — Pixel (Kurang cocok untuk kalimat panjang)' },
                { value: '__custom__', label: 'Custom (Ketik Nama / Path Font Sendiri)...' }
            ];
            const currentBody = typo.bodyFontFamily || 'sans-serif';
            const bodySelectVal = isCustomBody ? '__custom__' : currentBody;
            const bodyPreview = el('div', 'typo-sample-box');
            const bodySampleTxt = el(
                'div',
                'typo-sample-body',
                cfg.tasks[0]?.flavorText ||
                    'Gunakan Energi tiap giliran untuk memainkan kartu dan kalahkan semua monster di arena!'
            );
            bodySampleTxt.style.fontFamily = currentBody;
            bodyPreview.append(
                el('div', 'wb-kicker', 'Pratinjau Teks Deskripsi & Dialog'),
                bodySampleTxt
            );

            bodyGroup.append(
                createSelectField('Pilih Gaya Font Deskripsi', bodySelectVal, bodyOptions, (val) => {
                    this.cb.commitMutation((d) => {
                        const t = this.ensureObj(this.ensureObj(d, 'theme'), 'typography');
                        if (val === '__custom__') {
                            if (BUILTIN_BODY.includes(String(t.bodyFontFamily || 'sans-serif'))) {
                                t.bodyFontFamily = 'CustomBodyFont';
                            }
                        } else {
                            t.bodyFontFamily = val;
                            t.bodyFontUrl = val === 'Silkscreen' ? './assets/fonts/Silkscreen-Regular.ttf' : '';
                        }
                    });
                    this.render(false);
                }),
                bodyPreview
            );

            if (isCustomBody) {
                const customBodyGrid = el('div', 'form-grid');
                customBodyGrid.append(
                    createTextField('Nama Font Deskripsi Custom', currentBody, (val) =>
                        this.cb.commitMutation((d) => {
                            this.ensureObj(this.ensureObj(d, 'theme'), 'typography').bodyFontFamily = val;
                        })
                    ),
                    createTextField('Path / URL File Font (.ttf/.woff2)', typo.bodyFontUrl, (val) =>
                        this.cb.commitMutation((d) => {
                            this.ensureObj(this.ensureObj(d, 'theme'), 'typography').bodyFontUrl = val;
                        }), { mono: true }
                    )
                );
                bodyGroup.appendChild(customBodyGrid);
            }

            this.centerPane.append(dispGroup, bodyGroup);
            return;
        }

        // Sub-tab 3: Komponen UI & Tombol (Modular Selector + Contextual Inspector)
        const comps = cfg.ui.components;
        const compMetas: Array<{ key: UiComponentKey; label: string; kind: string }> = [
            { key: 'primaryButton', label: 'Tombol Utama', kind: 'Button' },
            { key: 'secondaryButton', label: 'Tombol Sekunder', kind: 'Button' },
            { key: 'endTurnButton', label: 'Akhiri Giliran', kind: 'Button' },
            { key: 'hudButton', label: 'Tombol HUD', kind: 'Icon Btn' },
            { key: 'panel', label: 'Panel & Tiket', kind: '9-Slice' },
            { key: 'cardFrame', label: 'Bingkai Kartu', kind: 'Card' },
            { key: 'receiptPaper', label: 'Kertas Struk', kind: 'Receipt' }
        ];

        const strip = el('div', 'visual-strip-block');
        strip.appendChild(el('div', 'strip-section-label', 'Pilih Komponen UI untuk Dikustomisasi'));
        const compGrid = el('div', 'visual-card-grid');

        for (const cm of compMetas) {
            const compCfg = comps[cm.key];
            const tile = el('button', `visual-tile${this.state.componentKey === cm.key ? ' active' : ''}`);
            tile.type = 'button';

            const top = el('div', 'visual-tile-top');
            const stripe = el('span', 'tile-stripe');
            stripe.style.backgroundColor =
                compCfg.states.idleTint !== '#FFFFFF' ? compCfg.states.idleTint : cfg.theme.palette.primary;
            top.append(stripe, el('span', 'tile-cost-badge', cm.kind));

            const wrap = el('div', 'tile-canvas-wrap');
            wrap.appendChild(createTextureCanvas(compCfg.textureKey, 44));

            tile.append(top, wrap, el('div', 'tile-name', cm.label), el('div', 'tile-meta', compCfg.textureKey));
            tile.addEventListener('click', () => {
                this.state.componentKey = cm.key;
                this.render(false);
            });
            compGrid.appendChild(tile);
        }
        strip.appendChild(compGrid);
        this.centerPane.appendChild(strip);

        const activeKey = this.state.componentKey;
        const activeMeta = compMetas.find((m) => m.key === activeKey) ?? compMetas[0];
        const activeComp = comps[activeKey];
        const isButtonComp =
            activeKey === 'primaryButton' ||
            activeKey === 'secondaryButton' ||
            activeKey === 'endTurnButton' ||
            activeKey === 'hudButton';

        const mutateActiveComp = (fn: (compObj: Record<string, unknown>) => void) => {
            this.cb.commitMutation((d) => {
                const ui = this.ensureObj(d, 'ui');
                const cMap = this.ensureObj(ui, 'components');
                const comp = this.ensureObj(cMap, activeKey);
                fn(comp);
            });
        };

        const split = el('div', 'wysiwyg-split');
        const previewCol = el('div', 'wysiwyg-preview-col');
        const prevBox = el('div', 'component-preview-box');
        prevBox.style.background = `linear-gradient(180deg, ${cfg.theme.palette.bgStageTop}, ${cfg.theme.palette.bgStageBottom})`;

        const texStage = el('div', 'unit-thumb-stage');
        texStage.appendChild(createTextureCanvas(activeComp.textureKey, 80));

        const swapTexBtn = el('button', 'icon-action-btn');
        swapTexBtn.type = 'button';
        swapTexBtn.style.width = '100%';
        swapTexBtn.style.justifyContent = 'center';
        swapTexBtn.append(makeLucideIcon(Upload, 13), el('span', undefined, 'Ganti Tekstur 9-Slice'));
        swapTexBtn.addEventListener('click', () => this.cb.requestImageUpload(activeComp.textureKey));

        const sampleEl = el('div', 'swatch-cta-preview', activeMeta.label.toUpperCase());
        sampleEl.style.backgroundColor =
            activeComp.states.idleTint !== '#FFFFFF'
                ? activeComp.states.idleTint
                : isButtonComp
                  ? cfg.theme.palette.primary
                  : cfg.theme.palette.panelBg;
        sampleEl.style.color = activeComp.textColor;
        sampleEl.style.fontFamily = cfg.theme.typography.fontFamily
            ? `"${cfg.theme.typography.fontFamily}", ${cfg.theme.typography.fallbackFont || 'monospace'}`
            : 'monospace';

        prevBox.append(el('div', 'wb-kicker', `Preview: ${activeMeta.label}`), texStage, sampleEl, swapTexBtn);
        previewCol.appendChild(prevBox);

        const controlsCol = el('div', 'wysiwyg-controls-col');
        const styleGrp = createGroupCard(`Pengaturan ${activeMeta.label}`);
        const styleGrid = el('div', 'form-grid');
        styleGrid.append(
            createColorCardField('Warna Dasar / Tint Idle', activeComp.states.idleTint, (hex) =>
                mutateActiveComp((c) => {
                    this.ensureObj(c, 'states').idleTint = hex;
                })
            ),
            createColorCardField('Warna Saat Ditekan (Pressed)', activeComp.states.pressedTint, (hex) =>
                mutateActiveComp((c) => {
                    this.ensureObj(c, 'states').pressedTint = hex;
                })
            )
        );

        if (isButtonComp) {
            styleGrid.append(
                createColorCardField('Warna Teks Tombol', activeComp.textColor, (hex) =>
                    mutateActiveComp((c) => {
                        c.textColor = hex;
                    })
                ),
                createNumberStepperField('Ukuran Font Tombol', activeComp.fontSize, 12, 36, 1, (val) =>
                    mutateActiveComp((c) => {
                        c.fontSize = Math.round(val);
                    })
                ),
                createNumberStepperField('Ketebalan Outline Teks', activeComp.strokeThickness, 0, 8, 1, (val) =>
                    mutateActiveComp((c) => {
                        c.strokeThickness = Math.max(0, Math.round(val));
                    })
                )
            );
            if (activeKey === 'endTurnButton') {
                styleGrid.appendChild(
                    createColorCardField(
                        'Warna Saat Energi Habis (Siap)',
                        activeComp.readyBgTint || cfg.theme.palette.success,
                        (hex) =>
                            mutateActiveComp((c) => {
                                c.readyBgTint = hex;
                            })
                    )
                );
            }
        }
        styleGrp.appendChild(styleGrid);

        if (activeKey === 'cardFrame') {
            styleGrp.appendChild(
                createToggleSwitchField(
                    'Gunakan Master Sheet Frame Kartu (8 Gaya)',
                    cfg.ui.components.cardSheet.enabled,
                    (val) =>
                        this.cb.commitMutation((d) => {
                            const ui = this.ensureObj(d, 'ui');
                            const cMap = this.ensureObj(ui, 'components');
                            this.ensureObj(cMap, 'cardSheet').enabled = val;
                        }),
                    'Jika aktif, kategori Attack/Defend/Utility/Buff memakai frame dari card_textures_sheet.png'
                )
            );
        }

        const advCompGrid = el('div', 'form-grid');
        advCompGrid.append(
            createTextField('Key Tekstur Komponen', activeComp.textureKey, (val) =>
                mutateActiveComp((c) => {
                    c.textureKey = val;
                }), { mono: true }
            ),
            createNumberStepperField('Margin Kiri 9-Slice', activeComp.nineSlice.left, 0, 64, 1, (val) =>
                mutateActiveComp((c) => {
                    this.ensureObj(c, 'nineSlice').left = Math.max(0, Math.round(val));
                })
            ),
            createNumberStepperField('Margin Kanan 9-Slice', activeComp.nineSlice.right, 0, 64, 1, (val) =>
                mutateActiveComp((c) => {
                    this.ensureObj(c, 'nineSlice').right = Math.max(0, Math.round(val));
                })
            ),
            createNumberStepperField('Margin Atas 9-Slice', activeComp.nineSlice.top, 0, 64, 1, (val) =>
                mutateActiveComp((c) => {
                    this.ensureObj(c, 'nineSlice').top = Math.max(0, Math.round(val));
                })
            ),
            createNumberStepperField('Margin Bawah 9-Slice', activeComp.nineSlice.bottom, 0, 64, 1, (val) =>
                mutateActiveComp((c) => {
                    this.ensureObj(c, 'nineSlice').bottom = Math.max(0, Math.round(val));
                })
            )
        );

        controlsCol.append(
            styleGrp,
            createCollapsibleAdvanced('Pengaturan Teknis 9-Slice & Tekstur', [advCompGrid])
        );
        split.append(previewCol, controlsCol);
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

        grid.classList.add('level-grid');
        strip.appendChild(grid);
        this.centerPane.appendChild(strip);
        const active = grid.querySelector<HTMLElement>('.visual-tile.active');
        if (active) grid.scrollTop = active.offsetTop - 8;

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
            createNumberStepperField('Nomor Level', task.levelNumber, 1, 9999, 1, (val) =>
                this.mutateTask(idx, (t) => {
                    t.levelNumber = Math.max(1, Math.round(val));
                })
            ),
            createNumberStepperField('Lampu Kesulitan', task.difficulty, 1, Math.max(1, cfg.ui.stageMap.geometry.lamps.length), 1, (val) =>
                this.mutateTask(idx, (t) => {
                    t.difficulty = Math.max(1, Math.round(val));
                })
            ),
            createNumberStepperField('Poin Hadiah (PTS)', task.rewardPoints, 0, 9999, 10, (val) =>
                this.mutateTask(idx, (t) => {
                    t.rewardPoints = Math.max(0, Math.round(val));
                })
            ),
            createSelectField(
                'Latar Arena Tempur',
                task.stageOverride?.bgKey || cfg.ui.sceneAssets.battleBg,
                [...new Set([cfg.ui.sceneAssets.battleBg, ...Object.keys(cfg.assets.images).filter((k) => k.startsWith('bg_'))])].map(
                    (k) => ({ value: k, label: getFriendlyAssetName(k) })
                ),
                (val) => {
                    this.setStageOverride(idx, { bgKey: val });
                    this.cb.onSectionChanged('orders', 'BattleScene', { taskId: task.id });
                }
            ),
            createSelectField(
                'Suasana (Partikel)',
                task.stageOverride?.ambientFx ?? 'none',
                ['none', 'steam', 'breeze', 'fireflies', 'dust', 'embers'].map((v) => ({ value: v, label: v })),
                (val) => this.setStageOverride(idx, { ambientFx: val as NonNullable<TaskDef['stageOverride']>['ambientFx'] })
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

        const mapGrid = el('div', 'form-grid');
        const mapKeys = [...new Set([...Object.keys(cfg.assets.images), ...Object.keys(cfg.assets.spritesheets)])];
        const mapParts = [
            ['door', 'Pintu'], ['floor', 'Lantai'], ['stairs', 'Anak Tangga'],
            ['lampOn', 'Lampu Nyala'], ['lampOff', 'Lampu Mati']
        ] as const;
        for (const [part, label] of mapParts) {
            mapGrid.appendChild(
                createSelectField(
                    label,
                    task.mapOverride?.[part] ?? '',
                    [
                        { value: '', label: `Bawaan (${cfg.ui.stageMap.assets[part]})` },
                        ...mapKeys.filter((k) => k.startsWith('map_')).map((k) => ({ value: k, label: k }))
                    ],
                    (val) =>
                        this.mutateTask(idx, (t) => {
                            const next = { ...(t.mapOverride ?? {}), [part]: val };
                            if (!val) delete next[part];
                            t.mapOverride = next;
                        })
                )
            );
        }

        controlsCol.append(
            this.buildLevelOrderCard(cfg, idx),
            infoGrp,
            waveGrp,
            createCollapsibleAdvanced('Tampilan Anak Tangga Level Ini', [mapGrid]),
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
                'Kelompokkan berdasarkan kategori agar cepat menemukan aset yang ingin diganti'
            )
        );

        const subBar = el('div', 'sub-switch-bar');
        const tabImgs = el(
            'button',
            `sub-switch-btn${this.state.assetTab === 'images' ? ' active' : ''}`,
            'Galeri Gambar'
        );
        tabImgs.type = 'button';
        tabImgs.addEventListener('click', () => {
            this.state.assetTab = 'images';
            this.render(false);
        });
        const tabAudio = el(
            'button',
            `sub-switch-btn${this.state.assetTab === 'audio' ? ' active' : ''}`,
            'Musik & Efek Suara'
        );
        tabAudio.type = 'button';
        tabAudio.addEventListener('click', () => {
            this.state.assetTab = 'audio';
            this.render(false);
        });
        subBar.append(tabImgs, tabAudio);
        this.centerPane.appendChild(subBar);

        const root = this.cb.getEditableRoot();

        if (this.state.assetTab === 'images') {
            const imgs =
                isObj(root.assets) && isObj(root.assets.images)
                    ? (root.assets.images as Record<string, string>)
                    : cfg.assets.images;

            const classifyAsset = (k: string): EditorSelectionState['assetCategory'] => {
                if (k.startsWith('bg_')) return 'backgrounds';
                if (k.startsWith('ui_') || k === 'brand_logo') return 'ui';
                if (k.startsWith('hero_') || k.startsWith('enemy_') || k.startsWith('portal_')) return 'characters';
                if (k.startsWith('menu_') || k.startsWith('icon_portafilter') || k.startsWith('icon_steam') || k.startsWith('icon_tray') || k.startsWith('icon_apron') || k.startsWith('icon_doubleshot') || k.startsWith('icon_quicksip')) {
                    return 'items';
                }
                return 'icons';
            };

            const toolbar = el('div', 'asset-toolbar');
            const catBar = el('div', 'sub-switch-bar');
            const cats: Array<{ id: EditorSelectionState['assetCategory']; label: string }> = [
                { id: 'all', label: 'Semua' },
                { id: 'backgrounds', label: 'Latar & Biome' },
                { id: 'ui', label: 'UI & Tombol' },
                { id: 'characters', label: 'Karakter & Portal' },
                { id: 'items', label: 'Menu & Kartu' },
                { id: 'icons', label: 'Ikon Status' }
            ];
            for (const ct of cats) {
                const btn = el(
                    'button',
                    `sub-switch-btn${this.state.assetCategory === ct.id ? ' active' : ''}`,
                    ct.label
                );
                btn.type = 'button';
                btn.addEventListener('click', () => {
                    this.state.assetCategory = ct.id;
                    this.render(false);
                });
                catBar.appendChild(btn);
            }

            const searchInput = el('input', 'field-input asset-search-input');
            searchInput.type = 'search';
            searchInput.placeholder = 'Cari nama atau key aset...';
            searchInput.value = this.state.assetSearch;
            searchInput.addEventListener('input', () => {
                this.state.assetSearch = searchInput.value;
                this.render(false);
                const nextSearch = this.centerPane.querySelector<HTMLInputElement>('.asset-search-input');
                if (nextSearch) {
                    nextSearch.focus();
                    nextSearch.setSelectionRange(nextSearch.value.length, nextSearch.value.length);
                }
            });
            toolbar.append(catBar, searchInput);
            this.centerPane.appendChild(toolbar);

            const query = this.state.assetSearch.trim().toLowerCase();
            const entries = Object.entries(imgs).filter(([key]) => {
                if (this.state.assetCategory !== 'all' && classifyAsset(key) !== this.state.assetCategory) {
                    return false;
                }
                if (!query) return true;
                return (
                    key.toLowerCase().includes(query) ||
                    getFriendlyAssetName(key).toLowerCase().includes(query)
                );
            });

            const galleryGrp = createGroupCard(`Aset Gambar (${entries.length} item)`);
            const galleryGrid = el('div', 'asset-gallery-grid');

            for (const [key] of entries) {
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
            this.centerPane.appendChild(galleryGrp);
            return;
        }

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

        this.centerPane.append(this.buildMusicCard(cfg), this.buildHeatCard(cfg));

        const audioCards = el('div', 'audio-card-grid');
        const audioMap =
            isObj(root.assets) && isObj(root.assets.audio)
                ? (root.assets.audio as Record<string, string>)
                : cfg.assets.audio;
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

        this.centerPane.appendChild(audioGrp);
    }

    /** Every layered tune, playable at three temperatures. */
    private buildMusicCard(cfg: GameConfig): HTMLElement {
        const card = createGroupCard('Musik per Tempat');
        const grid = el('div', 'audio-card-grid');
        for (const [key, track] of Object.entries(cfg.assets.music)) {
            const item = el('div', 'audio-row-card');
            const places = track.places.map(getFriendlyAssetName).join(', ');
            item.append(el('span', 'tile-name', getFriendlyAssetName(key)), el('div', 'field-hint', places || `${track.layers.length} lapisan`));
            const row = el('div', 'music-heat-row');
            const levels: Array<[string, number]> = track.layers.length > 1 ? [['Tenang', 0], ['Seru', 0.5], ['Membara', 1]] : [['Putar', 0]];
            for (const [label, heat] of levels) {
                const btn = el('button', 'demo-btn');
                btn.type = 'button';
                btn.append(makeLucideIcon(Play, 12), el('span', undefined, label));
                btn.addEventListener('click', () => this.cb.previewAudio(key, heat));
                row.appendChild(btn);
            }
            item.appendChild(row);
            grid.appendChild(item);
        }
        card.appendChild(grid);
        return card;
    }

    /** How difficulty, depth and danger turn the music up, with the outcome per level. */
    private buildHeatCard(cfg: GameConfig): HTMLElement {
        const card = createGroupCard('Panas Musik Pertarungan');
        const heat = cfg.audioSettings.heat;
        const set = (key: keyof typeof heat, value: number | boolean) => {
            this.cb.commitMutation((d) => {
                this.ensureObj(this.ensureObj(d, 'audioSettings'), 'heat')[key] = value;
            });
            this.render();
        };
        const grid = el('div', 'form-grid');
        const fields: Array<[string, 'base' | 'perDifficulty' | 'depth' | 'lastWave' | 'danger']> = [
            ['Panas awal', 'base'],
            ['Tambah per tingkat kesulitan', 'perDifficulty'],
            ['Tambah di level terdalam', 'depth'],
            ['Tambah di ronde terakhir', 'lastWave'],
            ['Tambah saat nyawa kritis', 'danger']
        ];
        for (const [label, key] of fields) {
            grid.appendChild(createNumberStepperField(label, heat[key], 0, 1, 0.05, (v) => set(key, Number(v.toFixed(2)))));
        }
        card.append(createToggleSwitchField('Musik ikut memanas', heat.enabled, (v) => set('enabled', v)), grid);
        const list = el('div', 'heat-list');
        cfg.tasks.slice(0, 30).forEach((task, i) => {
            const start = musicHeat(cfg, task);
            const peak = musicHeat(cfg, task, { wave: task.waves.length - 1, waves: task.waves.length, lowestHpRatio: 0 });
            const row = el('div', 'heat-row');
            const track = el('span', 'heat-track');
            const fill = el('span', 'heat-fill');
            fill.style.left = `${start * 100}%`;
            fill.style.width = `${Math.max(2, (peak - start) * 100)}%`;
            track.appendChild(fill);
            row.append(el('span', 'heat-name', `${i + 1}. ${task.menuName}`), track, el('span', 'field-hint', `${Math.round(start * 100)}–${Math.round(peak * 100)}%`));
            list.appendChild(row);
        });
        card.appendChild(list);
        return card;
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
            createToggleSwitchField(
                'Reset Perisai Monster Tiap Giliran',
                cfg.rules.resetEnemyBlockEachTurn,
                (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'rules').resetEnemyBlockEachTurn = val;
                    }),
                'Jika mati, sisa Block monster bertahan hingga ditembus serangan pemain'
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
            createToggleSwitchField('Kamera Sinematik Serangan Berat', cfg.rules.juice.heavyCinematic, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(this.ensureObj(d, 'rules'), 'juice').heavyCinematic = val;
                })
            ),
            createNumberStepperField('Batas Damage Serangan Berat', cfg.rules.juice.heavyDamageThreshold, 1, 99, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(this.ensureObj(d, 'rules'), 'juice').heavyDamageThreshold = Math.round(val);
                })
            ),
            createNumberStepperField('Zoom Ancang-Ancang', cfg.rules.juice.windupZoom, 1, 2, 0.05, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(this.ensureObj(d, 'rules'), 'juice').windupZoom = Number(val.toFixed(2));
                })
            ),
            createNumberStepperField('Zoom Benturan', cfg.rules.juice.impactZoom, 1, 2, 0.05, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(this.ensureObj(d, 'rules'), 'juice').impactZoom = Number(val.toFixed(2));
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
        const iconKey = cfg.tasks[cfg.tasks.length - 1].menuIconKey;
        const defaultEnemyId = cfg.enemies[0]?.id ?? 'enemy_bean_grizzly';
        this.cb.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'tasks') as Array<Record<string, unknown>>;
            list.push({
                id,
                levelNumber: Math.max(...cfg.tasks.map((t) => t.levelNumber)) + 1,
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
        });
        this.state.taskIndex = cfg.tasks.length;
        this.render(false);
    }

    private setStageOverride(idx: number, patch: Partial<NonNullable<TaskDef['stageOverride']>>): void {
        this.mutateTask(idx, (t) => {
            t.stageOverride = { ...(t.stageOverride ?? {}), ...patch };
        });
    }

    /** Stairs follow the order of this list: move, duplicate or grow it in bulk. */
    private buildLevelOrderCard(cfg: GameConfig, idx: number): HTMLElement {
        const card = createGroupCard(`Susunan Tangga: anak ${idx + 1} dari ${cfg.tasks.length}`);
        const stamp = Date.now().toString(36);
        const apply = (change: (list: TaskDef[]) => number) => {
            let next = idx;
            this.cb.commitMutation((d) => {
                const list = this.ensureArray(d, 'tasks') as TaskDef[];
                next = change(list);
                // Door numbers follow the stairs
                list.forEach((t, i) => (t.levelNumber = i + 1));
            });
            this.state.taskIndex = next;
            this.render();
        };
        const move = (to: number) =>
            apply((list) => {
                list.splice(to, 0, ...list.splice(idx, 1));
                return to;
            });
        const up = createAddRowButton('Naik', () => move(idx - 1));
        up.disabled = idx === 0;
        const down = createAddRowButton('Turun', () => move(idx + 1));
        down.disabled = idx === cfg.tasks.length - 1;
        const copy = createAddRowButton('Gandakan', () =>
            apply((list) => {
                list.splice(idx + 1, 0, { ...structuredClone(list[idx]), id: `${list[idx].id}_${stamp}` });
                return idx + 1;
            })
        );
        const bulk = createAddRowButton('Tambah Banyak Level', () =>
            apply((list) => {
                const templates = list.slice();
                const start = list.length;
                for (let n = 0; n < this.bulkCount; n++) {
                    const base = structuredClone(templates[n % templates.length]);
                    const harder = 1 + (this.bulkHpStep / 100) * (n + 1);
                    base.id = `task_${stamp}_${n + 1}`;
                    base.waves = (base.waves ?? cfg.tasks[n % templates.length].waves).map((w) => ({
                        ...w,
                        hpMultiplier: Number(((w.hpMultiplier ?? 1) * harder).toFixed(2))
                    }));
                    base.unlockRule = { type: 'PREVIOUS_TASK' };
                    list.push(base);
                }
                return start;
            })
        );
        const row = el('div', 'ins-adds');
        row.append(up, down, copy);
        const grid = el('div', 'form-grid');
        grid.append(
            createNumberStepperField('Jumlah Level Baru', this.bulkCount, 1, 500, 1, (v) => (this.bulkCount = Math.round(v))),
            createNumberStepperField('HP Musuh Naik per Level (%)', this.bulkHpStep, 0, 50, 1, (v) => (this.bulkHpStep = v))
        );
        card.append(row, grid, bulk);
        return card;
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
