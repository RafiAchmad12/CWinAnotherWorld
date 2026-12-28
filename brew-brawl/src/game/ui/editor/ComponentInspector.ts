import { auditConfig } from '../../config/ConfigAudit';
import { COMPONENT_SLOTS, SLOT_SCENE_KEYS, type ConfigField, type SlotDef, type SlotScene } from '../../config/componentSlots';
import type { GameConfig } from '../../types/config';
import type { StudioSceneTarget } from '../../types/game';
import {
    createAddRowButton,
    createDangerButton,
    createGroupCard,
    createNumberStepperField,
    createTextureCanvas,
    createToggleSwitchField,
    el
} from './uiPrimitives';

/** Studio page that reaches every part of the game config, so any component can be changed or removed. */

export type ComponentsTab = 'tree' | 'layout' | 'check';

export interface InspectorState {
    tab: ComponentsTab;
    search: string;
    open: Set<string>;
    slotScene: SlotScene;
}

export interface InspectorHost {
    cfg: GameConfig;
    root: Record<string, unknown>;
    state: InspectorState;
    commit: (mutator: (draft: Record<string, unknown>) => void) => void;
    rerender: () => void;
    jump: (scene: StudioSceneTarget) => void;
    replaceImage: (key: string) => void;
    listen: (key: string) => void;
}

type Path = (string | number)[];
type Json = unknown;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
const read = (source: unknown, path: Path): Json =>
    path.reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key as string], source);

/**
 * Returns the draft container that holds `path`'s last key. Containers the raw file leaves out (or that the
 * loader reshaped) are copied from the normalized config, so no sibling is lost on the first edit.
 */
function parentOf(draft: Record<string, unknown>, cfg: unknown, path: Path): Record<string, unknown> {
    let node = draft as Record<string | number, unknown>;
    for (let i = 0; i < path.length - 1; i++) {
        const key = path[i];
        const model = read(cfg, path.slice(0, i + 1));
        const current = node[key];
        const usable = Array.isArray(model)
            ? Array.isArray(current) && current.length === model.length
            : isObj(current);
        if (!usable) node[key] = clone(model) ?? (typeof path[i + 1] === 'number' ? [] : {});
        node = node[key] as Record<string | number, unknown>;
    }
    return node as Record<string, unknown>;
}

const LABELS: Record<string, string> = {
    meta: 'Identitas Brand',
    render: 'Layar & Render',
    theme: 'Tema (Warna & Huruf)',
    assets: 'Gambar, Animasi & Suara',
    audioSettings: 'Pengaturan Audio',
    ui: 'Tampilan (Teks, Tata Letak, Peta, Hiasan)',
    rules: 'Aturan Main & Efek',
    hero: 'Hero',
    cards: 'Kartu',
    enemies: 'Monster',
    tasks: 'Level / Anak Tangga',
    receiptRanks: 'Peringkat Struk',
    defeatRank: 'Peringkat Kalah',
    stageMap: 'Peta Tangga',
    slots: 'Susunan Komponen',
    decorations: 'Hiasan Bebas',
    sceneAssets: 'Latar & Musik per Layar',
    copy: 'Teks',
    layout: 'Tata Letak',
    components: 'Tekstur Tombol & Panel',
    icons: 'Ikon',
    vfx: 'Efek Visual',
    loadingStory: 'Cerita Loading',
    hostActions: 'Tombol Platform',
    music: 'Musik Berlapis',
    heat: 'Panas Musik',
    beats: 'Adegan',
    clip: 'Gerakan',
    caption: 'Kalimat',
    sfx: 'Suara',
    ms: 'Lama (ms)',
    perDifficulty: 'Tambah per tingkat kesulitan',
    depth: 'Tambah di level terdalam',
    lastWave: 'Tambah di ronde terakhir',
    danger: 'Tambah saat nyawa kritis',
    dangerHpRatio: 'Batas nyawa kritis',
    base: 'Panas awal',
    places: 'Diputar di latar',
    layers: 'Lapisan',
    stageOverride: 'Arena',
    bgKey: 'Latar',
    bgmKey: 'Musik khusus',
    ambientFx: 'Suasana'
};

const ENUMS: Record<string, string[]> = {
    category: ['ATTACK', 'DEFEND', 'UTILITY'],
    view: ['stairs', 'list'],
    handMode: ['fan', 'grid'],
    cardPlayMode: ['instant', 'inspect'],
    assetMode: ['auto', 'portrait', 'spritesheet'],
    ambientFx: ['steam', 'fireflies', 'embers', 'dust', 'breeze', 'none'],
    intentPattern: ['SEQUENTIAL', 'RANDOM'],
    scene: ['loading', 'title', 'board', 'battle', 'result'],
    kind: ['image', 'text'],
    visual: ['order', 'cards', 'intents', 'serve']
};
const TYPE_ENUMS: Array<[RegExp, string[]]> = [
    [/\.effects\.\d+\.type$/, ['DAMAGE', 'BLOCK', 'HEAL', 'BUFF_NEXT_ATTACK_MULTIPLIER', 'DRAW']],
    [/\.intentLoop\.\d+\.type$/, ['ATTACK', 'HEAVY_ATTACK', 'BLOCK']],
    [/\.unlockRule\.type$/, ['NONE', 'PREVIOUS_TASK', 'TASKS_COMPLETED']]
];

/** Parts that may be absent: offered as "add" buttons where they belong. */
const OPTIONAL: Array<[RegExp, Record<string, Json>]> = [
    [/^tasks\.\d+$/, {
        stageOverride: { bgKey: '', ambientFx: 'none', bgmKey: '', bgStageTop: '#2A2436', bgStageBottom: '#3B3350', bgFloor: '#4A3B32' },
        mapOverride: { door: '', floor: '', stairs: '', lampOn: '', lampOff: '' }
    }],
    [/\.stageOverride$/, { bgKey: '', ambientFx: 'none', bgmKey: '', bgStageTop: '#2A2436', bgStageBottom: '#3B3350', bgFloor: '#4A3B32' }],
    [/\.mapOverride$/, { door: '', floor: '', stairs: '', lampOn: '', lampOff: '' }],
    [/\.unlockRule$/, { minCompletedCount: 1, requiredTaskIds: [] }],
    [/^ui\.components\.\w+Button$/, { readyBgTint: '#FFFFFF' }]
];

const DECORATION = {
    id: 'hiasan', scene: 'title', kind: 'text', textureKey: '', text: 'Teks baru', x: 360, y: 300,
    scale: 1, angle: 0, alpha: 1, depth: 8, fontSize: 32, color: '#FFFFFF', tint: ''
};

/** What "add" creates in a list that is still empty. */
const SEEDS: Array<[RegExp, Json]> = [
    [/^ui\.decorations$/, DECORATION],
    [/\.lamps$/, { x: 40, y: 16 }],
    [/\.quotes$/, 'Kalimat baru'],
    [/\.beats$/, { clip: '', caption: 'Kalimat baru', sfx: '', ms: 800 }],
    [/\.(propKeys|places)$/, ''],
    [/\.microGuide$/, { step: '1', label: 'Langkah baru' }],
    [/\.requiredTaskIds$/, ''],
    [/\.startingDeck$/, '']
];

/** Lists the game cannot run without keep at least one entry. */
const KEEP_ONE = /^(cards|enemies|tasks|receiptRanks|hero\.startingDeck)$|\.(waves|intentLoop|slides|layers)$/;
/** Maps whose keys are free: entries can be added and removed. */
const RECORDS = /^(assets\.images|assets\.audio|assets\.music|assets\.spritesheets|ui\.slots|assets\.spritesheets\.\w+\.animations)$/;

const itemLabel = (value: Json, index: number): string => {
    if (isObj(value)) {
        const name = value.menuName ?? value.name ?? value.label ?? value.title ?? value.id ?? value.type ?? value.enemyId;
        return `${index + 1}. ${name ?? ''}`;
    }
    return `#${index + 1}`;
};

function assetKeys(cfg: GameConfig, audio: boolean): string[] {
    return audio
        ? [...Object.keys(cfg.assets.music), ...Object.keys(cfg.assets.audio)]
        : [...new Set([...Object.keys(cfg.assets.images), ...Object.keys(cfg.assets.spritesheets)])];
}

/** Text fields that point at another component get a suggestion list. */
function suggestions(path: Path): string | null {
    const key = String(path[path.length - 1]);
    const joined = path.join('.');
    if (key === 'clip') return 'ins-clips';
    if (/Bgm$|SfxKey$|^bgmKey$|^sfx$/.test(key)) return 'ins-audio';
    if (/enemyId$/.test(joined)) return 'ins-enemies';
    if (/startingDeck\.\d+$/.test(joined)) return 'ins-cards';
    if (/requiredTaskIds\.\d+$/.test(joined)) return 'ins-tasks';
    if (/Key$|Bg$|Logo$|propKeys\.|music\.\w+\.places\.|^ui\.(icons|vfx)\.|stageMap\.assets\.|mapOverride\./.test(joined)) return 'ins-images';
    return null;
}

function buildDatalists(cfg: GameConfig): HTMLElement {
    const box = el('div');
    const list = (id: string, values: string[]) => {
        const node = el('datalist');
        node.id = id;
        values.forEach((v) => {
            const option = el('option');
            option.value = v;
            node.appendChild(option);
        });
        box.appendChild(node);
    };
    list('ins-images', assetKeys(cfg, false));
    list('ins-audio', assetKeys(cfg, true));
    list('ins-enemies', cfg.enemies.map((e) => e.id));
    list('ins-cards', cfg.cards.map((c) => c.id));
    list('ins-tasks', cfg.tasks.map((t) => t.id));
    list('ins-clips', Object.keys(cfg.assets.spritesheets[cfg.ui.loadingStory.sheetKey]?.animations ?? {}));
    return box;
}

function setValue(host: InspectorHost, path: Path, value: Json): void {
    host.commit((draft) => {
        parentOf(draft, host.cfg, path)[path[path.length - 1] as string] = value;
    });
}

/** Structural change to the array or record at `path`. */
function editNode(host: InspectorHost, path: Path, change: (node: Json) => void): void {
    host.commit((draft) => {
        const parent = parentOf(draft, host.cfg, path) as Record<string | number, unknown>;
        const key = path[path.length - 1];
        const model = read(host.cfg, path);
        const current = parent[key];
        const usable = Array.isArray(model)
            ? Array.isArray(current) && current.length === model.length
            : isObj(current);
        if (!usable) parent[key] = clone(model) ?? [];
        change(parent[key]);
    });
    host.rerender();
}

function leafControl(host: InspectorHost, path: Path, value: Json): HTMLElement {
    const joined = path.join('.');
    const key = String(path[path.length - 1]);
    const options = TYPE_ENUMS.find(([re]) => re.test(joined))?.[1] ?? (typeof value === 'string' ? ENUMS[key] : undefined);

    if (typeof value === 'boolean') {
        const input = el('input');
        input.type = 'checkbox';
        input.checked = value;
        input.addEventListener('change', () => setValue(host, path, input.checked));
        return input;
    }
    if (options) {
        const select = el('select', 'field-select');
        for (const opt of new Set([...options, String(value)])) {
            const node = el('option', undefined, opt);
            node.value = opt;
            node.selected = opt === value;
            select.appendChild(node);
        }
        select.addEventListener('change', () => setValue(host, path, select.value));
        return select;
    }
    const input = el('input', 'field-input mono-input');
    if (typeof value === 'number') {
        input.type = 'number';
        input.step = 'any';
        input.value = String(value);
        input.addEventListener('change', () => {
            const next = Number(input.value);
            if (input.value !== '' && Number.isFinite(next)) setValue(host, path, next);
        });
        return input;
    }
    input.type = 'text';
    input.value = String(value ?? '');
    const list = suggestions(path);
    if (list) input.setAttribute('list', list);
    input.addEventListener('change', () => setValue(host, path, input.value));
    if (!/^#[0-9a-f]{6}$/i.test(input.value)) return input;
    const wrap = el('span', 'ins-color');
    const picker = el('input', 'color-input');
    picker.type = 'color';
    picker.value = input.value;
    picker.addEventListener('change', () => {
        input.value = picker.value.toUpperCase();
        setValue(host, path, input.value);
    });
    wrap.append(picker, input);
    return wrap;
}

function smallButton(text: string, title: string, disabled: boolean, onClick: () => void): HTMLButtonElement {
    const btn = el('button', 'icon-action-btn ins-mini', text);
    btn.type = 'button';
    btn.title = title;
    btn.disabled = disabled;
    btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        onClick();
    });
    return btn;
}

/** Move, duplicate and remove buttons for an entry of a list or a free-key map. */
function entryTools(host: InspectorHost, path: Path): HTMLElement[] {
    const parentPath = path.slice(0, -1);
    const parent = read(host.cfg, parentPath);
    const key = path[path.length - 1];
    const joined = parentPath.join('.');
    if (Array.isArray(parent)) {
        const i = key as number;
        const move = (to: number) =>
            editNode(host, parentPath, (node) => {
                const list = node as Json[];
                list.splice(to, 0, ...list.splice(i, 1));
            });
        return [
            smallButton('↑', 'Naikkan', i === 0, () => move(i - 1)),
            smallButton('↓', 'Turunkan', i === parent.length - 1, () => move(i + 1)),
            smallButton('Salin', 'Gandakan', false, () =>
                editNode(host, parentPath, (node) => {
                    const list = node as Json[];
                    const copy = clone(list[i]);
                    if (isObj(copy) && typeof copy.id === 'string') copy.id = `${copy.id}_${Date.now().toString(36)}`;
                    list.splice(i + 1, 0, copy);
                })
            ),
            smallButton('Hapus', 'Lepas komponen ini', parent.length <= 1 && KEEP_ONE.test(joined), () =>
                editNode(host, parentPath, (node) => void (node as Json[]).splice(i, 1))
            )
        ];
    }
    const optional = OPTIONAL.some(([re, extra]) => re.test(joined) && String(key) in extra);
    if (RECORDS.test(joined) || optional) {
        return [
            smallButton('Hapus', 'Lepas komponen ini', false, () =>
                editNode(host, parentPath, (node) => void delete (node as Record<string, Json>)[key as string])
            )
        ];
    }
    return [];
}

function addTools(host: InspectorHost, path: Path, value: Json): HTMLElement | null {
    const joined = path.join('.');
    const bar = el('div', 'ins-adds');
    if (Array.isArray(value)) {
        const seed = value.length > 0 ? value[value.length - 1] : SEEDS.find(([re]) => re.test(joined))?.[1];
        if (seed === undefined) return null;
        bar.appendChild(
            createAddRowButton('Tambah', () =>
                editNode(host, path, (node) => {
                    const item = clone(seed);
                    if (isObj(item) && typeof item.id === 'string') item.id = `${item.id}_${Date.now().toString(36)}`;
                    (node as Json[]).push(item);
                })
            )
        );
        return bar;
    }
    const present = value as Record<string, Json>;
    if (RECORDS.test(joined)) {
        const name = el('input', 'field-input mono-input');
        name.placeholder = joined === 'ui.slots' ? 'id komponen' : 'nama kunci baru';
        bar.append(
            name,
            createAddRowButton('Tambah', () => {
                const key = name.value.trim();
                if (!key || key in present || ['__proto__', 'constructor', 'prototype'].includes(key)) return;
                const sample = Object.values(present)[0];
                const blank =
                    joined === 'ui.slots'
                        ? { visible: true, x: 0, y: 0, scale: 1 }
                        : typeof sample === 'string' || sample === undefined ? '' : clone(sample);
                editNode(host, path, (node) => void ((node as Record<string, Json>)[key] = blank));
            })
        );
    }
    for (const [re, extra] of OPTIONAL) {
        if (!re.test(joined)) continue;
        for (const [key, blank] of Object.entries(extra)) {
            if (present[key] !== undefined) continue;
            bar.appendChild(
                createAddRowButton(`Pasang ${key}`, () =>
                    editNode(host, path, (node) => void ((node as Record<string, Json>)[key] = clone(blank)))
                )
            );
        }
    }
    return bar.childElementCount > 0 ? bar : null;
}

function renderRow(host: InspectorHost, path: Path, value: Json, label: string): HTMLElement {
    const row = el('div', 'ins-row');
    const name = el('span', 'ins-key', label);
    name.title = path.join('.');
    row.append(name, leafControl(host, path, value), ...entryTools(host, path));
    return row;
}

/** One collapsible branch. Children are built only when opened, so large configs stay quick. */
function renderNode(host: InspectorHost, path: Path, value: Json, label: string): HTMLElement {
    if (!isObj(value) && !Array.isArray(value)) return renderRow(host, path, value, label);
    const joined = path.join('.');
    const details = el('details', 'ins-node');
    const summary = el('summary', 'ins-summary');
    const count = Array.isArray(value) ? value.length : Object.keys(value).length;
    summary.append(el('span', 'ins-key', label), el('span', 'ins-count', String(count)), ...entryTools(host, path));
    details.appendChild(summary);
    const fill = () => {
        if (details.childElementCount > 1) return;
        const body = el('div', 'ins-body');
        const entries: Array<[string | number, Json]> = Array.isArray(value)
            ? value.map((v, i) => [i, v])
            : Object.entries(value).filter(([, v]) => v !== undefined);
        for (const [key, child] of entries) {
            const childLabel = Array.isArray(value) ? itemLabel(child, key as number) : (LABELS[key as string] ?? String(key));
            body.appendChild(renderNode(host, [...path, key], child, childLabel));
        }
        const adds = addTools(host, path, value);
        if (adds) body.appendChild(adds);
        details.appendChild(body);
    };
    if (host.state.open.has(joined)) {
        details.open = true;
        fill();
    }
    details.addEventListener('toggle', () => {
        if (details.open) {
            host.state.open.add(joined);
            fill();
        } else {
            host.state.open.delete(joined);
        }
    });
    return details;
}

function collectLeaves(value: Json, path: Path, needle: string, out: Array<[Path, Json]>): void {
    if (out.length >= 150) return;
    if (isObj(value) || Array.isArray(value)) {
        for (const [key, child] of Object.entries(value)) {
            collectLeaves(child, [...path, Array.isArray(value) ? Number(key) : key], needle, out);
        }
    } else if (value !== undefined && `${path.join('.')} ${String(value)}`.toLowerCase().includes(needle)) {
        out.push([path, value]);
    }
}

function renderTree(host: InspectorHost, pane: HTMLElement): void {
    const search = el('input', 'field-input ins-search');
    search.type = 'search';
    search.placeholder = 'Cari komponen, mis. "heroScale", "map_door", "MULAI"…';
    search.value = host.state.search;
    const results = el('div', 'ins-tree');
    const fill = () => {
        results.innerHTML = '';
        const needle = host.state.search.trim().toLowerCase();
        if (needle) {
            const found: Array<[Path, Json]> = [];
            collectLeaves(host.cfg, [], needle, found);
            found.forEach(([path, value]) => results.appendChild(renderRow(host, path, value, path.join('.'))));
            if (found.length === 0) results.appendChild(el('p', 'field-hint', 'Tidak ada komponen yang cocok.'));
            return;
        }
        for (const [key, value] of Object.entries(host.cfg)) {
            results.appendChild(renderNode(host, [key], value, LABELS[key] ?? key));
        }
    };
    search.addEventListener('input', () => {
        host.state.search = search.value;
        fill();
    });
    fill();
    pane.append(search, results);
}

const SCENE_NAMES: Record<SlotScene, string> = { loading: 'Loading', title: 'Judul', board: 'Peta Level', battle: 'Pertarungan', result: 'Struk' };

/** Position, size and on/off switch of one component. */
function buildSlotCard(host: InspectorHost, slot: SlotDef, title: string): HTMLElement {
    const current = host.cfg.ui.slots[slot.id] ?? { visible: true, x: 0, y: 0, scale: 1 };
    const changed = Boolean(host.cfg.ui.slots[slot.id]);
    const set = (patch: Partial<typeof current>) =>
        host.commit((draft) => {
            const parent = parentOf(draft, host.cfg, ['ui', 'slots', slot.id]);
            parent[slot.id] = { ...current, ...(isObj(parent[slot.id]) ? (parent[slot.id] as object) : {}), ...patch };
        });
    const reset = createDangerButton('Kembalikan', () => {
        editNode(host, ['ui', 'slots'], (node) => void delete (node as Record<string, Json>)[slot.id]);
    });
    const card = createGroupCard(title, changed ? reset : undefined);
    const grid = el('div', 'form-grid');
    grid.append(
        createNumberStepperField('Geser X', current.x, -720, 720, 4, (x) => set({ x })),
        createNumberStepperField('Geser Y', current.y, -1280, 1280, 4, (y) => set({ y })),
        createNumberStepperField('Ukuran (×)', current.scale, 0.3, 3, 0.05, (v) => set({ scale: Number(v.toFixed(2)) }))
    );
    if (slot.required) grid.appendChild(el('span', 'field-hint', 'Wajib ada supaya game bisa dimainkan: hanya bisa dipindah.'));
    else grid.appendChild(createToggleSwitchField('Dipasang', current.visible, (visible) => set({ visible })));
    card.appendChild(grid);
    return card;
}

function renderLayout(host: InspectorHost, pane: HTMLElement): void {
    const bar = el('div', 'sub-switch-bar');
    (Object.keys(SCENE_NAMES) as SlotScene[]).forEach((scene) => {
        const btn = el('button', `sub-switch-btn${host.state.slotScene === scene ? ' active' : ''}`, SCENE_NAMES[scene]);
        btn.type = 'button';
        btn.addEventListener('click', () => {
            host.state.slotScene = scene;
            host.rerender();
            host.jump(SLOT_SCENE_KEYS[scene]);
        });
        bar.appendChild(btn);
    });
    pane.appendChild(bar);

    const scene = host.state.slotScene;
    COMPONENT_SLOTS.filter((s) => s.scene === scene).forEach((slot) => pane.appendChild(buildSlotCard(host, slot, slot.label)));

    const decorations = createGroupCard('Hiasan Bebas di Layar Ini');
    host.cfg.ui.decorations.forEach((deco, i) => {
        if (deco.scene !== scene) return;
        decorations.appendChild(renderNode(host, ['ui', 'decorations', i], deco, itemLabel(deco, i)));
    });
    const add = (kind: 'text' | 'image') =>
        editNode(host, ['ui', 'decorations'], (node) => {
            (node as Json[]).push({
                ...DECORATION, id: `hiasan_${Date.now().toString(36)}`, scene, kind,
                textureKey: kind === 'image' ? host.cfg.ui.icons.starFilled : ''
            });
        });
    decorations.append(createAddRowButton('Tambah Teks', () => add('text')), createAddRowButton('Tambah Gambar', () => add('image')));
    pane.appendChild(decorations);
}

function renderCheck(host: InspectorHost, pane: HTMLElement): void {
    const issues = auditConfig(host.root, host.cfg);
    const card = createGroupCard(issues.length === 0 ? 'Semua komponen tersambung dengan benar' : `${issues.length} hal perlu dilihat`);
    for (const issue of issues.slice(0, 200)) {
        card.appendChild(el('p', `ins-issue ${issue.level}`, issue.message));
    }
    pane.appendChild(card);
}

export function renderComponentInspector(host: InspectorHost, pane: HTMLElement): void {
    const bar = el('div', 'sub-switch-bar');
    const tabs: Array<[ComponentsTab, string]> = [
        ['tree', 'Semua Komponen'],
        ['layout', 'Susunan Layar'],
        ['check', `Periksa (${auditConfig(host.root, host.cfg).length})`]
    ];
    tabs.forEach(([id, label]) => {
        const btn = el('button', `sub-switch-btn${host.state.tab === id ? ' active' : ''}`, label);
        btn.type = 'button';
        btn.addEventListener('click', () => {
            host.state.tab = id;
            host.rerender();
        });
        bar.appendChild(btn);
    });
    pane.append(bar, buildDatalists(host.cfg));
    if (host.state.tab === 'tree') renderTree(host, pane);
    else if (host.state.tab === 'layout') renderLayout(host, pane);
    else renderCheck(host, pane);
}

/** Everything about one component pressed in the preview, and nothing else. */
export function renderFocusedComponent(host: InspectorHost, pane: HTMLElement, fields: ConfigField[], slot?: SlotDef): void {
    pane.appendChild(buildDatalists(host.cfg));
    const shown = fields
        .map(([path, label]) => ({ path: path.split('.').map((k) => (/^\d+$/.test(k) ? Number(k) : k)), label }))
        .filter(({ path }) => read(host.cfg, path) !== undefined);
    if (shown.length > 0) {
        const card = createGroupCard('Isi & Tampilan');
        const tree = el('div', 'ins-tree');
        shown.forEach(({ path, label }, i) => {
            const value = read(host.cfg, path);
            // A single group needs no extra click to open
            if (i === 0 && (isObj(value) || Array.isArray(value))) host.state.open.add(path.join('.'));
            const row = renderNode(host, path, value, label);
            const list = typeof value === 'string' && value ? suggestions(path) : null;
            if (list === 'ins-images') {
                row.prepend(createTextureCanvas(value as string, 40));
                row.appendChild(smallButton('Ganti Gambar', 'Unggah gambar baru', false, () => host.replaceImage(value as string)));
            } else if (list === 'ins-audio') {
                row.appendChild(smallButton('Dengarkan', 'Putar', false, () => host.listen(value as string)));
            }
            tree.appendChild(row);
        });
        card.appendChild(tree);
        pane.appendChild(card);
    }
    if (slot) pane.appendChild(buildSlotCard(host, slot, 'Posisi & Ukuran'));
}
