import type { StudioSceneTarget } from '../types/game';

export type SlotScene = 'loading' | 'title' | 'board' | 'battle' | 'result';

/** A config path and how to call it in the Studio. */
export type ConfigField = [path: string, label: string];

export interface SlotDef {
    id: string;
    scene: SlotScene;
    label: string;
    /** The game cannot be played or understood without it, so it can be moved but never removed. */
    required?: boolean;
    /** Config that shapes this component, shown when it is pressed in the Studio preview. */
    fields?: ConfigField[];
}

/** Every on-screen component that `ui.slots` can move, resize or remove. */
export const COMPONENT_SLOTS: SlotDef[] = [
    { id: 'loading.title', scene: 'loading', label: 'Judul Game',
        fields: [['meta.gameTitle', 'Judul game']]
    },
    { id: 'loading.hero', scene: 'loading', label: 'Barista yang Jatuh',
        fields: [['ui.loadingStory.beats', 'Adegan (gerakan, kalimat, suara, lama)'], ['ui.loadingStory.sheetKey', 'Gambar barista'], ['ui.loadingStory.propKeys', 'Benda yang ikut jatuh']]
    },
    { id: 'loading.caption', scene: 'loading', label: 'Kalimat Cerita',
        fields: [['ui.loadingStory.beats', 'Adegan & kalimat']]
    },
    { id: 'loading.progress', scene: 'loading', label: 'Bar Progres',
        fields: [['theme.palette.accent', 'Warna terisi'], ['theme.palette.bgStage', 'Warna kosong']]
    },
    { id: 'loading.skip', scene: 'loading', label: 'Teks Lewati',
        fields: [['ui.loadingStory.skipHint', 'Teks'], ['ui.loadingStory.skippable', 'Boleh dilewati']]
    },
    { id: 'title.logo', scene: 'title', label: 'Lambang Brand',
        fields: [['ui.sceneAssets.titleLogo', 'Gambar lambang']]
    },
    { id: 'title.name', scene: 'title', label: 'Judul & Nama Brand',
        fields: [['meta.gameTitle', 'Judul game'], ['meta.brandName', 'Nama brand']]
    },
    { id: 'title.gate', scene: 'title', label: 'Gerbang',
        fields: [['ui.layout.title.portalSheetKey', 'Gambar gerbang'], ['ui.layout.title.portalGlowColor', 'Warna cahaya'], ['ui.layout.title.showPortalRing', 'Tampilkan gerbang'], ['ui.layout.title.sparkleCount', 'Jumlah kilau'], ['ui.layout.title.showPortalHint', 'Tampilkan petunjuk'], ['ui.copy.portalTapHint', 'Teks petunjuk']]
    },
    { id: 'title.mascot', scene: 'title', label: 'Maskot & Balon Kata',
        fields: [['ui.layout.title.mascot', 'Maskot & kalimatnya'], ['hero.portraitKey', 'Gambar maskot']]
    },
    { id: 'title.featured', scene: 'title', label: 'Panel Buruan Hari Ini',
        fields: [['ui.copy.featuredLabel', 'Judul panel'], ['ui.layout.title.showFeaturedMenu', 'Tampilkan panel']]
    },
    { id: 'title.start', scene: 'title', label: 'Tombol Mulai', required: true,
        fields: [['ui.copy.startButton', 'Teks tombol'], ['ui.components.primaryButton', 'Tampilan tombol']]
    },
    { id: 'title.guide', scene: 'title', label: 'Tombol Panduan',
        fields: [['ui.copy.tutorialButton', 'Teks tombol'], ['ui.layout.title.showGuideAsIcon', 'Tampil sebagai ikon'], ['ui.copy.tutorialUi', 'Isi panduan']]
    },
    { id: 'title.install', scene: 'title', label: 'Tombol Pasang Aplikasi',
        fields: [['ui.icons.install', 'Ikon'], ['ui.copy.installTitle', 'Judul petunjuk iPhone'], ['ui.copy.installBody', 'Isi petunjuk iPhone']]
    },
    { id: 'title.sound', scene: 'title', label: 'Tombol Suara',
        fields: [['ui.icons.soundOn', 'Ikon suara aktif'], ['ui.icons.soundOff', 'Ikon suara mati'], ['audioSettings', 'Pengaturan suara']]
    },
    { id: 'title.hostActions', scene: 'title', label: 'Tombol Platform',
        fields: [['ui.hostActions', 'Tombol platform']]
    },
    { id: 'board.back', scene: 'board', label: 'Tombol Kembali',
        fields: [['ui.icons.back', 'Ikon'], ['ui.copy.backToTitleButton', 'Teks']]
    },
    { id: 'board.heading', scene: 'board', label: 'Judul & Progres',
        fields: [['ui.copy.taskBoardTitle', 'Judul'], ['ui.copy.taskProgressFormat', 'Format progres']]
    },
    { id: 'board.sound', scene: 'board', label: 'Tombol Suara',
        fields: [['ui.icons.soundOn', 'Ikon suara aktif'], ['ui.icons.soundOff', 'Ikon suara mati'], ['audioSettings', 'Pengaturan suara']]
    },
    { id: 'board.panel', scene: 'board', label: 'Panel Level Terpilih', required: true,
        fields: [['ui.copy.taskCtaPlay', 'Tombol masuk'], ['ui.copy.taskCtaReplay', 'Tombol main lagi'], ['ui.copy.taskCtaLocked', 'Tombol terkunci'], ['ui.copy.taskEnemyFormat', 'Teks lawan'], ['ui.copy.bestScoreFormat', 'Teks skor terbaik'], ['ui.components.panel', 'Tampilan panel']]
    },
    { id: 'battle.back', scene: 'battle', label: 'Tombol Kembali',
        fields: [['ui.icons.back', 'Ikon'], ['ui.copy.exitConfirmTitle', 'Judul konfirmasi keluar'], ['ui.copy.exitConfirmBody', 'Isi konfirmasi'], ['ui.copy.exitConfirmYes', 'Tombol keluar'], ['ui.copy.exitConfirmNo', 'Tombol lanjut']]
    },
    { id: 'battle.menu', scene: 'battle', label: 'Nama Menu',
        fields: [['ui.copy.battleTargetFormat', 'Format nama menu'], ['ui.copy.waveFormat', 'Format ronde']]
    },
    { id: 'battle.sound', scene: 'battle', label: 'Tombol Suara',
        fields: [['ui.icons.soundOn', 'Ikon suara aktif'], ['ui.icons.soundOff', 'Ikon suara mati'], ['audioSettings', 'Pengaturan suara']]
    },
    { id: 'battle.heroStatus', scene: 'battle', label: 'Nama & Nyawa Hero', required: true,
        fields: [['hero.name', 'Nama hero'], ['hero.maxHp', 'Nyawa hero'], ['ui.copy.hpPrefix', 'Awalan angka nyawa'], ['theme.palette.hpBarHero', 'Warna bar nyawa']]
    },
    { id: 'battle.enemyStatus', scene: 'battle', label: 'Nama & Nyawa Musuh', required: true,
        fields: [['ui.copy.hpPrefix', 'Awalan angka nyawa'], ['theme.palette.hpBarEnemy', 'Warna bar nyawa']]
    },
    { id: 'battle.intent', scene: 'battle', label: 'Niat Musuh', required: true,
        fields: [['ui.icons.intentAttack', 'Ikon serang'], ['ui.icons.intentHeavy', 'Ikon serangan berat'], ['ui.icons.intentBlock', 'Ikon bertahan'], ['ui.copy.intentShortTags', 'Teks singkat'], ['ui.copy.intentTooltips', 'Penjelasan']]
    },
    { id: 'battle.energy', scene: 'battle', label: 'Energi', required: true,
        fields: [['ui.icons.energy', 'Ikon energi'], ['ui.icons.energyEmpty', 'Ikon energi kosong'], ['rules.maxEnergyPerTurn', 'Energi per giliran'], ['ui.copy.energyValueFormat', 'Format angka']]
    },
    { id: 'battle.endTurn', scene: 'battle', label: 'Tombol Akhiri Giliran', required: true,
        fields: [['ui.copy.endTurnButton', 'Teks tombol'], ['ui.copy.endTurnConfirmLabel', 'Teks konfirmasi'], ['ui.copy.enemyTurnLockLabel', 'Teks saat musuh bergerak'], ['ui.layout.battle.autoEndTurn', 'Berakhir otomatis'], ['ui.components.endTurnButton', 'Tampilan tombol']]
    },
    { id: 'battle.coach', scene: 'battle', label: 'Petunjuk Giliran Pertama',
        fields: [['ui.copy.coachTurn1CardHint', 'Petunjuk kartu'], ['ui.copy.coachTurn1EndHint', 'Petunjuk akhir giliran'], ['ui.layout.battle.showCoachBanner', 'Tampilkan petunjuk']]
    },
    { id: 'result.brand', scene: 'result', label: 'Brand & Judul Struk',
        fields: [['meta.brandName', 'Nama brand'], ['ui.copy.receiptHeader', 'Judul struk']]
    },
    { id: 'result.showcase', scene: 'result', label: 'Gambar Produk' },
    { id: 'result.progress', scene: 'result', label: 'Lencana Progres',
        fields: [['ui.copy.taskProgressFormat', 'Format progres']]
    },
    { id: 'result.stamp', scene: 'result', label: 'Stempel',
        fields: [['ui.copy.receiptStampVictory', 'Stempel menang'], ['ui.copy.receiptStampDefeat', 'Stempel kalah']]
    },
    { id: 'result.headline', scene: 'result', label: 'Judul Hasil',
        fields: [['ui.copy.victoryTitle', 'Judul menang'], ['ui.copy.defeatTitle', 'Judul kalah']]
    },
    { id: 'result.rank', scene: 'result', label: 'Predikat & Komentar',
        fields: [['receiptRanks', 'Predikat menang'], ['defeatRank', 'Predikat kalah'], ['ui.copy.defeatTip', 'Saran saat kalah'], ['ui.copy.receiptLabels', 'Teks rincian']]
    },
    { id: 'result.record', scene: 'result', label: 'Tanda Rekor Baru',
        fields: [['ui.copy.newRecordLabel', 'Teks rekor']]
    },
    { id: 'result.primary', scene: 'result', label: 'Tombol Utama', required: true,
        fields: [['ui.copy.nextOrderDirectButton', 'Teks lanjut'], ['ui.copy.retryButton', 'Teks coba lagi'], ['ui.components.primaryButton', 'Tampilan tombol']]
    },
    { id: 'result.secondary', scene: 'result', label: 'Tombol Kedua',
        fields: [['ui.copy.backToBoardButton', 'Teks kembali'], ['ui.copy.nextTaskButton', 'Teks pilih lain'], ['ui.components.secondaryButton', 'Tampilan tombol']]
    },
    { id: 'result.footer', scene: 'result', label: 'Teks Kaki',
        fields: [['ui.copy.receiptFooter', 'Teks kaki']]
    },
    { id: 'result.hostActions', scene: 'result', label: 'Tombol Platform',
        fields: [['ui.hostActions', 'Tombol platform']]
    }
];

export const SLOT_SCENE_KEYS: Record<SlotScene, StudioSceneTarget> = {
    loading: 'LoadingStoryScene',
    title: 'TitleScene',
    board: 'OrderBoardScene',
    battle: 'BattleScene',
    result: 'ResultScene'
};

/** What the Studio offers when the backdrop of a screen is pressed. */
export const SCENE_FIELDS: Record<SlotScene, ConfigField[]> = {
    loading: [
        ['ui.loadingStory', 'Cerita loading'],
        ['ui.loadingStory.backdropKey', 'Latar']
    ],
    title: [
        ['ui.sceneAssets.titleBg', 'Latar'],
        ['ui.sceneAssets.titleBgm', 'Musik'],
        ['ui.layout.title', 'Tata letak']
    ],
    board: [
        ['ui.sceneAssets.boardBg', 'Latar'],
        ['ui.sceneAssets.boardBgm', 'Musik'],
        ['ui.stageMap', 'Peta tangga'],
        ['ui.layout.orderBoard', 'Tata letak']
    ],
    battle: [
        ['ui.sceneAssets.battleBg', 'Latar cadangan'],
        ['ui.sceneAssets.battleBgm', 'Musik cadangan'],
        ['audioSettings.heat', 'Seberapa cepat musik memanas'],
        ['ui.layout.battle', 'Tata letak']
    ],
    result: [
        ['ui.sceneAssets.resultBgm', 'Musik'],
        ['ui.components.receiptPaper', 'Kertas struk']
    ]
};
