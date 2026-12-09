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

export type EditorCategoryId =
    | 'monsters'
    | 'heroCards'
    | 'orders'
    | 'brand'
    | 'theme'
    | 'copy'
    | 'assetsAudio';

export interface EditorSelectionState {
    category: EditorCategoryId;
    enemyIndex: number;
    cardIndex: number;
    heroSelected: boolean;
    taskIndex: number;
    assetSubTab: 'images' | 'audio' | 'rules' | 'ranks';
}

export interface PreviewTargetInfo {
    mode: 'texture' | 'palette';
    textureKey?: string;
    label: string;
    allowUpload: boolean;
}

export interface JsonScopeBridge {
    label: string;
    extract: (root: Record<string, unknown>) => unknown;
    merge: (root: Record<string, unknown>, updated: unknown) => Record<string, unknown>;
}

const CATEGORIES: Array<{ id: EditorCategoryId; label: string }> = [
    { id: 'brand', label: 'Brand & Fitur' },
    { id: 'theme', label: 'Tema & Warna' },
    { id: 'copy', label: 'Teks UI' },
    { id: 'heroCards', label: 'Hero & Skill' },
    { id: 'monsters', label: 'Monster' },
    { id: 'orders', label: 'Menu & Level' },
    { id: 'assetsAudio', label: 'Aset, Audio & Rules' }
];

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

export interface EditorMountRefs {
    catTabs: HTMLElement;
    entityBar: HTMLElement;
    entityKicker: HTMLElement;
    entityTitle: HTMLElement;
    btnDelete: HTMLButtonElement;
    formFields: HTMLElement;
}

export class NonItEditorController {
    private state: EditorSelectionState = {
        category: 'monsters',
        enemyIndex: 0,
        cardIndex: 0,
        heroSelected: false,
        taskIndex: 0,
        assetSubTab: 'images'
    };

    constructor(
        private readonly refs: EditorMountRefs,
        private readonly getEditableRoot: () => Record<string, unknown>,
        private readonly getNormalized: () => GameConfig,
        private readonly commitMutation: (mutator: (draft: Record<string, unknown>) => void) => void
    ) {}

    public getPreviewInfo(): PreviewTargetInfo {
        const cfg = this.getNormalized();
        switch (this.state.category) {
            case 'monsters': {
                const enemy = cfg.enemies[this.clampIdx(this.state.enemyIndex, cfg.enemies.length)];
                return {
                    mode: 'texture',
                    textureKey: enemy?.spriteKey,
                    label: enemy?.spriteKey || '-',
                    allowUpload: Boolean(enemy?.spriteKey)
                };
            }
            case 'heroCards': {
                if (this.state.heroSelected) {
                    return {
                        mode: 'texture',
                        textureKey: cfg.hero.spriteKey,
                        label: cfg.hero.spriteKey,
                        allowUpload: true
                    };
                }
                const card = cfg.cards[this.clampIdx(this.state.cardIndex, cfg.cards.length)];
                return {
                    mode: 'texture',
                    textureKey: card?.iconKey,
                    label: card?.iconKey || '-',
                    allowUpload: Boolean(card?.iconKey)
                };
            }
            case 'orders': {
                const task = cfg.tasks[this.clampIdx(this.state.taskIndex, cfg.tasks.length)];
                return {
                    mode: 'texture',
                    textureKey: task?.menuIconKey,
                    label: task?.menuIconKey || '-',
                    allowUpload: Boolean(task?.menuIconKey)
                };
            }
            case 'brand':
                return {
                    mode: 'texture',
                    textureKey: 'brand_logo',
                    label: 'brand_logo',
                    allowUpload: true
                };
            case 'theme':
                return {
                    mode: 'palette',
                    label: cfg.theme.typography.fontFamily,
                    allowUpload: false
                };
            case 'copy':
                return {
                    mode: 'texture',
                    textureKey: 'ui_btn_primary',
                    label: cfg.ui.components.primaryButton.textureKey,
                    allowUpload: false
                };
            case 'assetsAudio':
                return {
                    mode: 'texture',
                    textureKey: 'bg_battle',
                    label: 'bg_battle',
                    allowUpload: true
                };
        }
    }

    public getJsonScope(): JsonScopeBridge {
        const cfg = this.getNormalized();
        switch (this.state.category) {
            case 'monsters': {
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
            case 'heroCards': {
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
                const idx = this.clampIdx(this.state.taskIndex, cfg.tasks.length);
                const task = cfg.tasks[idx];
                return {
                    label: task?.menuName ?? 'Order',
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
            case 'brand':
                return {
                    label: 'Brand & Fitur',
                    extract: (root) => ({
                        meta: root.meta ?? cfg.meta,
                        render: root.render ?? cfg.render,
                        layout: isObj(root.ui) ? root.ui.layout : cfg.ui.layout
                    }),
                    merge: (root, updated) => {
                        if (!isObj(updated)) return root;
                        const ui = isObj(root.ui) ? { ...root.ui } : {};
                        if (updated.layout !== undefined) ui.layout = updated.layout;
                        return {
                            ...root,
                            meta: updated.meta ?? root.meta,
                            render: updated.render ?? root.render,
                            ui
                        };
                    }
                };
            case 'theme':
                return {
                    label: 'Tema & Warna',
                    extract: (root) => root.theme ?? cfg.theme,
                    merge: (root, updated) => ({ ...root, theme: updated })
                };
            case 'copy':
                return {
                    label: 'Teks UI',
                    extract: (root) => (isObj(root.ui) ? root.ui.copy : cfg.ui.copy),
                    merge: (root, updated) => ({
                        ...root,
                        ui: { ...(isObj(root.ui) ? root.ui : {}), copy: updated }
                    })
                };
            case 'assetsAudio':
                return {
                    label: 'Aset, Audio & Rules',
                    extract: (root) => ({
                        assets: root.assets ?? cfg.assets,
                        audioSettings: root.audioSettings ?? cfg.audioSettings,
                        rules: root.rules ?? cfg.rules
                    }),
                    merge: (root, updated) => {
                        if (!isObj(updated)) return root;
                        return {
                            ...root,
                            assets: updated.assets ?? root.assets,
                            audioSettings: updated.audioSettings ?? root.audioSettings,
                            rules: updated.rules ?? root.rules
                        };
                    }
                };
        }
    }

    public updateTitleAndPillsOnly(): void {
        const cfg = this.getNormalized();
        this.renderEntityBar();
        if (this.state.category === 'monsters') {
            const e = cfg.enemies[this.clampIdx(this.state.enemyIndex, cfg.enemies.length)];
            if (e) this.refs.entityTitle.textContent = e.name.toUpperCase();
        } else if (this.state.category === 'heroCards') {
            if (this.state.heroSelected) {
                this.refs.entityTitle.textContent = `HERO: ${cfg.hero.name.toUpperCase()}`;
            } else {
                const c = cfg.cards[this.clampIdx(this.state.cardIndex, cfg.cards.length)];
                if (c) this.refs.entityTitle.textContent = c.name.toUpperCase();
            }
        } else if (this.state.category === 'orders') {
            const t = cfg.tasks[this.clampIdx(this.state.taskIndex, cfg.tasks.length)];
            if (t) this.refs.entityTitle.textContent = `#${t.levelNumber} ${t.menuName.toUpperCase()}`;
        } else if (this.state.category === 'brand') {
            this.refs.entityTitle.textContent = `${cfg.meta.brandName.toUpperCase()} — ${cfg.meta.gameTitle}`;
        }
    }

    public render(preserveScroll = true): void {
        const scrollTop = preserveScroll ? this.refs.formFields.scrollTop : 0;
        this.renderCategoryTabs();
        this.renderEntityBar();
        this.renderBody();
        if (preserveScroll) {
            this.refs.formFields.scrollTop = scrollTop;
        }
    }

    private clampIdx(idx: number, len: number): number {
        if (len <= 0) return 0;
        return Math.max(0, Math.min(len - 1, idx));
    }

    private renderCategoryTabs(): void {
        this.refs.catTabs.innerHTML = '';
        for (const cat of CATEGORIES) {
            const btn = el(
                'button',
                `cat-tab-btn${this.state.category === cat.id ? ' active' : ''}`,
                cat.label
            );
            btn.type = 'button';
            btn.addEventListener('click', () => {
                this.state.category = cat.id;
                this.render(false);
            });
            this.refs.catTabs.appendChild(btn);
        }
    }

    private renderEntityBar(): void {
        const cfg = this.getNormalized();
        const bar = this.refs.entityBar;
        bar.innerHTML = '';

        if (this.state.category === 'monsters') {
            this.state.enemyIndex = this.clampIdx(this.state.enemyIndex, cfg.enemies.length);
            cfg.enemies.forEach((enemy, i) => {
                const pill = el(
                    'button',
                    `entity-pill-btn${i === this.state.enemyIndex ? ' active' : ''}`,
                    enemy.name
                );
                pill.type = 'button';
                pill.addEventListener('click', () => {
                    this.state.enemyIndex = i;
                    this.render(false);
                });
                bar.appendChild(pill);
            });

            const addBtn = el('button', 'entity-add-btn', '+ Tambah Monster');
            addBtn.type = 'button';
            addBtn.addEventListener('click', () => this.addNewMonster());
            bar.appendChild(addBtn);
            return;
        }

        if (this.state.category === 'heroCards') {
            const heroPill = el(
                'button',
                `entity-pill-btn${this.state.heroSelected ? ' active' : ''}`,
                `Hero: ${cfg.hero.name}`
            );
            heroPill.type = 'button';
            heroPill.addEventListener('click', () => {
                this.state.heroSelected = true;
                this.render(false);
            });
            bar.appendChild(heroPill);

            this.state.cardIndex = this.clampIdx(this.state.cardIndex, cfg.cards.length);
            cfg.cards.forEach((card, i) => {
                const pill = el(
                    'button',
                    `entity-pill-btn${!this.state.heroSelected && i === this.state.cardIndex ? ' active' : ''}`,
                    card.name
                );
                pill.type = 'button';
                pill.addEventListener('click', () => {
                    this.state.heroSelected = false;
                    this.state.cardIndex = i;
                    this.render(false);
                });
                bar.appendChild(pill);
            });

            const addBtn = el('button', 'entity-add-btn', '+ Tambah Skill');
            addBtn.type = 'button';
            addBtn.addEventListener('click', () => this.addNewCard());
            bar.appendChild(addBtn);
            return;
        }

        if (this.state.category === 'orders') {
            this.state.taskIndex = this.clampIdx(this.state.taskIndex, cfg.tasks.length);
            cfg.tasks.forEach((task, i) => {
                const pill = el(
                    'button',
                    `entity-pill-btn${i === this.state.taskIndex ? ' active' : ''}`,
                    `#${task.levelNumber} ${task.menuName}`
                );
                pill.type = 'button';
                pill.addEventListener('click', () => {
                    this.state.taskIndex = i;
                    this.render(false);
                });
                bar.appendChild(pill);
            });

            const addBtn = el('button', 'entity-add-btn', '+ Tambah Level');
            addBtn.type = 'button';
            addBtn.addEventListener('click', () => this.addNewTask());
            bar.appendChild(addBtn);
            return;
        }

        if (this.state.category === 'assetsAudio') {
            const subs: Array<{ id: EditorSelectionState['assetSubTab']; label: string }> = [
                { id: 'images', label: 'Gambar & Ikon' },
                { id: 'audio', label: 'Musik & SFX' },
                { id: 'rules', label: 'Aturan & Efek Battle' },
                { id: 'ranks', label: 'Predikat Struk' }
            ];
            for (const sub of subs) {
                const pill = el(
                    'button',
                    `entity-pill-btn${this.state.assetSubTab === sub.id ? ' active' : ''}`,
                    sub.label
                );
                pill.type = 'button';
                pill.addEventListener('click', () => {
                    this.state.assetSubTab = sub.id;
                    this.render(false);
                });
                bar.appendChild(pill);
            }
        }
    }

    private renderBody(): void {
        const cfg = this.getNormalized();
        const form = this.refs.formFields;
        form.innerHTML = '';
        this.refs.btnDelete.style.display = 'none';
        this.refs.btnDelete.onclick = null;

        switch (this.state.category) {
            case 'monsters':
                this.renderMonsterEditor(cfg);
                break;
            case 'heroCards':
                if (this.state.heroSelected) this.renderHeroEditor(cfg);
                else this.renderCardEditor(cfg);
                break;
            case 'orders':
                this.renderOrderEditor(cfg);
                break;
            case 'brand':
                this.renderBrandEditor(cfg);
                break;
            case 'theme':
                this.renderThemeEditor(cfg);
                break;
            case 'copy':
                this.renderCopyEditor(cfg);
                break;
            case 'assetsAudio':
                this.renderAssetsAudioEditor(cfg);
                break;
        }
    }

    // --- ENTITY EDITORS ---

    private renderMonsterEditor(cfg: GameConfig): void {
        const idx = this.clampIdx(this.state.enemyIndex, cfg.enemies.length);
        const enemy = cfg.enemies[idx];
        if (!enemy) return;

        this.refs.entityKicker.textContent = 'DATA MONSTER (NON-IT)';
        this.refs.entityTitle.textContent = enemy.name.toUpperCase();

        if (cfg.enemies.length > 1) {
            this.refs.btnDelete.style.display = 'inline-block';
            this.refs.btnDelete.textContent = 'Hapus Monster';
            this.refs.btnDelete.onclick = () => {
                this.commitMutation((draft) => {
                    const list = this.ensureArray(draft, 'enemies') as EnemyDef[];
                    list.splice(idx, 1);
                });
                this.state.enemyIndex = Math.max(0, idx - 1);
                this.render(false);
            };
        }

        const root = this.getEditableRoot();
        const imagesMap = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const currentSpriteUrl = typeof imagesMap[enemy.spriteKey] === 'string' ? (imagesMap[enemy.spriteKey] as string) : '';

        const infoCard = this.createSectionCard('Identitas & Statistik Monster');
        const grid = el('div', 'form-grid');
        grid.append(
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
            this.textField('Bahan Drop Hasil Kalah', enemy.dropItemName, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.dropItemName = val;
                })
            ),
            this.selectField(
                'Pola Pergerakan',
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
            this.textField('ID Gambar (Sprite Key)', enemy.spriteKey, (val) =>
                this.mutateEnemy(idx, (e) => {
                    e.spriteKey = val;
                })
            ),
            this.textField(
                'Path / URL File PNG Monster',
                currentSpriteUrl,
                (val) =>
                    this.commitMutation((draft) => {
                        const assets = this.ensureObj(draft, 'assets');
                        const imgs = this.ensureObj(assets, 'images');
                        imgs[enemy.spriteKey] = val;
                    }),
                true,
                'Taruh file PNG persegi (1:1) ke public/assets/characters/enemies/ atau pakai Uji Gambar Lokal di kiri.'
            )
        );
        infoCard.appendChild(grid);
        this.refs.formFields.appendChild(infoCard);

        // Intent Loop Editor
        const intentCard = this.createSectionCard('Daftar Aksi / Skill Monster');
        const listWrap = el('div', 'subitem-list');

        enemy.intentLoop.forEach((intent, iIdx) => {
            const row = el('div', 'subitem-row');
            row.append(
                this.selectField(
                    'Jenis Aksi',
                    intent.type,
                    [
                        { value: 'ATTACK', label: 'Serang Biasa' },
                        { value: 'HEAVY_ATTACK', label: 'Serangan Berat' },
                        { value: 'BLOCK', label: 'Tambah Perisai (Block)' }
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

            const rm = el('button', 'subitem-remove-btn', 'Hapus');
            rm.type = 'button';
            rm.disabled = enemy.intentLoop.length <= 1;
            rm.addEventListener('click', () => {
                if (enemy.intentLoop.length <= 1) return;
                this.mutateEnemy(idx, (e) => {
                    e.intentLoop.splice(iIdx, 1);
                });
                this.render();
            });
            row.appendChild(rm);
            listWrap.appendChild(row);
        });

        const addIntent = el('button', 'subitem-add-btn', '+ Tambah Aksi Monster');
        addIntent.type = 'button';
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
        intentCard.append(listWrap, addIntent);
        this.refs.formFields.appendChild(intentCard);
    }

    private renderHeroEditor(cfg: GameConfig): void {
        this.refs.entityKicker.textContent = 'KARAKTER UTAMA PEMAIN';
        this.refs.entityTitle.textContent = `HERO: ${cfg.hero.name.toUpperCase()}`;

        const root = this.getEditableRoot();
        const imagesMap = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const heroUrl = typeof imagesMap[cfg.hero.spriteKey] === 'string' ? (imagesMap[cfg.hero.spriteKey] as string) : '';

        const card = this.createSectionCard('Profil & Nyawa Hero');
        const grid = el('div', 'form-grid');
        grid.append(
            this.textField('Nama Karakter', cfg.hero.name, (val) =>
                this.commitMutation((d) => {
                    this.ensureObj(d, 'hero').name = val;
                })
            ),
            this.textField('Peran / Jabatan', cfg.hero.role, (val) =>
                this.commitMutation((d) => {
                    this.ensureObj(d, 'hero').role = val;
                })
            ),
            this.numberField('Nyawa Awal (Max HP)', cfg.hero.maxHp, 1, 999, 1, (val) =>
                this.commitMutation((d) => {
                    this.ensureObj(d, 'hero').maxHp = Math.max(1, Math.round(val));
                })
            ),
            this.textField('Nama Senjata', cfg.hero.weaponName, (val) =>
                this.commitMutation((d) => {
                    this.ensureObj(d, 'hero').weaponName = val;
                })
            ),
            this.textField(
                'Path / URL Gambar Hero',
                heroUrl,
                (val) =>
                    this.commitMutation((d) => {
                        const assets = this.ensureObj(d, 'assets');
                        this.ensureObj(assets, 'images')[cfg.hero.spriteKey] = val;
                    }),
                true
            )
        );
        card.appendChild(grid);
        this.refs.formFields.appendChild(card);

        // Starting Deck Builder
        const deckCard = this.createSectionCard('Susunan Kartu Awal (Deck Pertarungan)');
        const chipList = el('div', 'deck-chip-list');
        cfg.hero.startingDeck.forEach((cardId, i) => {
            const cDef = cfg.cards.find((c) => c.id === cardId);
            const chip = el('span', 'deck-chip');
            chip.appendChild(el('span', undefined, cDef ? cDef.name : cardId));
            const rmBtn = el('button', undefined, '×');
            rmBtn.type = 'button';
            rmBtn.title = 'Keluarkan dari deck';
            rmBtn.addEventListener('click', () => {
                if (cfg.hero.startingDeck.length <= 1) return;
                this.commitMutation((d) => {
                    const heroObj = this.ensureObj(d, 'hero');
                    const deck = Array.isArray(heroObj.startingDeck) ? [...heroObj.startingDeck] : [];
                    deck.splice(i, 1);
                    heroObj.startingDeck = deck;
                });
                this.render();
            });
            chip.appendChild(rmBtn);
            chipList.appendChild(chip);
        });

        const addRow = el('div', 'subitem-row two-col');
        let pickedCardId = cfg.cards[0]?.id ?? '';
        const selectCard = this.selectField(
            'Pilih Kartu untuk Ditambah ke Deck',
            pickedCardId,
            cfg.cards.map((c) => ({ value: c.id, label: `${c.name} (${c.shortLabel})` })),
            (val) => {
                pickedCardId = val;
            }
        );
        const addDeckBtn = el('button', 'subitem-add-btn', '+ Masukkan ke Deck');
        addDeckBtn.type = 'button';
        addDeckBtn.addEventListener('click', () => {
            if (!pickedCardId) return;
            this.commitMutation((d) => {
                const heroObj = this.ensureObj(d, 'hero');
                const deck = Array.isArray(heroObj.startingDeck) ? [...heroObj.startingDeck] : [];
                deck.push(pickedCardId);
                heroObj.startingDeck = deck;
            });
            this.render();
        });
        addRow.append(selectCard, addDeckBtn);
        deckCard.append(chipList, addRow);
        this.refs.formFields.appendChild(deckCard);
    }

    private renderCardEditor(cfg: GameConfig): void {
        const idx = this.clampIdx(this.state.cardIndex, cfg.cards.length);
        const card = cfg.cards[idx];
        if (!card) return;

        this.refs.entityKicker.textContent = 'DATA KARTU / SKILL (NON-IT)';
        this.refs.entityTitle.textContent = card.name.toUpperCase();

        if (cfg.cards.length > 1) {
            this.refs.btnDelete.style.display = 'inline-block';
            this.refs.btnDelete.textContent = 'Hapus Kartu';
            this.refs.btnDelete.onclick = () => {
                this.commitMutation((draft) => {
                    const list = this.ensureArray(draft, 'cards') as CardDef[];
                    list.splice(idx, 1);
                    const heroObj = this.ensureObj(draft, 'hero');
                    if (Array.isArray(heroObj.startingDeck)) {
                        heroObj.startingDeck = heroObj.startingDeck.filter((id) => id !== card.id);
                    }
                });
                this.state.cardIndex = Math.max(0, idx - 1);
                this.render(false);
            };
        }

        const root = this.getEditableRoot();
        const imagesMap = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const iconUrl = typeof imagesMap[card.iconKey] === 'string' ? (imagesMap[card.iconKey] as string) : '';

        const mainCard = this.createSectionCard('Informasi Utama Kartu');
        const grid = el('div', 'form-grid');
        grid.append(
            this.textField('Nama Skill / Kartu', card.name, (val) =>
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
                    { value: 'UTILITY', label: 'Bantu / Buff (Hijau/Kuning)' }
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
            this.textField('Label Singkat (di Kartu)', card.shortLabel, (val) =>
                this.mutateCard(idx, (c) => {
                    c.shortLabel = val;
                })
            ),
            this.textField('Deskripsi Singkat', card.description, (val) =>
                this.mutateCard(idx, (c) => {
                    c.description = val;
                }), true
            ),
            this.textField('Path / URL Ikon Kartu', iconUrl, (val) =>
                this.commitMutation((d) => {
                    const assets = this.ensureObj(d, 'assets');
                    this.ensureObj(assets, 'images')[card.iconKey] = val;
                }), true
            )
        );
        mainCard.appendChild(grid);
        this.refs.formFields.appendChild(mainCard);

        // Effects Editor (strictly the 5 core modular effects)
        const effCard = this.createSectionCard('Efek Skill Saat Kartu Dipakai');
        const effList = el('div', 'subitem-list');
        card.effects.forEach((eff, eIdx) => {
            const row = el('div', 'subitem-row two-col');
            row.append(
                this.selectField(
                    'Tipe Efek',
                    eff.type,
                    [
                        { value: 'DAMAGE', label: 'Serang Monster (Damage)' },
                        { value: 'BLOCK', label: 'Tambah Perisai (Block)' },
                        { value: 'HEAL', label: 'Pulihkan Nyawa (Heal HP)' },
                        { value: 'BUFF_NEXT_ATTACK_MULTIPLIER', label: 'Lipat Gandakan Serangan Berikutnya' },
                        { value: 'DRAW', label: 'Ambil Kartu Tambahan (Draw)' }
                    ],
                    (val) =>
                        this.mutateCard(idx, (c) => {
                            c.effects[eIdx].type = val as CardEffectType;
                        })
                ),
                this.numberField('Angka / Kekuatan', eff.value, 0, 99, 1, (val) =>
                    this.mutateCard(idx, (c) => {
                        c.effects[eIdx].value = Math.max(0, Math.round(val));
                    })
                )
            );
            const rm = el('button', 'subitem-remove-btn', 'Hapus');
            rm.type = 'button';
            rm.disabled = card.effects.length <= 1;
            rm.addEventListener('click', () => {
                if (card.effects.length <= 1) return;
                this.mutateCard(idx, (c) => {
                    c.effects.splice(eIdx, 1);
                });
                this.render();
            });
            row.appendChild(rm);
            effList.appendChild(row);
        });

        const addEffBtn = el('button', 'subitem-add-btn', '+ Tambah Efek');
        addEffBtn.type = 'button';
        addEffBtn.addEventListener('click', () => {
            this.mutateCard(idx, (c) => {
                c.effects.push({ type: 'DAMAGE', value: 4 });
            });
            this.render();
        });
        effCard.append(effList, addEffBtn);
        this.refs.formFields.appendChild(effCard);
    }

    private renderOrderEditor(cfg: GameConfig): void {
        const idx = this.clampIdx(this.state.taskIndex, cfg.tasks.length);
        const task = cfg.tasks[idx];
        if (!task) return;

        this.refs.entityKicker.textContent = 'DATA MENU & LEVEL PAPAN PESANAN';
        this.refs.entityTitle.textContent = `#${task.levelNumber} ${task.menuName.toUpperCase()}`;

        if (cfg.tasks.length > 1) {
            this.refs.btnDelete.style.display = 'inline-block';
            this.refs.btnDelete.textContent = 'Hapus Level';
            this.refs.btnDelete.onclick = () => {
                this.commitMutation((d) => {
                    const list = this.ensureArray(d, 'tasks') as TaskDef[];
                    list.splice(idx, 1);
                });
                this.state.taskIndex = Math.max(0, idx - 1);
                this.render(false);
            };
        }

        const root = this.getEditableRoot();
        const imagesMap = isObj(root.assets) && isObj(root.assets.images) ? root.assets.images : {};
        const menuUrl = typeof imagesMap[task.menuIconKey] === 'string' ? (imagesMap[task.menuIconKey] as string) : '';

        const mainCard = this.createSectionCard('Detail Pesanan / Level');
        const grid = el('div', 'form-grid');
        grid.append(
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
            this.numberField('Tingkat Kesulitan (1-3 Bintang)', task.difficulty, 1, 3, 1, (val) =>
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
                'Aturan Terbuka (Unlock)',
                task.unlockRule.type,
                [
                    { value: 'NONE', label: 'Langsung Terbuka' },
                    { value: 'PREVIOUS_TASK', label: 'Harus Selesaikan Level Sebelumnya' },
                    { value: 'TASKS_COMPLETED', label: 'Berdasarkan Jumlah Task Selesai' }
                ],
                (val) =>
                    this.mutateTask(idx, (t) => {
                        t.unlockRule = { ...(t.unlockRule ?? {}), type: val as UnlockRuleType };
                    })
            ),
            this.textField('Cerita Singkat di Papan Order', task.flavorText, (val) =>
                this.mutateTask(idx, (t) => {
                    t.flavorText = val;
                }), true
            ),
            this.textField('Catatan di Struk Kemenangan', task.receiptNote, (val) =>
                this.mutateTask(idx, (t) => {
                    t.receiptNote = val;
                }), true
            ),
            this.textField('Path / URL Gambar Menu', menuUrl, (val) =>
                this.commitMutation((d) => {
                    const assets = this.ensureObj(d, 'assets');
                    this.ensureObj(assets, 'images')[task.menuIconKey] = val;
                }), true
            )
        );
        mainCard.appendChild(grid);
        this.refs.formFields.appendChild(mainCard);

        // Waves in Level
        const waveCard = this.createSectionCard('Gelombang Monster (Waves) dalam Level Ini');
        const waveList = el('div', 'subitem-list');
        task.waves.forEach((wave, wIdx) => {
            const row = el('div', 'subitem-row');
            row.append(
                this.selectField(
                    `Wave ${wIdx + 1}: Lawan Monster`,
                    wave.enemyId,
                    cfg.enemies.map((e) => ({ value: e.id, label: `${e.name} (HP ${e.maxHp})` })),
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
            const rm = el('button', 'subitem-remove-btn', 'Hapus');
            rm.type = 'button';
            rm.disabled = task.waves.length <= 1;
            rm.addEventListener('click', () => {
                if (task.waves.length <= 1) return;
                this.mutateTask(idx, (t) => {
                    const waves = [...(t.waves ?? task.waves)];
                    waves.splice(wIdx, 1);
                    t.waves = waves;
                    t.enemyId = waves[0]?.enemyId ?? t.enemyId;
                });
                this.render();
            });
            row.appendChild(rm);
            waveList.appendChild(row);
        });

        const addWaveBtn = el('button', 'subitem-add-btn', '+ Tambah Wave Lanjutan');
        addWaveBtn.type = 'button';
        addWaveBtn.addEventListener('click', () => {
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
        waveCard.append(waveList, addWaveBtn);
        this.refs.formFields.appendChild(waveCard);
    }

    private renderBrandEditor(cfg: GameConfig): void {
        this.refs.entityKicker.textContent = 'IDENTITAS BRAND & FITUR LAYAR';
        this.refs.entityTitle.textContent = `${cfg.meta.brandName.toUpperCase()} — ${cfg.meta.gameTitle}`;

        const brandCard = this.createSectionCard('Identitas Game & Brand');
        const grid = el('div', 'form-grid');
        grid.append(
            this.textField('Nama Brand / Kafe', cfg.meta.brandName, (val) =>
                this.commitMutation((d) => {
                    this.ensureObj(d, 'meta').brandName = val;
                })
            ),
            this.textField('Label Tag Atas', cfg.meta.brandTag, (val) =>
                this.commitMutation((d) => {
                    this.ensureObj(d, 'meta').brandTag = val;
                })
            ),
            this.textField('Judul Utama Game', cfg.meta.gameTitle, (val) =>
                this.commitMutation((d) => {
                    this.ensureObj(d, 'meta').gameTitle = val;
                })
            ),
            this.textField('Subjudul', cfg.meta.subtitle, (val) =>
                this.commitMutation((d) => {
                    this.ensureObj(d, 'meta').subtitle = val;
                })
            )
        );
        brandCard.appendChild(grid);
        this.refs.formFields.appendChild(brandCard);

        const layoutCard = this.createSectionCard('Aktif / Nonaktifkan Elemen Visual');
        layoutCard.append(
            this.toggleField('Tampilkan Lingkaran Portal di Layar Awal', cfg.ui.layout.title.showPortalRing, (val) =>
                this.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    const lay = this.ensureObj(ui, 'layout');
                    this.ensureObj(lay, 'title').showPortalRing = val;
                })
            ),
            this.toggleField('Tampilkan Panduan 3 Langkah (Layar Awal)', cfg.ui.layout.title.showMicroGuide, (val) =>
                this.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    const lay = this.ensureObj(ui, 'layout');
                    this.ensureObj(lay, 'title').showMicroGuide = val;
                })
            ),
            this.toggleField('Aktifkan Papan Pesanan (Order Board)', cfg.ui.layout.orderBoard.enableOrderBoard, (val) =>
                this.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    const lay = this.ensureObj(ui, 'layout');
                    this.ensureObj(lay, 'orderBoard').enableOrderBoard = val;
                })
            ),
            this.toggleField('Tampilkan Bintang Kesulitan di Tiket', cfg.ui.layout.orderBoard.showDifficultyStars, (val) =>
                this.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    const lay = this.ensureObj(ui, 'layout');
                    this.ensureObj(lay, 'orderBoard').showDifficultyStars = val;
                })
            ),
            this.toggleField('Tampilkan Preview Monster di Tiket', cfg.ui.layout.orderBoard.showEnemyPreview, (val) =>
                this.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    const lay = this.ensureObj(ui, 'layout');
                    this.ensureObj(lay, 'orderBoard').showEnemyPreview = val;
                })
            ),
            this.toggleField('Tampilkan Poin Hadiah di Tiket', cfg.ui.layout.orderBoard.showRewardPoints, (val) =>
                this.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    const lay = this.ensureObj(ui, 'layout');
                    this.ensureObj(lay, 'orderBoard').showRewardPoints = val;
                })
            ),
            this.toggleField('Tampilkan Strip Bantuan di Battle', cfg.ui.layout.battle.showHelperStrip, (val) =>
                this.commitMutation((d) => {
                    const ui = this.ensureObj(d, 'ui');
                    const lay = this.ensureObj(ui, 'layout');
                    this.ensureObj(lay, 'battle').showHelperStrip = val;
                })
            )
        );

        const scaleGrid = el('div', 'form-grid');
        scaleGrid.append(
            this.numberField('Ukuran Karakter Hero', cfg.ui.layout.battle.heroScale, 0.5, 2, 0.1, (val) =>
                this.commitMutation((d) => {
                    const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                    this.ensureObj(lay, 'battle').heroScale = Number(val.toFixed(2));
                })
            ),
            this.numberField('Ukuran Monster', cfg.ui.layout.battle.enemyScale, 0.5, 2, 0.1, (val) =>
                this.commitMutation((d) => {
                    const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                    this.ensureObj(lay, 'battle').enemyScale = Number(val.toFixed(2));
                })
            ),
            this.numberField('Jumlah Kolom Kartu Tangan (1-3)', cfg.ui.layout.battle.handColumns, 1, 3, 1, (val) =>
                this.commitMutation((d) => {
                    const lay = this.ensureObj(this.ensureObj(d, 'ui'), 'layout');
                    this.ensureObj(lay, 'battle').handColumns = Math.max(1, Math.min(3, Math.round(val)));
                })
            )
        );
        layoutCard.appendChild(scaleGrid);
        this.refs.formFields.appendChild(layoutCard);
    }

    private renderThemeEditor(cfg: GameConfig): void {
        this.refs.entityKicker.textContent = 'PALET WARNA & TIPOGRAFI';
        this.refs.entityTitle.textContent = 'TEMA VISUAL GAME';

        const p = cfg.theme.palette;
        const colorGroups: Array<{
            title: string;
            items: Array<{ key: keyof typeof p; label: string }>;
        }> = [
            {
                title: 'Warna Utama Brand & Tombol',
                items: [
                    { key: 'primary', label: 'Warna Utama (Tombol & Judul)' },
                    { key: 'primaryDark', label: 'Warna Utama Gelap' },
                    { key: 'secondary', label: 'Warna Sekunder (Area Kartu)' },
                    { key: 'accent', label: 'Warna Aksen (Sorotan/Badge)' }
                ]
            },
            {
                title: 'Latar Arena & Panel Kertas',
                items: [
                    { key: 'bgStageTop', label: 'Gradasi Atas Panggung' },
                    { key: 'bgStageBottom', label: 'Gradasi Bawah Panggung' },
                    { key: 'bgFloor', label: 'Warna Lantai Arena' },
                    { key: 'panelBg', label: 'Latar Panel / Kartu' },
                    { key: 'ink', label: 'Garis Tepi & Bayangan' },
                    { key: 'receiptBg', label: 'Kertas Struk Hasil' }
                ]
            },
            {
                title: 'Warna Teks, Kartu & Status Battle',
                items: [
                    { key: 'textPrimary', label: 'Teks Utama Gelap' },
                    { key: 'textLight', label: 'Teks Terang' },
                    { key: 'cardAttack', label: 'Strip Kartu Serang' },
                    { key: 'cardDefend', label: 'Strip Kartu Bertahan' },
                    { key: 'cardUtility', label: 'Strip Kartu Utilitas' },
                    { key: 'cardBuff', label: 'Strip Kartu Buff' },
                    { key: 'hpBarHero', label: 'Bar HP Hero' },
                    { key: 'hpBarEnemy', label: 'Bar HP Monster' },
                    { key: 'shieldBar', label: 'Lencana Perisai (Shield)' },
                    { key: 'energyOrb', label: 'Lencana Energi' }
                ]
            }
        ];

        for (const group of colorGroups) {
            const section = this.createSectionCard(group.title);
            const grid = el('div', 'form-grid');
            for (const item of group.items) {
                grid.appendChild(
                    this.colorField(item.label, p[item.key], (hex) => {
                        this.commitMutation((d) => {
                            const theme = this.ensureObj(d, 'theme');
                            this.ensureObj(theme, 'palette')[item.key] = hex;
                        });
                    })
                );
            }
            section.appendChild(grid);
            this.refs.formFields.appendChild(section);
        }

        const fontCard = this.createSectionCard('Font / Tipografi');
        const fontGrid = el('div', 'form-grid');
        fontGrid.append(
            this.textField('Nama Font', cfg.theme.typography.fontFamily, (val) =>
                this.commitMutation((d) => {
                    const theme = this.ensureObj(d, 'theme');
                    this.ensureObj(theme, 'typography').fontFamily = val;
                })
            ),
            this.textField('Path File Font (.ttf/.woff2)', cfg.theme.typography.fontUrl, (val) =>
                this.commitMutation((d) => {
                    const theme = this.ensureObj(d, 'theme');
                    this.ensureObj(theme, 'typography').fontUrl = val;
                })
            )
        );
        fontCard.appendChild(fontGrid);
        this.refs.formFields.appendChild(fontCard);
    }

    private renderCopyEditor(cfg: GameConfig): void {
        this.refs.entityKicker.textContent = 'COPYWRITING & BAHASA UI';
        this.refs.entityTitle.textContent = 'SEMUA TEKS DALAM GAME';

        const c = cfg.ui.copy;
        const groups: Array<{
            title: string;
            fields: Array<{ key: keyof typeof c; label: string }>;
        }> = [
            {
                title: 'Layar Awal (Portal)',
                fields: [
                    { key: 'tagline', label: 'Tagline / Slogan' },
                    { key: 'startButton', label: 'Teks Tombol Mulai' }
                ]
            },
            {
                title: 'Papan Pesanan (Order Board)',
                fields: [
                    { key: 'taskBoardTitle', label: 'Judul Papan Pesanan' },
                    { key: 'taskBoardHint', label: 'Subjudul Petunjuk' },
                    { key: 'taskCtaPlay', label: 'Tombol Mainkan Level' },
                    { key: 'taskCtaDone', label: 'Tombol Sudah Selesai' },
                    { key: 'taskCtaLocked', label: 'Tombol Terkunci' },
                    { key: 'backToTitleButton', label: 'Tombol Kembali' }
                ]
            },
            {
                title: 'Arena Pertarungan (Battle)',
                fields: [
                    { key: 'energyLabel', label: 'Label Energi' },
                    { key: 'endTurnButton', label: 'Tombol Akhiri Giliran' },
                    { key: 'turnBannerPlayer', label: 'Banner Giliran Pemain' },
                    { key: 'turnBannerEnemy', label: 'Banner Giliran Monster' },
                    { key: 'waveClearBanner', label: 'Banner Wave Selesai' },
                    { key: 'helperDefault', label: 'Pesan Bantuan Default' },
                    { key: 'helperNoEnergy', label: 'Pesan Energi Habis' }
                ]
            },
            {
                title: 'Layar Struk / Hasil',
                fields: [
                    { key: 'victoryTitle', label: 'Judul Menang' },
                    { key: 'defeatTitle', label: 'Judul Kalah' },
                    { key: 'receiptHeader', label: 'Header Struk' },
                    { key: 'receiptFooter', label: 'Footer Ucapan Struk' },
                    { key: 'nextTaskButton', label: 'Tombol Ambil Task Lain' },
                    { key: 'retryButton', label: 'Tombol Coba Lagi' }
                ]
            }
        ];

        for (const group of groups) {
            const card = this.createSectionCard(group.title);
            const grid = el('div', 'form-grid');
            for (const f of group.fields) {
                const current = c[f.key];
                if (typeof current !== 'string') continue;
                grid.appendChild(
                    this.textField(f.label, current, (val) => {
                        this.commitMutation((d) => {
                            const ui = this.ensureObj(d, 'ui');
                            this.ensureObj(ui, 'copy')[f.key] = val;
                        });
                    })
                );
            }
            card.appendChild(grid);
            this.refs.formFields.appendChild(card);
        }
    }

    private renderAssetsAudioEditor(cfg: GameConfig): void {
        if (this.state.assetSubTab === 'images') {
            this.refs.entityKicker.textContent = 'DIREKTORI GAMBAR & IKON';
            this.refs.entityTitle.textContent = 'PATH GAMBAR & UI';

            const imgCard = this.createSectionCard('Mapping Key -> File Gambar (public/assets/...)');
            const grid = el('div', 'form-grid');
            const root = this.getEditableRoot();
            const imagesObj =
                isObj(root.assets) && isObj(root.assets.images)
                    ? (root.assets.images as Record<string, string>)
                    : cfg.assets.images;

            for (const [key, url] of Object.entries(imagesObj)) {
                grid.appendChild(
                    this.textField(key, url, (val) =>
                        this.commitMutation((d) => {
                            const assets = this.ensureObj(d, 'assets');
                            this.ensureObj(assets, 'images')[key] = val;
                        })
                    )
                );
            }
            imgCard.appendChild(grid);
            this.refs.formFields.appendChild(imgCard);
            return;
        }

        if (this.state.assetSubTab === 'audio') {
            this.refs.entityKicker.textContent = 'MUSIK, SFX & VOLUME';
            this.refs.entityTitle.textContent = 'PENGATURAN AUDIO';

            const setCard = this.createSectionCard('Pengaturan Suara');
            const setGrid = el('div', 'form-grid');
            setGrid.append(
                this.toggleField('Suara Aktif Default', cfg.audioSettings.enabledByDefault, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(d, 'audioSettings').enabledByDefault = val;
                    })
                ),
                this.toggleField('Musik Latar (BGM) Aktif', cfg.audioSettings.bgmEnabled, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(d, 'audioSettings').bgmEnabled = val;
                    })
                ),
                this.numberField('Volume BGM (0 - 1)', cfg.audioSettings.bgmVolume, 0, 1, 0.05, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(d, 'audioSettings').bgmVolume = Math.max(0, Math.min(1, Number(val.toFixed(2))));
                    })
                ),
                this.numberField('Volume SFX (0 - 1)', cfg.audioSettings.sfxVolume, 0, 1, 0.05, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(d, 'audioSettings').sfxVolume = Math.max(0, Math.min(1, Number(val.toFixed(2))));
                    })
                ),
                this.selectField(
                    'Nada Synth Fallback (Jika WAV/MP3 Kosong)',
                    cfg.audioSettings.synthFallbackPreset,
                    [
                        { value: 'lofi_cafe', label: 'Lofi Cafe (Hangat)' },
                        { value: 'arcade_bright', label: 'Arcade Ceria' },
                        { value: 'taiko_dojo', label: 'Taiko Dojo (Tegas)' }
                    ],
                    (val) =>
                        this.commitMutation((d) => {
                            this.ensureObj(d, 'audioSettings').synthFallbackPreset = val;
                        })
                )
            );
            setCard.appendChild(setGrid);

            const pathCard = this.createSectionCard('Path File Musik & SFX');
            const pathGrid = el('div', 'form-grid');
            const root = this.getEditableRoot();
            const audioObj =
                isObj(root.assets) && isObj(root.assets.audio)
                    ? (root.assets.audio as Record<string, string>)
                    : cfg.assets.audio;
            for (const [key, url] of Object.entries(audioObj)) {
                pathGrid.appendChild(
                    this.textField(key, url, (val) =>
                        this.commitMutation((d) => {
                            const assets = this.ensureObj(d, 'assets');
                            this.ensureObj(assets, 'audio')[key] = val;
                        })
                    )
                );
            }
            pathCard.appendChild(pathGrid);
            this.refs.formFields.append(setCard, pathCard);
            return;
        }

        if (this.state.assetSubTab === 'rules') {
            this.refs.entityKicker.textContent = 'ATURAN MAIN & GAME FEEL';
            this.refs.entityTitle.textContent = 'BALANCE & JUICE FX';

            const rCard = this.createSectionCard('Aturan Giliran & Kartu');
            const rGrid = el('div', 'form-grid');
            rGrid.append(
                this.numberField('Energi per Giliran', cfg.rules.maxEnergyPerTurn, 1, 10, 1, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(d, 'rules').maxEnergyPerTurn = Math.max(1, Math.round(val));
                    })
                ),
                this.numberField('Kartu Diambil Awal Giliran', cfg.rules.handSize, 1, 6, 1, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(d, 'rules').handSize = Math.max(1, Math.round(val));
                    })
                ),
                this.numberField('Maksimal Kartu di Tangan', cfg.rules.maxHandSize, 1, 6, 1, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(d, 'rules').maxHandSize = Math.max(1, Math.round(val));
                    })
                ),
                this.toggleField('Reset Shield Pemain Tiap Giliran', cfg.rules.resetBlockEachTurn, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(d, 'rules').resetBlockEachTurn = val;
                    })
                ),
                this.toggleField('Buang Sisa Kartu Saat End Turn', cfg.rules.discardRemainingHandOnEndTurn, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(d, 'rules').discardRemainingHandOnEndTurn = val;
                    })
                )
            );
            rCard.appendChild(rGrid);

            const sCard = this.createSectionCard('Formula Skor & Efek Pukulan (Juice)');
            const sGrid = el('div', 'form-grid');
            sGrid.append(
                this.numberField('Bonus Skor per Sisa HP', cfg.rules.scoring.hpBonusPerPoint, 0, 100, 1, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(this.ensureObj(d, 'rules'), 'scoring').hpBonusPerPoint = Math.round(val);
                    })
                ),
                this.numberField('Penalti Skor per Turn', cfg.rules.scoring.turnPenaltyPerTurn, 0, 100, 5, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(this.ensureObj(d, 'rules'), 'scoring').turnPenaltyPerTurn = Math.round(val);
                    })
                ),
                this.numberField('Jeda Hit-Stop (ms)', cfg.rules.juice.hitStopMs, 0, 300, 10, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(this.ensureObj(d, 'rules'), 'juice').hitStopMs = Math.max(0, Math.round(val));
                    })
                ),
                this.numberField('Getaran Kamera (Shake)', cfg.rules.juice.cameraShakeIntensity, 0, 0.05, 0.002, (val) =>
                    this.commitMutation((d) => {
                        this.ensureObj(this.ensureObj(d, 'rules'), 'juice').cameraShakeIntensity = Math.max(0, Number(val.toFixed(4)));
                    })
                )
            );
            sCard.appendChild(sGrid);
            this.refs.formFields.append(rCard, sCard);
            return;
        }

        // Ranks
        this.refs.entityKicker.textContent = 'PREDIKAT HASIL SHIFT';
        this.refs.entityTitle.textContent = 'RANK MENANG & KALAH';
        const rankCard = this.createSectionCard('Predikat Kemenangan (Berdasarkan Total Turn)');
        const rList = el('div', 'subitem-list');
        cfg.receiptRanks.forEach((rank, rIdx) => {
            const row = el('div', 'subitem-row');
            row.append(
                this.textField('Gelar / Rank', rank.title, (val) =>
                    this.commitMutation((d) => {
                        const arr = this.ensureArray(d, 'receiptRanks') as Array<Record<string, unknown>>;
                        arr[rIdx].title = val;
                    })
                ),
                this.numberField('Maks Turn', rank.maxTurns, 1, 999, 1, (val) =>
                    this.commitMutation((d) => {
                        const arr = this.ensureArray(d, 'receiptRanks') as Array<Record<string, unknown>>;
                        arr[rIdx].maxTurns = Math.max(1, Math.round(val));
                    })
                ),
                this.textField('Komentar Struk', rank.comment, (val) =>
                    this.commitMutation((d) => {
                        const arr = this.ensureArray(d, 'receiptRanks') as Array<Record<string, unknown>>;
                        arr[rIdx].comment = val;
                    })
                )
            );
            const rm = el('button', 'subitem-remove-btn', 'Hapus');
            rm.type = 'button';
            rm.disabled = cfg.receiptRanks.length <= 1;
            rm.addEventListener('click', () => {
                if (cfg.receiptRanks.length <= 1) return;
                this.commitMutation((d) => {
                    const arr = this.ensureArray(d, 'receiptRanks');
                    arr.splice(rIdx, 1);
                });
                this.render();
            });
            row.appendChild(rm);
            rList.appendChild(row);
        });
        rankCard.appendChild(rList);

        const defCard = this.createSectionCard('Teks Saat Kalah');
        const defGrid = el('div', 'form-grid');
        defGrid.append(
            this.textField('Gelar Kalah', cfg.defeatRank.title, (val) =>
                this.commitMutation((d) => {
                    this.ensureObj(d, 'defeatRank').title = val;
                })
            ),
            this.textField('Pesan Penyemangat', cfg.defeatRank.comment, (val) =>
                this.commitMutation((d) => {
                    this.ensureObj(d, 'defeatRank').comment = val;
                })
            )
        );
        defCard.appendChild(defGrid);
        this.refs.formFields.append(rankCard, defCard);
    }

    // --- ADD NEW ITEMS ---

    private addNewMonster(): void {
        const cfg = this.getNormalized();
        const n = cfg.enemies.length + 1;
        const id = slugifyId('enemy', `monster_${n}`);
        this.commitMutation((draft) => {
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
        const cfg = this.getNormalized();
        const n = cfg.cards.length + 1;
        const id = slugifyId('card', `skill_${n}`);
        const iconKey = `icon_skill_${n}`;
        this.commitMutation((draft) => {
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
            const heroObj = this.ensureObj(draft, 'hero');
            const deck = Array.isArray(heroObj.startingDeck) ? [...heroObj.startingDeck] : [];
            deck.push(id);
            heroObj.startingDeck = deck;

            const assets = this.ensureObj(draft, 'assets');
            this.ensureObj(assets, 'images')[iconKey] = `./assets/icons/cards/${iconKey}.png`;
        });
        this.state.heroSelected = false;
        this.state.cardIndex = cfg.cards.length;
        this.render(false);
    }

    private addNewTask(): void {
        const cfg = this.getNormalized();
        const n = cfg.tasks.length + 1;
        const id = slugifyId('task', `order_${n}`);
        const iconKey = `menu_order_${n}`;
        const defaultEnemyId = cfg.enemies[0]?.id ?? 'enemy_bean_grizzly';
        this.commitMutation((draft) => {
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

    // --- MUTATION & FIELD HELPERS ---

    private mutateEnemy(idx: number, fn: (enemy: EnemyDef) => void): void {
        this.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'enemies') as EnemyDef[];
            const target = list[idx];
            if (!target) return;
            fn(target);
        });
    }

    private mutateCard(idx: number, fn: (card: CardDef) => void): void {
        this.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'cards') as CardDef[];
            const target = list[idx];
            if (!target) return;
            fn(target);
        });
    }

    private mutateTask(idx: number, fn: (task: TaskDef) => void): void {
        this.commitMutation((draft) => {
            const list = this.ensureArray(draft, 'tasks') as TaskDef[];
            const target = list[idx];
            if (!target) return;
            fn(target);
        });
    }

    private ensureObj(parent: Record<string, unknown>, key: string): Record<string, unknown> {
        if (!isObj(parent[key])) {
            parent[key] = {};
        }
        return parent[key] as Record<string, unknown>;
    }

    private ensureArray(parent: Record<string, unknown>, key: string): unknown[] {
        if (!Array.isArray(parent[key])) {
            parent[key] = [];
        }
        return parent[key] as unknown[];
    }

    private createSectionCard(title: string): HTMLElement {
        const card = el('div', 'form-section-card');
        card.appendChild(el('h4', 'form-section-title', title));
        return card;
    }

    private textField(
        label: string,
        value: string,
        onInput: (val: string) => void,
        fullSpan = false,
        hint?: string
    ): HTMLElement {
        const row = el('div', `field-row${fullSpan ? ' full-span' : ''}`);
        row.appendChild(el('label', 'field-label', label));
        const input = el('input', 'field-input');
        input.type = 'text';
        input.value = value;
        input.addEventListener('input', () => onInput(input.value));
        row.appendChild(input);
        if (hint) row.appendChild(el('span', 'field-hint', hint));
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
        const btnMinus = el('button', 'stepper-btn', '-');
        btnMinus.type = 'button';
        const input = el('input', 'field-input');
        input.type = 'number';
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.value = String(value);
        const btnPlus = el('button', 'stepper-btn', '+');
        btnPlus.type = 'button';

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
            const optEl = el('option', undefined, opt.label);
            optEl.value = opt.value;
            if (opt.value === value) optEl.selected = true;
            select.appendChild(optEl);
        }
        select.addEventListener('change', () => onChange(select.value));
        row.appendChild(select);
        return row;
    }

    private colorField(label: string, hexValue: string, onInput: (hex: string) => void): HTMLElement {
        const row = el('div', 'field-row');
        row.appendChild(el('label', 'field-label', label));
        const wrap = el('div', 'color-picker-wrap');
        const normalizedHex = /^#[0-9a-fA-F]{6}$/.test(hexValue) ? hexValue : '#D97736';

        const colorPicker = el('input', 'color-input');
        colorPicker.type = 'color';
        colorPicker.value = normalizedHex;

        const hexInput = el('input', 'field-input');
        hexInput.type = 'text';
        hexInput.value = normalizedHex.toUpperCase();

        colorPicker.addEventListener('input', () => {
            const up = colorPicker.value.toUpperCase();
            hexInput.value = up;
            onInput(up);
        });
        hexInput.addEventListener('input', () => {
            if (/^#[0-9a-fA-F]{6}$/.test(hexInput.value.trim())) {
                const up = hexInput.value.trim().toUpperCase();
                colorPicker.value = up;
                onInput(up);
            }
        });

        wrap.append(colorPicker, hexInput);
        row.appendChild(wrap);
        return row;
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
