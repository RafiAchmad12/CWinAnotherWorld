import {
    ClipboardList,
    Image as ImageIcon,
    Palette,
    Play,
    Plus,
    Minus,
    ReceiptText,
    Swords,
    Tag,
    Trash2,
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
import type { StudioSceneTarget } from '../../types/game';
import { makeLucideIcon } from './lucideIcons';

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
    { id: 'identity', label: 'Identitas & Teks', icon: Tag, defaultScene: 'TitleScene' },
    { id: 'theme', label: 'Tema & Warna', icon: Palette },
    { id: 'cards', label: 'Hero & Kartu', icon: Swords, defaultScene: 'BattleScene' },
    { id: 'orders', label: 'Menu & Monster', icon: ClipboardList, defaultScene: 'OrderBoardScene' },
    { id: 'assets', label: 'Aset & Audio', icon: ImageIcon },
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

export function cloneJson<T>(obj: T): T {
    return JSON.parse(JSON.stringify(obj)) as T;
}

function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function slugifyId(prefix: string, name: string): string {
    const clean = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    return `${prefix}_${clean || Date.now().toString(36)}`;
}

export interface EditorWorkbenchCallbacks {
    getEditableRoot: () => Record<string, unknown>;
    getNormalized: () => GameConfig;
    commitMutation: (mutator: (draft: Record<string, unknown>) => void) => void;
    drawTexture: (canvas: HTMLCanvasElement, key: string) => void;
    requestImageUpload: (textureKey: string) => void;
    previewAudio: (audioKey: string) => void;
    onSectionChanged: (section: EditorSectionId, targetScene?: StudioSceneTarget) => void;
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

    constructor(
        private readonly navRail: HTMLElement,
        private readonly centerPane: HTMLElement,
        private readonly cb: EditorWorkbenchCallbacks
    ) {}

    public getActiveSection(): EditorSectionId {
        return this.state.section;
    }

    public setSection(section: EditorSectionId, jumpScene = true): void {
        this.state.section = section;
        this.render(false);
        if (jumpScene) {
            const meta = STUDIO_NAV_SECTIONS.find((s) => s.id === section);
            const scene =
                section === 'orders'
                    ? this.state.orderTab === 'monsters'
                        ? 'BattleScene'
                        : 'OrderBoardScene'
                    : meta?.defaultScene;
            this.cb.onSectionChanged(section, scene);
        } else {
            this.cb.onSectionChanged(section, undefined);
        }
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
                    label: 'Identitas & Teks',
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
                        return {
                            ...root,
                            meta: updated.meta ?? root.meta,
                            ui: { ...prevUi, ...nextUi }
                        };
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
                    label: 'Aset & Audio',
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

    /**
     * Updates live WYSIWYG previews and canvas thumbnails without destroying active input focus.
     */
    public refreshLivePreviewsOnly(): void {
        const cfg = this.cb.getNormalized();
        if (this.livePreviewHost) {
            if (this.state.section === 'cards') {
                if (this.state.heroSelected) {
                    this.populateSpriteStage(this.livePreviewHost, cfg.hero.spriteKey, '1:1 Sprite Hero');
                } else {
                    const card = cfg.cards[this.clampIdx(this.state.cardIndex, cfg.cards.length)];
                    if (card) this.populateWysiwygCard(this.livePreviewHost, card, cfg);
                }
            } else if (this.state.section === 'orders') {
                if (this.state.orderTab === 'monsters') {
                    const enemy = cfg.enemies[this.clampIdx(this.state.enemyIndex, cfg.enemies.length)];
                    if (enemy) this.populateSpriteStage(this.livePreviewHost, enemy.spriteKey, '1:1 Sprite Monster');
                } else {
                    const task = cfg.tasks[this.clampIdx(this.state.taskIndex, cfg.tasks.length)];
                    if (task) this.populateSpriteStage(this.livePreviewHost, task.menuIconKey, '1:1 Ikon Menu');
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
            if (key) {
                this.cb.drawTexture(cv, key);
            }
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
            const btn = el(
                'button',
                `nav-item${this.state.section === item.id ? ' active' : ''}`
            );
            btn.type = 'button';
            btn.dataset.nav = item.id;
            btn.append(makeLucideIcon(item.icon, 15), el('span', undefined, item.label));
            btn.addEventListener('click', () => this.setSection(item.id, true));
            this.navRail.appendChild(btn);
        }
    }

    private appendSectionHeader(kicker: string, title: string, hintText: string): void {
        const row = el('div', 'wb-header-row');
        const left = el('div');
        left.append(el('div', 'wb-kicker', kicker), el('h1', 'wb-title', title));
        row.append(left, el('span', 'wb-hint-pill', hintText));
        this.centerPane.appendChild(row);
    }

    // --- 1. IDENTITAS & TEKS ---

    private renderIdentitySection(cfg: GameConfig): void {
        this.appendSectionHeader(
            'Identitas & Teks Layar',
            'Brand, Fitur Visual & Copywriting',
            'Preview otomatis berpindah ke layar terkait'
        );

        const subBar = el('div', 'sub-switch-bar');
        const tabBrand = el('button', `sub-switch-btn${this.state.identityTab === 'brand' ? ' active' : ''}`, 'Brand & Fitur Layar');
        tabBrand.type = 'button';
        tabBrand.addEventListener('click', () => {
            this.state.identityTab = 'brand';
            this.render(false);
        });
        const tabCopy = el('button', `sub-switch-btn${this.state.identityTab === 'copy' ? ' active' : ''}`, 'Semua Teks UI');
        tabCopy.type = 'button';
        tabCopy.addEventListener('click', () => {
            this.state.identityTab = 'copy';
            this.render(false);
        });
        subBar.append(tabBrand, tabCopy);
        this.centerPane.appendChild(subBar);

        if (this.state.identityTab === 'brand') {
            const brandGroup = this.createGroup('Identitas Game & Kafe');
            const grid = el('div', 'form-grid');
            grid.append(
                this.textField('Nama Brand / Kafe', cfg.meta.brandName, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'meta').brandName = val;
                    })
                ),
                this.textField('Tag Atas (Badge)', cfg.meta.brandTag, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'meta').brandTag = val;
                    })
                ),
                this.textField('Judul Utama Game', cfg.meta.gameTitle, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'meta').gameTitle = val;
                    })
                ),
                this.textField('Subjudul', cfg.meta.subtitle, (val) =>
                    this.cb.commitMutation((d) => {
                        this.ensureObj(d, 'meta').subtitle = val;
                    })
                )
            );
            brandGroup.appendChild(grid);

            const layoutGroup = this.createGroup('Tampil / Sembunyikan Komponen Layar');
            layoutGroup.append(
                this.toggleField('Tampilkan Lingkaran Portal (Layar Awal)', cfg.ui.layout.title.showPortalRing, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'title').showPortalRing = val;
                    })
                ),
                this.toggleField('Tampilkan Panduan 3 Langkah', cfg.ui.layout.title.showMicroGuide, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'title').showMicroGuide = val;
                    })
                ),
                this.toggleField('Aktifkan Papan Pesanan (Order Board)', cfg.ui.layout.orderBoard.enableOrderBoard, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'orderBoard').enableOrderBoard = val;
                    })
                ),
                this.toggleField('Tampilkan Bintang Kesulitan & Preview Monster', cfg.ui.layout.orderBoard.showEnemyPreview, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        const ob = this.ensureObj(lay, 'orderBoard');
                        ob.showEnemyPreview = val;
                        ob.showDifficultyStars = val;
                    })
                ),
                this.toggleField('Tampilkan Strip Petunjuk Battle', cfg.ui.layout.battle.showHelperStrip, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').showHelperStrip = val;
                    })
                )
            );

            const scaleGrid = el('div', 'form-grid');
            scaleGrid.append(
                this.numberField('Skala Karakter Hero', cfg.ui.layout.battle.heroScale, 0.5, 2, 0.1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').heroScale = Number(val.toFixed(2));
                    })
                ),
                this.numberField('Skala Monster', cfg.ui.layout.battle.enemyScale, 0.5, 2, 0.1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').enemyScale = Number(val.toFixed(2));
                    })
                ),
                this.numberField('Kolom Kartu di Tangan (1-3)', cfg.ui.layout.battle.handColumns, 1, 3, 1, (val) =>
                    this.cb.commitMutation((d) => {
                        const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                        this.ensureObj(lay, 'battle').handColumns = Math.max(1, Math.min(3, Math.round(val)));
                    })
                )
            );
            layoutGroup.appendChild(scaleGrid);
            this.centerPane.append(brandGroup, layoutGroup);
            return;
        }

        // Copywriting tab
        const c = cfg.ui.copy;
        const groups: Array<{ title: string; fields: Array<{ key: keyof typeof c; label: string }> }> = [
            {
                title: 'Layar Awal (Portal)',
                fields: [
                    { key: 'tagline', label: 'Tagline Utama' },
                    { key: 'startButton', label: 'Teks Tombol Mulai' }
                ]
            },
            {
                title: 'Papan Pesanan (Order Board)',
                fields: [
                    { key: 'taskBoardTitle', label: 'Judul Papan' },
                    { key: 'taskBoardHint', label: 'Keterangan Atas' },
                    { key: 'taskCtaPlay', label: 'Tombol Main' },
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
                    { key: 'helperDefault', label: 'Pesan Petunjuk Default' },
                    { key: 'helperNoEnergy', label: 'Pesan Energi Habis' }
                ]
            },
            {
                title: 'Layar Struk / Hasil',
                fields: [
                    { key: 'victoryTitle', label: 'Judul Menang' },
                    { key: 'defeatTitle', label: 'Judul Kalah' },
                    { key: 'receiptHeader', label: 'Header Struk' },
                    { key: 'receiptFooter', label: 'Ucapan Penutup Struk' },
                    { key: 'nextTaskButton', label: 'Tombol Ambil Task Lain' },
                    { key: 'retryButton', label: 'Tombol Coba Lagi' }
                ]
            }
        ];

        for (const grp of groups) {
            const box = this.createGroup(grp.title);
            const grid = el('div', 'form-grid');
            for (const f of grp.fields) {
                const val = c[f.key];
                if (typeof val !== 'string') continue;
                grid.appendChild(
                    this.textField(f.label, val, (next) =>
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
    }

    // --- 2. TEMA & WARNA ---

    private renderThemeSection(cfg: GameConfig): void {
        this.appendSectionHeader(
            'Tema Visual & Tipografi',
            'Palet Warna dengan Contoh Komponen Langsung',
            'Ubah warna langsung dari color picker'
        );

        const split = el('div', 'theme-split');
        const leftCol = el('div', 'subitem-list');

        const p = cfg.theme.palette;
        const swatches: Array<{ key: keyof typeof p; label: string }> = [
            { key: 'primary', label: 'Warna Aksi Utama (Tombol & Judul)' },
            { key: 'primaryDark', label: 'Warna Utama Gelap' },
            { key: 'accent', label: 'Warna Sorotan (Energi & Badge)' },
            { key: 'secondary', label: 'Warna Sekunder (Area Kartu)' },
            { key: 'panelBg', label: 'Latar Kartu, Panel & Struk' },
            { key: 'bgStageTop', label: 'Atmosfer Latar Atas Arena' },
            { key: 'bgStageBottom', label: 'Gradasi Bawah Arena' },
            { key: 'cardAttack', label: 'Strip Kartu Serang' },
            { key: 'cardDefend', label: 'Strip Kartu Bertahan' },
            { key: 'cardUtility', label: 'Strip Kartu Utilitas / Pulih' },
            { key: 'hpBarHero', label: 'Bar HP Hero' },
            { key: 'hpBarEnemy', label: 'Bar HP Monster' }
        ];

        for (const item of swatches) {
            leftCol.appendChild(
                this.colorCardField(item.label, p[item.key], (hex) => {
                    this.cb.commitMutation((d) => {
                        const theme = this.ensureObj(d, 'theme');
                        this.ensureObj(theme, 'palette')[item.key] = hex;
                    });
                })
            );
        }

        const rightCol = el('div', 'wysiwyg-controls-col');
        const swatchWrap = el('div');
        this.liveThemeSwatchHost = swatchWrap;
        this.populateThemeSwatch(swatchWrap, cfg);

        const fontGroup = this.createGroup('Font Utama Game');
        const fontGrid = el('div', 'form-grid');
        fontGrid.append(
            this.textField('Nama Font', cfg.theme.typography.fontFamily, (val) =>
                this.cb.commitMutation((d) => {
                    const theme = this.ensureObj(d, 'theme');
                    this.ensureObj(theme, 'typography').fontFamily = val;
                })
            ),
            this.textField('Path File Font (.ttf/.woff2)', cfg.theme.typography.fontUrl, (val) =>
                this.cb.commitMutation((d) => {
                    const theme = this.ensureObj(d, 'theme');
                    this.ensureObj(theme, 'typography').fontUrl = val;
                })
            )
        );
        fontGroup.appendChild(fontGrid);

        rightCol.append(swatchWrap, fontGroup);
        split.append(leftCol, rightCol);
        this.centerPane.appendChild(split);
    }

    private populateThemeSwatch(container: HTMLElement, cfg: GameConfig): void {
        const p = cfg.theme.palette;
        container.innerHTML = '';
        const box = el('div', 'theme-live-swatch-box');
        box.style.background = `linear-gradient(180deg, ${p.bgStageTop}, ${p.bgStageBottom})`;

        box.appendChild(el('div', 'wb-kicker', 'Contoh Komponen Real-Time'));

        const ticket = el('div', 'swatch-ticket');
        ticket.style.backgroundColor = p.panelBg;
        ticket.style.color = p.textPrimary;

        const top = el('div', 'swatch-ticket-top');
        const pts = el('span', 'swatch-pts-badge', `+${cfg.tasks[0]?.rewardPoints ?? 150} PTS`);
        pts.style.backgroundColor = p.accent;
        pts.style.color = p.ink;
        top.append(el('span', undefined, cfg.tasks[0]?.menuName ?? 'Iced Americano'), pts);

        const hpTrack = el('div', 'swatch-hp-track');
        const hpFill = el('div', 'swatch-hp-fill');
        hpFill.style.backgroundColor = p.hpBarHero;
        hpTrack.appendChild(hpFill);
        ticket.append(top, hpTrack);

        const btn = el('div', 'swatch-cta-preview', cfg.ui.copy.startButton || 'MULAI SHIFT');
        btn.style.backgroundColor = p.primary;
        btn.style.color = p.textLight;

        box.append(ticket, btn);
        container.appendChild(box);
    }

    // --- 3. HERO & KARTU (Visual Deck Strip + WYSIWYG Preview) ---

    private renderCardsSection(cfg: GameConfig): void {
        this.appendSectionHeader(
            'Workbench Hero & Skill',
            'Susunan Deck & Efek Kartu',
            'Klik kartu atau hero untuk edit visual langsung'
        );

        this.state.cardIndex = this.clampIdx(this.state.cardIndex, cfg.cards.length);

        const strip = el('div', 'visual-strip-block');
        strip.appendChild(
            el('div', 'strip-section-label', `Hero & Deck Aktif (${cfg.cards.length} Kartu Visual)`)
        );

        const grid = el('div', 'visual-card-grid');

        // Hero Tile
        const heroTile = el(
            'button',
            `visual-tile${this.state.heroSelected ? ' active' : ''}`
        );
        heroTile.type = 'button';
        const heroTop = el('div', 'visual-tile-top');
        const heroStripe = el('span', 'tile-stripe');
        heroStripe.style.backgroundColor = cfg.theme.palette.primary;
        const heroBadge = el('span', 'tile-cost-badge');
        heroBadge.appendChild(makeLucideIcon(UserRound, 12));
        heroTop.append(heroStripe, heroBadge);

        const heroWrap = el('div', 'tile-canvas-wrap');
        heroWrap.appendChild(this.makeTextureCanvas(cfg.hero.spriteKey, 46));
        heroTile.append(
            heroTop,
            heroWrap,
            el('div', 'tile-name', cfg.hero.name),
            el('div', 'tile-meta', `HP ${cfg.hero.maxHp} • Hero`)
        );
        heroTile.addEventListener('click', () => {
            this.state.heroSelected = true;
            this.render(false);
        });
        grid.appendChild(heroTile);

        // Card Tiles
        cfg.cards.forEach((card, idx) => {
            const tile = el(
                'button',
                `visual-tile${!this.state.heroSelected && this.state.cardIndex === idx ? ' active' : ''}`
            );
            tile.type = 'button';
            const cardColor = this.getCardColor(cfg, card);

            const top = el('div', 'visual-tile-top');
            const stripe = el('span', 'tile-stripe');
            stripe.style.backgroundColor = cardColor;
            const costBadge = el('span', 'tile-cost-badge', String(card.cost));
            top.append(stripe, costBadge);

            const iconWrap = el('div', 'tile-canvas-wrap');
            iconWrap.appendChild(this.makeTextureCanvas(card.iconKey, 44));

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

        // Add Card Tile
        const addTile = el('button', 'visual-add-tile');
        addTile.type = 'button';
        addTile.append(makeLucideIcon(Plus, 20), el('span', undefined, 'Tambah Kartu'));
        addTile.addEventListener('click', () => this.addNewCard());
        grid.appendChild(addTile);

        strip.appendChild(grid);
        this.centerPane.appendChild(strip);

        // Detail Split: WYSIWYG Preview Left + Controls Right
        const split = el('div', 'wysiwyg-split');
        const previewCol = el('div', 'wysiwyg-preview-col');
        const previewSlot = el('div');
        this.livePreviewHost = previewSlot;

        const controlsCol = el('div', 'wysiwyg-controls-col');

        if (this.state.heroSelected) {
            this.populateSpriteStage(previewSlot, cfg.hero.spriteKey, '1:1 Sprite Hero');
            const uploadBtn = el('button', 'icon-action-btn');
            uploadBtn.type = 'button';
            uploadBtn.append(makeLucideIcon(Upload, 14), el('span', undefined, 'Ganti Gambar Hero'));
            uploadBtn.addEventListener('click', () => this.cb.requestImageUpload(cfg.hero.spriteKey));
            previewCol.append(previewSlot, uploadBtn);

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
        head.append(
            el('span', 'wysiwyg-card-title', card.name),
            el('span', 'wysiwyg-card-cost', String(card.cost))
        );

        const mid = el('div', 'wysiwyg-card-mid');
        const iconBox = el('div', 'wysiwyg-icon-box');
        iconBox.style.backgroundColor = cfg.theme.palette.secondary;
        iconBox.appendChild(this.makeTextureCanvas(card.iconKey, 36));
        const statPill = el('div', 'wysiwyg-stat-pill', card.shortLabel || '-');
        statPill.style.backgroundColor = color;
        mid.append(iconBox, statPill);

        const desc = el('p', 'wysiwyg-card-desc', card.description || '-');
        box.append(stripe, head, mid, desc);
        container.appendChild(box);
    }

    private populateSpriteStage(container: HTMLElement, textureKey: string, label: string): void {
        container.innerHTML = '';
        container.appendChild(el('div', 'wysiwyg-col-label', label));
        const stage = el('div', 'wysiwyg-sprite-stage');
        stage.appendChild(this.makeTextureCanvas(textureKey, 132));
        container.append(stage, el('div', 'wysiwyg-sprite-caption', textureKey));
    }

    private buildHeroControls(col: HTMLElement, cfg: GameConfig): void {
        const root = this.cb.getEditableRoot();
        const imgs = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const heroUrl = typeof imgs[cfg.hero.spriteKey] === 'string' ? (imgs[cfg.hero.spriteKey] as string) : '';

        const grp = this.createGroup('Profil & Nyawa Hero');
        const grid = el('div', 'form-grid');
        grid.append(
            this.textField('Nama Karakter', cfg.hero.name, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').name = val;
                })
            ),
            this.textField('Peran / Jabatan', cfg.hero.role, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').role = val;
                })
            ),
            this.numberField('Nyawa Maksimal (HP)', cfg.hero.maxHp, 1, 999, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').maxHp = Math.max(1, Math.round(val));
                })
            ),
            this.textField('Nama Senjata', cfg.hero.weaponName, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'hero').weaponName = val;
                })
            ),
            this.textField('Path File PNG Hero', heroUrl, (val) =>
                this.cb.commitMutation((d) => {
                    const assets = this.ensureObj(d, 'assets');
                    this.ensureObj(assets, 'images')[cfg.hero.spriteKey] = val;
                }), true
            )
        );
        grp.appendChild(grid);

        const deckGrp = this.createGroup('Susunan Kartu Awal (Starting Deck)');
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
            this.selectField(
                'Tambahkan Kartu ke Deck',
                pickedId,
                cfg.cards.map((c) => ({ value: c.id, label: `${c.name} (${c.shortLabel})` })),
                (val) => {
                    pickedId = val;
                }
            )
        );
        const addBtn = el('button', 'icon-action-btn add');
        addBtn.type = 'button';
        addBtn.append(makeLucideIcon(Plus, 14), el('span', undefined, 'Masukkan ke Deck'));
        addBtn.addEventListener('click', () => {
            if (!pickedId) return;
            this.cb.commitMutation((d) => {
                const hObj = this.ensureObj(d, 'hero');
                const deck = Array.isArray(hObj.startingDeck) ? [...hObj.startingDeck] : [];
                deck.push(pickedId);
                hObj.startingDeck = deck;
            });
            this.render();
        });
        addRow.appendChild(addBtn);
        deckGrp.append(chipWrap, addRow);

        col.append(grp, deckGrp);
    }

    private buildCardControls(col: HTMLElement, cfg: GameConfig, idx: number, card: CardDef): void {
        const root = this.cb.getEditableRoot();
        const imgs = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const iconUrl = typeof imgs[card.iconKey] === 'string' ? (imgs[card.iconKey] as string) : '';

        const delBtn =
            cfg.cards.length > 1
                ? this.makeDangerButton('Hapus Kartu', () => {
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

        const grp = this.createGroup('Data Kartu & Biaya', delBtn);
        const grid = el('div', 'form-grid');
        grid.append(
            this.textField('Nama Kartu / Skill', card.name, (val) =>
                this.mutateCard(idx, (c) => {
                    c.name = val;
                })
            ),
            this.selectField(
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
            this.numberField('Biaya Energi', card.cost, 0, 10, 1, (val) =>
                this.mutateCard(idx, (c) => {
                    c.cost = Math.max(0, Math.round(val));
                })
            ),
            this.textField('Label Stat (di Kartu)', card.shortLabel, (val) =>
                this.mutateCard(idx, (c) => {
                    c.shortLabel = val;
                })
            ),
            this.textField(
                'Deskripsi Singkat (Maks 2 Baris di HP)',
                card.description,
                (val) =>
                    this.mutateCard(idx, (c) => {
                        c.description = val;
                    }),
                true
            ),
            this.textField(
                'Path File Ikon Kartu',
                iconUrl,
                (val) =>
                    this.cb.commitMutation((d) => {
                        const assets = this.ensureObj(d, 'assets');
                        this.ensureObj(assets, 'images')[card.iconKey] = val;
                    }),
                true
            )
        );
        grp.appendChild(grid);

        const effGrp = this.createGroup('Efek Kartu Saat Dimainkan');
        const list = el('div', 'subitem-list');
        card.effects.forEach((eff, eIdx) => {
            const row = el('div', 'subitem-row two-col');
            row.append(
                this.selectField(
                    'Jenis Efek',
                    eff.type,
                    [
                        { value: 'DAMAGE', label: 'Serang Monster (Damage)' },
                        { value: 'BLOCK', label: 'Tambah Perisai (Block)' },
                        { value: 'HEAL', label: 'Pulihkan Nyawa (Heal)' },
                        { value: 'BUFF_NEXT_ATTACK_MULTIPLIER', label: 'Lipat Gandakan Serangan Berikutnya' },
                        { value: 'DRAW', label: 'Ambil Kartu Tambahan (Draw)' }
                    ],
                    (val) =>
                        this.mutateCard(idx, (c) => {
                            c.effects[eIdx].type = val as CardEffectType;
                        })
                ),
                this.numberField('Nilai Kekuatan', eff.value, 0, 99, 1, (val) =>
                    this.mutateCard(idx, (c) => {
                        c.effects[eIdx].value = Math.max(0, Math.round(val));
                    })
                )
            );
            const rm = this.makeDangerButton('Hapus', () => {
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

        const addEff = el('button', 'icon-action-btn add');
        addEff.type = 'button';
        addEff.append(makeLucideIcon(Plus, 14), el('span', undefined, 'Tambah Efek Skill'));
        addEff.addEventListener('click', () => {
            this.mutateCard(idx, (c) => {
                c.effects.push({ type: 'DAMAGE', value: 4 });
            });
            this.render();
        });
        effGrp.append(list, addEff);

        col.append(grp, effGrp);
    }

    // --- 4. MENU & MONSTER ---

    private renderOrdersMonstersSection(cfg: GameConfig): void {
        this.appendSectionHeader(
            'Papan Pesanan & Katalog Lawan',
            'Menu Level & Monster Dimensi',
            'Pilih tab Monster atau Level di bawah'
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
            this.cb.onSectionChanged('orders', 'BattleScene');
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
            const tile = el(
                'button',
                `visual-tile${this.state.enemyIndex === i ? ' active' : ''}`
            );
            tile.type = 'button';
            const top = el('div', 'visual-tile-top');
            const stripe = el('span', 'tile-stripe');
            stripe.style.backgroundColor = cfg.theme.palette.hpBarEnemy;
            const hpBadge = el('span', 'tile-cost-badge', String(enemy.maxHp));
            top.append(stripe, hpBadge);

            const wrap = el('div', 'tile-canvas-wrap');
            wrap.appendChild(this.makeTextureCanvas(enemy.spriteKey, 48));
            tile.append(
                top,
                wrap,
                el('div', 'tile-name', enemy.name),
                el('div', 'tile-meta', `HP ${enemy.maxHp} • ${enemy.intentLoop.length} Aksi`)
            );
            tile.addEventListener('click', () => {
                this.state.enemyIndex = i;
                this.render(false);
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
        this.populateSpriteStage(previewSlot, enemy.spriteKey, '1:1 Sprite Monster');

        const uploadBtn = el('button', 'icon-action-btn');
        uploadBtn.type = 'button';
        uploadBtn.append(makeLucideIcon(Upload, 14), el('span', undefined, 'Ganti Gambar Monster'));
        uploadBtn.addEventListener('click', () => this.cb.requestImageUpload(enemy.spriteKey));
        previewCol.append(previewSlot, uploadBtn);

        const controlsCol = el('div', 'wysiwyg-controls-col');
        const root = this.cb.getEditableRoot();
        const imgs = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const spriteUrl = typeof imgs[enemy.spriteKey] === 'string' ? (imgs[enemy.spriteKey] as string) : '';

        const delBtn =
            cfg.enemies.length > 1
                ? this.makeDangerButton('Hapus Monster', () => {
                      this.cb.commitMutation((d) => {
                          const list = this.ensureArray(d, 'enemies') as EnemyDef[];
                          list.splice(idx, 1);
                      });
                      this.state.enemyIndex = Math.max(0, idx - 1);
                      this.render(false);
                  })
                : undefined;

        const infoGrp = this.createGroup(`Data Monster: ${enemy.name}`, delBtn);
        const gridForm = el('div', 'form-grid');
        gridForm.append(
            this.textField('Nama Monster', enemy.name, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.name = val;
                })
            ),
            this.textField('Julukan / Subjudul', enemy.title, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.title = val;
                })
            ),
            this.numberField('Nyawa Maksimal (HP)', enemy.maxHp, 1, 999, 1, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.maxHp = Math.max(1, Math.round(val));
                })
            ),
            this.textField('Bahan Drop Saat Kalah', enemy.dropItemName, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.dropItemName = val;
                })
            ),
            this.selectField(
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
            this.textField('Sprite Key', enemy.spriteKey, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.spriteKey = val;
                })
            ),
            this.textField(
                'Path File PNG Monster',
                spriteUrl,
                (val) =>
                    this.cb.commitMutation((d) => {
                        const assets = this.ensureObj(d, 'assets');
                        this.ensureObj(assets, 'images')[enemy.spriteKey] = val;
                    }),
                true
            )
        );
        infoGrp.appendChild(gridForm);

        const intentGrp = this.createGroup('Daftar Aksi / Skill Monster');
        const list = el('div', 'subitem-list');
        enemy.intentLoop.forEach((intent, iIdx) => {
            const row = el('div', 'subitem-row');
            row.append(
                this.selectField(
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
                this.numberField('Nilai DMG/BLK', intent.value, 0, 99, 1, (val) =>
                    this.mutateEnemy(idx, (e) => {
                        e.intentLoop[iIdx].value = Math.max(0, Math.round(val));
                    })
                ),
                this.textField('Nama Jurus', intent.label, (val) =>
                    this.mutateEnemy(idx, (e) => {
                        e.intentLoop[iIdx].label = val;
                    })
                )
            );
            const rm = this.makeDangerButton('Hapus', () => {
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

        const addIntent = el('button', 'icon-action-btn add');
        addIntent.type = 'button';
        addIntent.append(makeLucideIcon(Plus, 14), el('span', undefined, 'Tambah Aksi Monster'));
        addIntent.addEventListener('click', () => {
            this.mutateEnemy(idx, (e) => {
                e.intentLoop.push({
                    type: 'ATTACK',
                    value: 6,
                    iconKey: cfg.ui.icons.intentAttack,
                    label: 'Serangan Baru'
                });
            });
            this.render();
        });
        intentGrp.append(list, addIntent);

        controlsCol.append(infoGrp, intentGrp);
        split.append(previewCol, controlsCol);
        this.centerPane.appendChild(split);
    }

    private renderOrdersTab(cfg: GameConfig): void {
        this.state.taskIndex = this.clampIdx(this.state.taskIndex, cfg.tasks.length);

        const strip = el('div', 'visual-strip-block');
        const grid = el('div', 'visual-card-grid');

        cfg.tasks.forEach((task, i) => {
            const tile = el(
                'button',
                `visual-tile${this.state.taskIndex === i ? ' active' : ''}`
            );
            tile.type = 'button';
            const top = el('div', 'visual-tile-top');
            const stripe = el('span', 'tile-stripe');
            stripe.style.backgroundColor = cfg.theme.palette.accent;
            const lvBadge = el('span', 'tile-cost-badge', `#${task.levelNumber}`);
            top.append(stripe, lvBadge);

            const wrap = el('div', 'tile-canvas-wrap');
            wrap.appendChild(this.makeTextureCanvas(task.menuIconKey, 46));
            tile.append(
                top,
                wrap,
                el('div', 'tile-name', task.menuName),
                el('div', 'tile-meta', `${task.rewardPoints} PTS • ${task.waves.length} Wave`)
            );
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
        this.populateSpriteStage(previewSlot, task.menuIconKey, '1:1 Ikon Menu');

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
                ? this.makeDangerButton('Hapus Level', () => {
                      this.cb.commitMutation((d) => {
                          const list = this.ensureArray(d, 'tasks') as TaskDef[];
                          list.splice(idx, 1);
                      });
                      this.state.taskIndex = Math.max(0, idx - 1);
                      this.render(false);
                  })
                : undefined;

        const infoGrp = this.createGroup(`Detail Level #${task.levelNumber}: ${task.menuName}`, delBtn);
        const gridForm = el('div', 'form-grid');
        gridForm.append(
            this.textField('Nama Menu / Produk', task.menuName, (val) =>
                this.mutateTask(idx, (t) => {
                    t.menuName = val;
                })
            ),
            this.numberField('Nomor Level', task.levelNumber, 1, 99, 1, (val) =>
                this.mutateTask(idx, (t) => {
                    t.levelNumber = Math.max(1, Math.round(val));
                })
            ),
            this.numberField('Bintang Kesulitan (1-3)', task.difficulty, 1, 3, 1, (val) =>
                this.mutateTask(idx, (t) => {
                    t.difficulty = Math.max(1, Math.min(3, Math.round(val)));
                })
            ),
            this.numberField('Poin Hadiah (PTS)', task.rewardPoints, 0, 9999, 10, (val) =>
                this.mutateTask(idx, (t) => {
                    t.rewardPoints = Math.max(0, Math.round(val));
                })
            ),
            this.selectField(
                'Aturan Terbuka',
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
            this.textField(
                'Teks Cerita di Tiket Order',
                task.flavorText,
                (val) =>
                    this.mutateTask(idx, (t) => {
                        t.flavorText = val;
                    }),
                true
            ),
            this.textField(
                'Catatan Struk Kemenangan',
                task.receiptNote,
                (val) =>
                    this.mutateTask(idx, (t) => {
                        t.receiptNote = val;
                    }),
                true
            ),
            this.textField(
                'Path File Ikon Menu',
                menuUrl,
                (val) =>
                    this.cb.commitMutation((d) => {
                        const assets = this.ensureObj(d, 'assets');
                        this.ensureObj(assets, 'images')[task.menuIconKey] = val;
                    }),
                true
            )
        );
        infoGrp.appendChild(gridForm);

        const waveGrp = this.createGroup('Gelombang Monster (Waves)');
        const wList = el('div', 'subitem-list');
        task.waves.forEach((wave, wIdx) => {
            const row = el('div', 'subitem-row');
            row.append(
                this.selectField(
                    `Wave ${wIdx + 1}: Lawan`,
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
                this.numberField('Pengali HP', wave.hpMultiplier, 0.2, 5, 0.1, (val) =>
                    this.mutateTask(idx, (t) => {
                        const waves = t.waves && t.waves.length > 0 ? [...t.waves] : [wave];
                        waves[wIdx] = { ...waves[wIdx], hpMultiplier: Math.max(0.1, Number(val.toFixed(2))) };
                        t.waves = waves;
                    })
                ),
                this.numberField('Bonus DMG Musuh', wave.damageBonus, -10, 50, 1, (val) =>
                    this.mutateTask(idx, (t) => {
                        const waves = t.waves && t.waves.length > 0 ? [...t.waves] : [wave];
                        waves[wIdx] = { ...waves[wIdx], damageBonus: Math.round(val) };
                        t.waves = waves;
                    })
                )
            );
            const rm = this.makeDangerButton('Hapus', () => {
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

        const addWave = el('button', 'icon-action-btn add');
        addWave.type = 'button';
        addWave.append(makeLucideIcon(Plus, 14), el('span', undefined, 'Tambah Wave Lanjutan'));
        addWave.addEventListener('click', () => {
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
        });
        waveGrp.append(wList, addWave);

        controlsCol.append(infoGrp, waveGrp);
        split.append(previewCol, controlsCol);
        this.centerPane.appendChild(split);
    }

    // --- 5. ASET & AUDIO (Visual Gallery Grid, No Path Clutter) ---

    private renderAssetsSection(cfg: GameConfig): void {
        this.appendSectionHeader(
            'Galeri Aset & Audio',
            'Kelola Sprite, Latar & Suara Secara Visual',
            'Ganti gambar 1 klik tanpa edit path manual'
        );

        const galleryGrp = this.createGroup('Galeri Aset Gambar Aktif');
        const galleryGrid = el('div', 'asset-gallery-grid');

        const root = this.cb.getEditableRoot();
        const imgs = isObj(root.assets) && isObj(root.assets.images) ? (root.assets.images as Record<string, string>) : cfg.assets.images;

        for (const [key] of Object.entries(imgs)) {
            const card = el('div', 'asset-card');
            const thumb = el('div', 'asset-card-thumb');
            thumb.appendChild(this.makeTextureCanvas(key, 84));

            const uploadBtn = el('button', 'icon-action-btn');
            uploadBtn.type = 'button';
            uploadBtn.style.width = '100%';
            uploadBtn.style.justifyContent = 'center';
            uploadBtn.append(makeLucideIcon(Upload, 13), el('span', undefined, 'Ganti Gambar'));
            uploadBtn.addEventListener('click', () => this.cb.requestImageUpload(key));

            card.append(thumb, el('div', 'asset-card-key', key), uploadBtn);
            galleryGrid.appendChild(card);
        }
        galleryGrp.appendChild(galleryGrid);

        // Audio Settings & Preview Cards
        const audioGrp = this.createGroup('Pengaturan & Pratinjau Audio');
        const setGrid = el('div', 'form-grid');
        setGrid.append(
            this.toggleField('Suara Aktif Default', cfg.audioSettings.enabledByDefault, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'audioSettings').enabledByDefault = val;
                })
            ),
            this.toggleField('Musik Latar (BGM) Aktif', cfg.audioSettings.bgmEnabled, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'audioSettings').bgmEnabled = val;
                })
            ),
            this.numberField('Volume BGM (0 - 1)', cfg.audioSettings.bgmVolume, 0, 1, 0.05, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'audioSettings').bgmVolume = Math.max(0, Math.min(1, Number(val.toFixed(2))));
                })
            ),
            this.numberField('Volume SFX (0 - 1)', cfg.audioSettings.sfxVolume, 0, 1, 0.05, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'audioSettings').sfxVolume = Math.max(0, Math.min(1, Number(val.toFixed(2))));
                })
            ),
            this.selectField(
                'Nada Synth Fallback',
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
            left.append(makeLucideIcon(Volume2, 14), el('span', 'asset-card-key', aKey));

            const playBtn = el('button', 'demo-btn primary-btn');
            playBtn.type = 'button';
            playBtn.append(makeLucideIcon(Play, 12), el('span', undefined, 'Putar'));
            playBtn.addEventListener('click', () => this.cb.previewAudio(aKey));

            top.append(left, playBtn);
            item.append(top, el('div', 'field-hint', aUrl));
            audioCards.appendChild(item);
        }
        audioGrp.appendChild(audioCards);

        this.centerPane.append(galleryGrp, audioGrp);
    }

    // --- 6. ATURAN & STRUK ---

    private renderRulesSection(cfg: GameConfig): void {
        this.appendSectionHeader(
            'Aturan Main & Predikat Struk',
            'Balance Pertarungan, Skor & Rank Akhir',
            'Preview Struk otomatis menyesuaikan hasil edit'
        );

        const ranksGrp = this.createGroup('Predikat Kemenangan (Berdasarkan Total Turn)');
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

            const turnStepper = this.numberField('Maks Turn', rank.maxTurns, 1, 999, 1, (val) =>
                this.cb.commitMutation((d) => {
                    const arr = this.ensureArray(d, 'receiptRanks') as Array<Record<string, unknown>>;
                    arr[rIdx].maxTurns = Math.max(1, Math.round(val));
                })
            );

            const rm = this.makeDangerButton('Hapus', () => {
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
            this.textField('Judul Rank Kalah', cfg.defeatRank.title, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'defeatRank').title = val;
                })
            ),
            this.textField('Pesan Penyemangat', cfg.defeatRank.comment, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'defeatRank').comment = val;
                })
            )
        );
        defCard.appendChild(defGrid);
        ranksGrp.append(rList, defCard);

        const rulesGrp = this.createGroup('Aturan Giliran, Skor & Efek Pukulan (Juice)');
        const rGrid = el('div', 'form-grid');
        rGrid.append(
            this.numberField('Energi per Giliran', cfg.rules.maxEnergyPerTurn, 1, 10, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'rules').maxEnergyPerTurn = Math.max(1, Math.round(val));
                })
            ),
            this.numberField('Jumlah Kartu Diambil', cfg.rules.handSize, 1, 6, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'rules').handSize = Math.max(1, Math.round(val));
                })
            ),
            this.numberField('Maksimal Kartu di Tangan', cfg.rules.maxHandSize, 1, 6, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'rules').maxHandSize = Math.max(1, Math.round(val));
                })
            ),
            this.numberField('Bonus Skor per Sisa HP', cfg.rules.scoring.hpBonusPerPoint, 0, 100, 1, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(this.ensureObj(d, 'rules'), 'scoring').hpBonusPerPoint = Math.round(val);
                })
            ),
            this.numberField('Penalti Skor per Turn', cfg.rules.scoring.turnPenaltyPerTurn, 0, 100, 5, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(this.ensureObj(d, 'rules'), 'scoring').turnPenaltyPerTurn = Math.round(val);
                })
            ),
            this.numberField('Jeda Hit-Stop (ms)', cfg.rules.juice.hitStopMs, 0, 300, 10, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(this.ensureObj(d, 'rules'), 'juice').hitStopMs = Math.max(0, Math.round(val));
                })
            )
        );
        rulesGrp.appendChild(rGrid);
        rulesGrp.append(
            this.toggleField('Reset Shield Pemain Tiap Giliran', cfg.rules.resetBlockEachTurn, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'rules').resetBlockEachTurn = val;
                })
            ),
            this.toggleField('Buang Sisa Kartu Saat End Turn', cfg.rules.discardRemainingHandOnEndTurn, (val) =>
                this.cb.commitMutation((d) => {
                    this.ensureObj(d, 'rules').discardRemainingHandOnEndTurn = val;
                })
            )
        );

        this.centerPane.append(ranksGrp, rulesGrp);
    }

    // --- ADD & MUTATE HELPERS ---

    private addNewMonster(): void {
        const cfg = this.cb.getNormalized();
        const n = cfg.enemies.length + 1;
        const id = slugifyId('enemy', `monster_${n}`);
        this.cb.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'enemies') as EnemyDef[];
            list.push({
                id,
                name: `Monster Baru ${n}`,
                title: 'Pendatang Dimensi',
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

    private makeTextureCanvas(key: string, pxSize: number): HTMLCanvasElement {
        const cv = document.createElement('canvas');
        cv.width = pxSize;
        cv.height = pxSize;
        cv.style.width = `${pxSize}px`;
        cv.style.height = `${pxSize}px`;
        cv.className = 'pixel-preview-canvas';
        cv.dataset.texKey = key;
        return cv;
    }

    private ensureObj(parent: Record<string, unknown>, key: string): Record<string, unknown> {
        if (!isObj(parent[key])) parent[key] = {};
        return parent[key] as Record<string, unknown>;
    }

    private ensureArray(parent: Record<string, unknown>, key: string): unknown[] {
        if (!Array.isArray(parent[key])) parent[key] = [];
        return parent[key] as unknown[];
    }

    private createGroup(title: string, actionBtn?: HTMLButtonElement): HTMLElement {
        const box = el('div', 'controls-group');
        const head = el('div', 'controls-group-head');
        head.appendChild(el('h3', 'controls-group-title', title));
        if (actionBtn) head.appendChild(actionBtn);
        box.appendChild(head);
        return box;
    }

    private makeDangerButton(label: string, onClick: () => void): HTMLButtonElement {
        const btn = el('button', 'icon-action-btn danger');
        btn.type = 'button';
        btn.append(makeLucideIcon(Trash2, 13), el('span', undefined, label));
        btn.addEventListener('click', onClick);
        return btn;
    }

    private textField(
        label: string,
        value: string,
        onInput: (val: string) => void,
        fullSpan = false
    ): HTMLElement {
        const row = el('div', `field-row${fullSpan ? ' full-span' : ''}`);
        row.appendChild(el('label', 'field-label', label));
        const input = el('input', 'field-input');
        input.type = 'text';
        input.value = value;
        input.addEventListener('input', () => onInput(input.value));
        row.appendChild(input);
        return row;
    }

    private numberField(
        label: string,
        value: number,
        min: number,
        max: number,
        step: number,
        onInput: (val: number) => void
    ): HTMLElement {
        const row = el('div', 'field-row');
        row.appendChild(el('label', 'field-label', label));
        const wrap = el('div', 'number-stepper');

        const btnMinus = el('button', 'stepper-btn');
        btnMinus.type = 'button';
        btnMinus.setAttribute('aria-label', `Kurangi ${label}`);
        btnMinus.appendChild(makeLucideIcon(Minus, 14));

        const input = el('input', 'field-input');
        input.type = 'number';
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.value = String(value);

        const btnPlus = el('button', 'stepper-btn');
        btnPlus.type = 'button';
        btnPlus.setAttribute('aria-label', `Tambah ${label}`);
        btnPlus.appendChild(makeLucideIcon(Plus, 14));

        const apply = (next: number) => {
            const clamped = Math.max(min, Math.min(max, next));
            input.value = String(clamped);
            onInput(clamped);
        };

        input.addEventListener('input', () => {
            const parsed = Number(input.value);
            if (Number.isFinite(parsed)) onInput(Math.max(min, Math.min(max, parsed)));
        });
        btnMinus.addEventListener('click', () => apply(Number(input.value || value) - step));
        btnPlus.addEventListener('click', () => apply(Number(input.value || value) + step));

        wrap.append(btnMinus, input, btnPlus);
        row.appendChild(wrap);
        return row;
    }

    private selectField(
        label: string,
        value: string,
        options: Array<{ value: string; label: string }>,
        onChange: (val: string) => void
    ): HTMLElement {
        const row = el('div', 'field-row');
        row.appendChild(el('label', 'field-label', label));
        const select = el('select', 'field-select');
        for (const opt of options) {
            const o = el('option', undefined, opt.label);
            o.value = opt.value;
            if (opt.value === value) o.selected = true;
            select.appendChild(o);
        }
        select.addEventListener('change', () => onChange(select.value));
        row.appendChild(select);
        return row;
    }

    private colorCardField(label: string, hexValue: string, onInput: (hex: string) => void): HTMLElement {
        const card = el('div', 'color-item-card');
        const normalized = /^#[0-9a-fA-F]{6}$/.test(hexValue) ? hexValue.toUpperCase() : '#D97736';

        const meta = el('div');
        const hexText = el('div', 'color-item-hex', normalized);
        meta.append(el('div', 'color-item-title', label), hexText);

        const picker = el('input', 'color-input');
        picker.type = 'color';
        picker.value = normalized;
        picker.addEventListener('input', () => {
            const up = picker.value.toUpperCase();
            hexText.textContent = up;
            onInput(up);
        });

        card.append(meta, picker);
        return card;
    }

    private toggleField(label: string, checked: boolean, onChange: (val: boolean) => void): HTMLElement {
        const row = el('label', 'toggle-row');
        row.appendChild(el('span', 'field-label', label));
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = checked;
        input.addEventListener('change', () => onChange(input.checked));
        row.appendChild(input);
        return row;
    }
}
