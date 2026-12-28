import type { StudioSceneTarget } from '../types/game';

export type SlotScene = 'title' | 'board' | 'battle' | 'result';

export interface SlotDef {
    id: string;
    scene: SlotScene;
    label: string;
    /** The game cannot be played or understood without it, so it can be moved but never removed. */
    required?: boolean;
}

/** Every on-screen component that `ui.slots` can move, resize or remove. */
export const COMPONENT_SLOTS: SlotDef[] = [
    { id: 'title.logo', scene: 'title', label: 'Lambang Brand' },
    { id: 'title.name', scene: 'title', label: 'Judul & Nama Brand' },
    { id: 'title.gate', scene: 'title', label: 'Gerbang' },
    { id: 'title.mascot', scene: 'title', label: 'Maskot & Balon Kata' },
    { id: 'title.featured', scene: 'title', label: 'Panel Buruan Hari Ini' },
    { id: 'title.start', scene: 'title', label: 'Tombol Mulai', required: true },
    { id: 'title.guide', scene: 'title', label: 'Tombol Panduan' },
    { id: 'title.sound', scene: 'title', label: 'Tombol Suara' },
    { id: 'title.hostActions', scene: 'title', label: 'Tombol Platform' },
    { id: 'board.back', scene: 'board', label: 'Tombol Kembali' },
    { id: 'board.heading', scene: 'board', label: 'Judul & Progres' },
    { id: 'board.sound', scene: 'board', label: 'Tombol Suara' },
    { id: 'board.panel', scene: 'board', label: 'Panel Level Terpilih', required: true },
    { id: 'battle.back', scene: 'battle', label: 'Tombol Kembali' },
    { id: 'battle.menu', scene: 'battle', label: 'Nama Menu' },
    { id: 'battle.sound', scene: 'battle', label: 'Tombol Suara' },
    { id: 'battle.heroStatus', scene: 'battle', label: 'Nama & Nyawa Hero', required: true },
    { id: 'battle.enemyStatus', scene: 'battle', label: 'Nama & Nyawa Musuh', required: true },
    { id: 'battle.intent', scene: 'battle', label: 'Niat Musuh', required: true },
    { id: 'battle.energy', scene: 'battle', label: 'Energi', required: true },
    { id: 'battle.endTurn', scene: 'battle', label: 'Tombol Akhiri Giliran', required: true },
    { id: 'battle.coach', scene: 'battle', label: 'Petunjuk Giliran Pertama' },
    { id: 'result.brand', scene: 'result', label: 'Brand & Judul Struk' },
    { id: 'result.showcase', scene: 'result', label: 'Gambar Produk' },
    { id: 'result.progress', scene: 'result', label: 'Lencana Progres' },
    { id: 'result.stamp', scene: 'result', label: 'Stempel' },
    { id: 'result.headline', scene: 'result', label: 'Judul Hasil' },
    { id: 'result.rank', scene: 'result', label: 'Predikat & Komentar' },
    { id: 'result.record', scene: 'result', label: 'Tanda Rekor Baru' },
    { id: 'result.primary', scene: 'result', label: 'Tombol Utama', required: true },
    { id: 'result.secondary', scene: 'result', label: 'Tombol Kedua' },
    { id: 'result.footer', scene: 'result', label: 'Teks Kaki' },
    { id: 'result.hostActions', scene: 'result', label: 'Tombol Platform' }
];

export const SLOT_SCENE_KEYS: Record<SlotScene, StudioSceneTarget> = {
    title: 'TitleScene',
    board: 'OrderBoardScene',
    battle: 'BattleScene',
    result: 'ResultScene'
};
