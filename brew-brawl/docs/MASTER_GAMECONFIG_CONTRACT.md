# Master GameConfig Data Contract (`gameconfig/masterconfig.json`)

> **Status**: Kontrak Data v1.4.0 (`schemaVersion: "1.1.0"` — 3-Second Casual UX Flags, Apple HIG Contrast Palette, 90s Pacing Defaults, Fredoka+Nunito Typography, Prod-Safe Studio Gating & Rich Telemetry Output)  
> **Scope**: Pure Game Engine (Input–Output Only — tanpa currency, wallet, IAP, atau business backend)  
> **Target Engine**: Phaser `4.0.0` ("Caladan") + TypeScript + Vite  

Dokumen ini menjadi kontrak data tunggal (*Single Source of Truth*) agar engine game **100% agnostik**. Seluruh palet warna, tipografi, tombol, 9-slice, ikon, gambar, musik/SFX, teks UI, parameter game feel, hero, kartu, monster, formula skor, switcher mode demo/prod, hingga penambahan level/wave disatukan ke dalam satu berkas [masterconfig.json](../gameconfig/masterconfig.json) tanpa mengubah kode di `src/`.

---

## 1. Arsitektur Input–Output Engine (Pure Game)

```mermaid
flowchart LR
    IN["Input: gameconfig/masterconfig.json\n(atau ?configUrl= / Live JSON Editor)"] --> ENGINE["Agnostic Phaser 4 Engine\n(ConfigLoader -> BattleEngine -> Scenes)"]
    ENGINE --> FALLBACK["Auto-Fallback Renderer & 8-bit Synth\n(Aktif otomatis jika PNG/WAV/TTF belum ada)"]
    ENGINE --> UI["4 Layar WebView 9:16\nTitle -> Dynamic Order Board -> Battle -> Receipt"]
    ENGINE --> OUT["Output: Typed Game Events\n(game:ready, config:swapped, shift:started, turn:ended, shift:completed)"]
```

- **Input**: Satu file master [masterconfig.json](../gameconfig/masterconfig.json) berisi tema UI Cafe (`BREW BRAWL — Kopi Dimensi`) dengan menu & monster gabungan Cafe + Ramen (5 menu & 5 monster), serta mendukung struktur *multi-preset* (`shared` + `presets`) apabila suatu saat dibutuhkan lebih dari satu tema.
- **Output**: Pengalaman bermain lengkap hingga Digital Receipt + *event* gameplay murni (`taskId`, `menuName`, `victory`, `wavesCleared`, `turns`, `score`, `rank`, `completedTaskIds`). Tanpa logic transaksi/currency.

---

## 2. Keputusan Alignment (Terkunci)

1. **Single Master JSON (`masterconfig.json`) — Tema Kafe Bawaan & Preset Agnostik**: Seluruh gim memakai satu berkas [masterconfig.json](../gameconfig/masterconfig.json) (brand bawaan `Dimensi Lain CW COFFE` / fallback netral), berisi 5 menu & 5 lawan berbahasa Indonesia (`Es Kopi Hitam` / `Beruang Sangrai`, `Susu Teh Hijau` / `Lendir Teh`, `Mi Kaldu Gurih` / `Babi Panggang`, `Mi Kecap Laut` / `Gurita Nori`, `Roti Mentega` / `Golem Mentega`) yang dapat dikustomisasi atau ditimpa penuh lewat `?configUrl=`.
2. **Dynamic Order Board & Penambahan Level**: Order Board bersifat dinamis (scrollable + scrollbar untuk N level tak terbatas). Klien dapat menambah task, lawan, dan aset mereka sendiri di JSON, termasuk opsi multi-wave (`waves[]`), syarat buka level (`unlockRule`), modifier level (`modifiers`), serta override stage/biome/musik (`stageOverride` + `ambientFx`).
3. **Mekanik Kartu, Perisai Proaktif & Safety Guard**: Mendukung 5 tipe efek kartu inti (`DAMAGE`, `BLOCK`, `HEAL`, `BUFF_NEXT_ATTACK_MULTIPLIER`, `DRAW`) dan 3 intent lawan inti (`ATTACK`, `HEAVY_ATTACK`, `BLOCK`). Intent `BLOCK` musuh diaktifkan secara proaktif di awal gilirannya (`createWaveState` / `startNextPlayerTurn`), dan serangan pemain memecah `enemyShield` terlebih dahulu sebelum mengurangi HP. Visual hand mendukung mode `fan` (*icon-over-text* + deskripsi via *tap-to-inspect*) dan `grid`, serta dilengkapi konfirmasi 2-tap untuk `AKHIRI GILIRAN` bila masih ada kartu yang bisa dimainkan.
4. **Switcher Dev Workbench vs Production (Prod-Safe Gating)**: Pada mode **Dev (`npm run dev-nolog`)**, Studio aktif otomatis selama `meta.showDemoBar: true` (`?demo=0` menyembunyikannya). Pada build **Produksi (`npm run build-nolog`)**, **Dev Studio & override `localStorage` diblokir otomatis secara default** (`import.meta.env.PROD`) dan hanya dapat dibuka bila `?demo=1` diberikan eksplisit (mis. untuk staging klien). Top Bar Studio dirampingkan menjadi **`Simpan`**, **`Pratinjau HP`**, dan dropdown **`Alat & Ekspor ▾`** (*Output Telemetri IT*, *Edit Data (JSON)*, *Unduh Konfigurasi*, *Kembalikan ke Awal* dengan konfirmasi). Dev Workbench juga menyediakan preset 1-klik (**`Mode Kasual 3 Detik`** vs **`Mode Klasik Lengkap`**) dan *progressive disclosure*.

---

## 3. Struktur Master `masterconfig.json` (`v1.1.0`)

```jsonc
{
  "schemaVersion": "1.1.0",
  "meta": {},          // Identitas brand, judul, tag, locale, showDemoBar
  "render": {},        // Resolusi logis 720x1280, pixelArt, smoothPixelArt, roundPixels
  "theme": {},         // Palet warna lengkap UI/stage/kartu/bar + tipografi
  "assets": {},        // Mapping Logical ID -> gambar, optional spritesheet, audio (efek), music (lagu berlapis), pixelFallbacks
  "audioSettings": {}, // Default enable, volume BGM/SFX, panas musik (heat), preset synth fallback
  "ui": {},            // Komponen 9-slice + state tombol, layout options, seluruh copywriting
  "rules": {},         // Energi, handSize, resetBlockEachTurn, scoring formula, juice FX
  "hero": {},          // Atribut karakter pemain & startingDeck
  "cards": [],         // Katalog kartu aksi (5 tipe efek inti)
  "enemies": [],       // Katalog monster gabungan, drop item, dan intentLoop
  "tasks": [],         // Katalog level dinamis (enemyId atau waves[], unlockRule, stageOverride)
  "receiptRanks": [],  // Predikat hasil menang berdasarkan maxTurns
  "defeatRank": {}     // Predikat & komentar saat gagal
}
```

---

## 4. Spesifikasi Detail Per Blok

### 4.1 `meta` & `render`
```jsonc
"meta": {
  "configId": "brew-brawl-master-v1",
  "version": "1.1.0",
  "locale": "id-ID",
  "brandName": "Dimensi Lain CW COFFE",
  "brandTag": "GIM MINI KAFE",
  "gameTitle": "BREW BRAWL",
  "subtitle": "",
  "showDemoBar": true
},
"render": {
  "style": "pixel",
  "pixelArt": true,
  "smoothPixelArt": false,
  "roundPixels": true,
  "logicalWidth": 720,
  "logicalHeight": 1280,
  "autoFullscreen": true,
  "idleFps": 30,
  "backgroundColor": "#0A0D2C"
}
```
`render.autoFullscreen` menyembunyikan bar browser pada setiap ketukan pemain HP selama bar itu masih terlihat, jadi pemain yang tidak sengaja keluar cukup mengetuk lagi (browser menolak tanpa ketukan). Adegan terakhir cerita pembuka menunggu ketukan itu paling lama 10 detik. Safari iPhone mungkin tidak mendukungnya; di sana game dipasang lewat menu Bagikan. `render.backgroundColor` juga mewarnai bar status. `render.idleFps` (0 sampai 60, bawaan 30) adalah jumlah gambar per detik saat struk sudah diam; sentuhan mengembalikannya ke kecepatan penuh, dan `0` mematikan penghematan ini.

### 4.2 `theme`
Seluruh warna UI, gradient arena (saat background PNG belum tersedia), kartu, HP/Shield bar, dan font:
```jsonc
"theme": {
  "palette": {
    "primary": "#DF6C20",
    "primaryDark": "#A4471E",
    "secondary": "#F4E4C8",
    "accent": "#F2B705",
    "bgDark": "#231917",
    "bgStage": "#3B2823",
    "bgStageTop": "#3B2640",
    "bgStageBottom": "#6D4330",
    "bgFloor": "#2C1B14",
    "panelBg": "#FFF8EC",
    "panelBorder": "#3E2723",
    "ink": "#1E1410",
    "textPrimary": "#2B1B17",
    "textMuted": "#6E5549",
    "textLight": "#FFF8EC",
    "cardAttack": "#C63A2E",
    "cardDefend": "#2B6AA3",
    "cardUtility": "#2E7A56",
    "cardBuff": "#E09619",
    "hpBar": "#C63A2E",
    "hpBarHero": "#4EA862",
    "hpBarEnemy": "#C63A2E",
    "shieldBar": "#2B6AA3",
    "energyOrb": "#F2B705",
    "success": "#4EA862",
    "danger": "#C02E2E",
    "receiptBg": "#FFFDF7",
    "ticketDoneTint": "#E8F5E9",
    "ticketLockedTint": "#D0CBC6"
  },
  "typography": {
    "fontFamily": "Fredoka",
    "fontUrl": "./assets/fonts/Fredoka-Regular.ttf",
    "bodyFontFamily": "Nunito",
    "bodyFontUrl": "./assets/fonts/Nunito-Regular.ttf",
    "fallbackFont": "sans-serif"
  }
}
```

### 4.3 `assets` & `audioSettings`
Setiap key di `assets.images` dan `assets.audio` otomatis jatuh ke **Auto-Fallback Pixel Renderer / 8-bit Synth** jika file belum tersedia di disk.
- Key gambar standar meliputi:
  - Latar & Brand: `brand_logo`, `bg_title`, `bg_board`, `bg_battle`, `bg_battle_meadow`, `bg_battle_forest`, `bg_battle_barren`, `bg_battle_volcano`
  - UI, Kartu & Portal: `ui_btn_primary`, `ui_btn_secondary`, `ui_btn_endturn`, `ui_btn_hud`, `ui_panel`, `ui_card_frame`, `ui_card_sheet`, `ui_receipt_paper`, `portal_isekai`
  - Entitas & Menu: key `hero.spriteKey`, `hero.portraitKey`, `enemies[].spriteKey`, `tasks[].menuIconKey`, `cards[].iconKey`
  - Ikon Sistem: `intent_attack`, `intent_heavy`, `intent_block`, `icon_energy`, `icon_shield`, `icon_buff`, `icon_sound_on`, `icon_sound_off`, `icon_back`, `icon_star_filled`, `icon_star_empty`, `icon_check`
- `spritesheets` (opsional): `{ [key]: { url, frameWidth, frameHeight, packed?, displayScale?, anchorY?, animations: { [klip]: { start, end, frameRate, repeat, hitFrame? } } } }`, klip karakter: `idle, attack, heavy, guard, hit, dead, cast, cheer, walk, wave` (terdaftar untuk `hero_barista` dan semua 5 monster `enemy_*`). `packed` berisi letak frame pada gambar tanpa ruang kosong dan ditulis oleh `npm run assets`; tanpa field ini gambar dibaca sebagai kisi biasa.
- `pixelFallbacks` (opsional): `{ customPalette?: Record<string, string>, sprites?: Record<string, string[]> }` agar klien bisa menaruh pixel matrix kustom langsung di JSON saat menambah monster/level baru tanpa file PNG.
- `assets.audio` berisi efek suara. Akhiran `_2`, `_3` adalah variasi yang dipilih bergantian. Key utama: `sfx_ui_tap`, `sfx_card_play`, `sfx_hit`, `sfx_enemy_hit`, `sfx_block`, `sfx_buff`, `sfx_heal`, `sfx_serve`, `sfx_victory`, `sfx_defeat`, `sfx_windup`, `sfx_step`, `sfx_story_fall`, `sfx_story_piece`, `sfx_story_land`.
- `assets.music`: `{ [key]: { places, gain, loopStart, loopSec, layers: [{ url, heat }] } }`. Semua lapisan berputar serempak; sebuah lapisan terdengar penuh saat panas musik mencapai `heat` miliknya (0 sampai 1). `loopStart` dan `loopSec` dalam detik (`loopSec: 0` = seluruh file).
- **Musik pertarungan** dipilih berurutan: `tasks[].stageOverride.bgmKey`, lalu lagu yang `places`-nya memuat latar arena level itu, lalu `ui.sceneAssets.battleBgm`. Musik layar struk: `ui.sceneAssets.resultBgm`.
- `audioSettings.heat`: `{ enabled, base, perDifficulty, depth, lastWave, danger, dangerHpRatio }`. Nilainya dijumlahkan menjadi panas 0 sampai 1: dasar, tingkat kesulitan, kedalaman level, ronde terakhir, dan nyawa kritis (di bawah `dangerHpRatio`).
- `audioSettings`: `{ enabledByDefault, bgmEnabled, bgmVolume, sfxVolume, synthFallbackPreset, heat }` (`synthFallbackPreset`: `"lofi_cafe" | "taiko_dojo" | "arcade_bright"`). `AudioManager` juga memetakan alias SFX otomatis (`sfx_heavy_hit`, `sfx_card_draw`, `sfx_wave_clear`, `sfx_stamp`, `sfx_portal`, dll.) serta *ducking* BGM untuk SFX penting.

### 4.4 `ui` (`components`, `icons`, `layout`, `copy`)
- **`ui.components`**:
  - `primaryButton`, `secondaryButton`, `endTurnButton`, `hudButton`, `panel`, `cardFrame`, `receiptPaper` (masing-masing mendefinisikan `textureKey`, `nineSlice: { left, right, top, bottom }`, `textColor`, `strokeColor`, `strokeThickness`, `fontSize`, `readyBgTint`, dan `states`: `idleTint`, `hoverTint`, `pressedTint`, `pressedScale`, `idleScale`, `hoverScale`, `disabledAlpha`)
  - `cardSheet`: `{ enabled, textureKey, cellWidth, cellHeight, cols, rows, categoryFrames: { ATTACK, DEFEND, UTILITY, BUFF }, bakedLayout }` untuk frame kartu portrait *Balatro* (`card_textures_sheet.png`).
- **`ui.icons`**:
  - Mapping slot ikon UI agar nama key logis ikon sistem pun dapat diganti dari JSON:
    `{ energy, shield, buff, soundOn, soundOff, back, install, starFilled, starEmpty, check, intentAttack, intentHeavy, intentBlock }`.
- **`ui.layout`**:
  - `title`: `{ showPortalRing, showMicroGuide, showGuideAsIcon, sparkleCount, portalSheetKey, portalFrameWidth, portalFrameHeight, portalFrameCount, portalGlowColor, mascot: { enabled, interactive, assetMode, spriteKeyOverride, showAura, auraColor, idleBobPx, idleBobMs, tapBounceScale, autoCollapseMs, tapSfxKey, idleHintText, quotes } }`
  - `orderBoard`: `{ enableOrderBoard, showDifficultyStars, showEnemyPreview, showRewardPoints, minimalTickets, view: "list" | "stairs" }` (`list` bila kosong)
  - `result`: `{ showScoreBreakdown }`
  - `battle`: `{ hudHeightRatio, stageHeightRatio, stripHeightRatio, handHeightRatio, handMode: "fan" | "grid", handColumns, fanCardScale, fanSpacingPx, fanArchDropPx, fanAngleStep, fanInspectLiftPx, fanInspectScale, showHelperStrip, showTurnPill, showCoachBanner, showPileButtons, simpleCardFaces, cardPlayMode: "instant" | "inspect", autoEndTurn, autoEndTurnDelayMs, heroScale, enemyScale }` *(default saat ini: `hudHeightRatio: 0.09`, `stageHeightRatio: 0.51`, `stripHeightRatio: 0.08`, `handHeightRatio: 0.32`, `cardPlayMode: "instant"`, `autoEndTurn: true`, `autoEndTurnDelayMs: 280`)*
- **`ui.stageMap`**: `{ door, floor, stairs, lampOn, lampOff }`, kunci gambar untuk tampilan tangga. Bila ada yang tidak termuat, layar kembali ke daftar tiket.
- **`ui.loadingStory`**: `{ enabled, sheetKey, backdropKey, propKeys, groundKey, skippable, skipHint, beats: [{ clip, caption, sfx, ms }] }`, cerita saat loading. `clip` adalah nama animasi di `sheetKey`; `caption` kosong mempertahankan kalimat sebelumnya. Beat terakhir menunggu loading selesai. Bila dapat dilewati, ketukan berlaku setelah aset siap. `enabled: false` mengembalikan bar loading biasa.
- **`ui.vfx`**: kunci sheet efek, termasuk `heavy` dan `charge` untuk serangan berat.
- **`ui.hostActions`**: `{ enabled, items: [{ id, label, placement: "title" | "result" | "both" }] }`, maksimal 2 tombol per layar, **mati secara bawaan**. Tombol hanya memancarkan `host:action`; game tidak pernah mengurus voucher, saldo, atau pembayaran.
- **`ui.copy`**:
  - 100% seluruh string dan format template UI (bawaan penuh Bahasa Indonesia):
    - Title: `tagline`, `portalInviteQuote`, `portalTapHint`, `startButton`, `tutorialButton`, `microGuide` (`[{ step, label }]`)
    - Order Board: `taskBoardTitle`, `taskBoardHint`, `taskProgressFormat`, `taskEnemyFormat`, `taskHpFormat`, `taskWaveFormat`, `taskCtaPlay`, `taskCtaDone`, `taskCtaReplay`, `taskCtaLocked`, `backToTitleButton`, `soundOnLabel`, `soundOffLabel`
    - Tombol pasang aplikasi (slot `title.install`): `installTitle`, `installBody` (petunjuk untuk iPhone)
    - Battle: `battleTargetFormat`, `turnFormat`, `turnOwnerPlayer`, `turnOwnerEnemy`, `enemyTurnLockLabel`, `waveFormat`, `hpPrefix`, `energyLabel`, `energyValueFormat`, `buffActiveBadge`, `endTurnButton`, `endTurnConfirmLabel`, `turnBannerPlayer`, `turnBannerEnemy`, `waveClearBanner`, `helperDefault`, `helperNoEnergy`, `helperEnemyAttack`, `helperEnemyDefend`, `helperEnemyAct`, `helperCardInspect`, `helperCardInspectFormat`, `coachTurn1CardHint`, `coachTurn1EndHint`, `dragHoldHint`, `dragPlayHint`, `previewBlockedAll`, `previewShieldBreakHp`, `exitConfirmTitle`, `exitConfirmBody`, `exitConfirmYes`, `exitConfirmNo`, `deckPileLabel`, `discardPileLabel`, `deckModalTitle`, `discardModalTitle`, `emptyPileText`, `floatCritFormat`, `floatDamageFormat`, `floatBlockFormat`, `floatHealFormat`, `floatBlockedText`, `cardBoostedDamageFormat`, `payoffDropFormat`, `intentTooltips`, `intentShortTags` (`ATTACK`, `HEAVY_ATTACK`, `BLOCK`), `tutorialUi`
    - Result: `victoryTitle`, `defeatTitle`, `receiptHeader`, `receiptFooter`, `receiptStampVictory`, `receiptStampDefeat`, `receiptLabels` (`menu`, `monster`, `waves`, `turns`, `turnUnit`, `hpLeft`, `score`, `scoreUnit`, `note`), `nextTaskButton`, `nextOrderDirectButton`, `retryButton`, `backToBoardButton`

### 4.5 `rules`, `hero`, `cards`, `enemies`
- **`rules`**:
  - `maxEnergyPerTurn`, `handSize`, `maxHandSize`, `resetBlockEachTurn`, `resetEnemyBlockEachTurn`, `discardRemainingHandOnEndTurn`
  - `scoring`: `{ useTaskRewardAsBase, fallbackBaseScore, hpBonusPerPoint, turnPenaltyPerTurn, blockBonusPerPoint, minScore }`
  - `juice`: `{ hitStopMs, cameraShakeIntensity, cameraShakeDurationMs, knockbackPx, cardPlayAnimMs, enemyTurnDelayMs, hitFlashColor, hapticsEnabled, heavyCinematic, heavyDamageThreshold, windupZoom, impactZoom, heavyHitStopMs }` *(default pacing 90 detik: `hitStopMs: 40`, `cameraShakeDurationMs: 90`, `cardPlayAnimMs: 110`, `enemyTurnDelayMs: 220`)*
- **`hero`**: `{ id, name, role, maxHp, spriteKey, portraitKey?, weaponName, startingDeck: string[] }` (`portraitKey` opsional menunjuk sprite key-art statis non-gameplay pada layar Portal)
- **`cards[]`**: `{ id, name, category: "ATTACK" | "DEFEND" | "UTILITY", cost, iconKey, shortLabel, description, sfxKey?, frameIndex?, effects: CardEffect[] }`
  - `CardEffect.type` dibatasi pada 5 tipe inti: `"DAMAGE" | "BLOCK" | "HEAL" | "BUFF_NEXT_ATTACK_MULTIPLIER" | "DRAW"`
- **`enemies[]`**: `{ id, name, title, maxHp, spriteKey, dropItemId, dropItemName, attackSfxKey?, blockSfxKey?, intentPattern?: "SEQUENTIAL" | "RANDOM", intentLoop: EnemyIntent[] }`
  - `EnemyIntent.type` dibatasi pada 3 tipe inti: `"ATTACK" | "HEAVY_ATTACK" | "BLOCK"` (masing-masing mendukung custom `iconKey` dan `label`).

### 4.6 `tasks[]` (Dynamic Level & Order Board)
`tutorialUi.slides` menerima 3 atau 4 langkah. `meta.saveProgress` menyimpan progres dan pertarungan yang belum selesai di perangkat pemain. Studio memakai catatan terpisah (`brew-brawl:studio:...`) dan tidak menyimpan pertarungan.

Setiap item di `tasks[]` mewakili 1 tiket pesanan / level pada Order Board (otomatis mendukung scroll jika jumlah level > 3):
- Format dasar (`enemyId`): langsung bertarung melawan 1 monster.
- Format lanjutan (`waves[]`): bertarung melawan beberapa monster beruntun dalam 1 shift, tiap wave mendukung `{ enemyId, hpMultiplier?, damageBonus?, healHeroPercent? }`.
- `unlockRule` (opsional): `{ type: "NONE" | "PREVIOUS_TASK" | "TASKS_COMPLETED", requiredTaskIds?: string[], minCompletedCount?: number }`.
- `stageOverride` (opsional): `{ bgKey?, ambientFx?: "fireflies" | "dust" | "breeze" | "embers" | "steam" | "none", bgmKey?, bgStageTop?, bgStageBottom?, bgFloor? }`.
- `modifiers` (opsional): `{ energyPerTurnDelta?, heroMaxHpDelta? }`.

### 4.7 `receiptRanks[]` & `defeatRank`
- `receiptRanks`: array terurut ascending berdasar `maxTurns` (`{ maxTurns, title, comment }`).
- `defeatRank`: `{ title, comment }`.

### 4.8 Status Aset Fisik (`public/assets/`) vs Auto-Fallback
- **Sudah tersedia di disk**: semua gambar, font, efek suara, dan musik. Daftar dan ukuran: [ASSET_CONTRACT.md](ASSET_CONTRACT.md).
- **Auto-Fallback** hanya dipakai bila file hilang atau gagal dimuat: gambar digambar engine, audio memakai synth 8-bit sesuai `audioSettings.synthFallbackPreset`.

---

### 4.9 Komponen Bongkar Pasang

Semua bagian game dapat diubah, ditambah, atau dilepas dari JSON dan dari Studio (menu **Semua Komponen**). Semua field di bawah opsional; bila kosong dipakai nilai bawaan.

| Field | Fungsi |
| --- | --- |
| `ui.slots.<id>` | `{visible, x, y, scale}` untuk memindah, mengubah ukuran, atau melepas satu elemen layar. Daftar id: `src/game/config/componentSlots.ts`. Komponen wajib (tombol mulai, panel level, nyawa, niat, energi, akhiri giliran, tombol utama struk) tidak bisa disembunyikan. |
| `ui.decorations[]` | Gambar atau teks bebas di layar `title`, `board`, `battle`, atau `result`. |
| `ui.sceneAssets` | Latar, lambang, dan musik tiap layar, termasuk `resultBgm`. |
| `ui.loadingStory` | Cerita loading: gambar, kalimat, suara, dan durasi tiap beat. |
| `assets.music`, `audioSettings.heat` | Lagu per tempat dan cara musik memanas. |
| `ui.stageMap.assets` / `.geometry` | Gambar dan ukuran peta tangga (jarak antar lantai, posisi pintu, lampu, hero, panel). Bentuk lama yang datar tetap dibaca. |
| `tasks[].mapOverride` | Pintu, lantai, tangga, atau lampu khusus satu level. |
| `ui.copy.floorLabelFormat` | Nama di bawah pintu: `{level}`, `{name}`. |
| `ui.copy.tutorialUi.slides[].visual` | `order`, `cards`, `intents`, `serve`. Jumlah slide bebas. |
| `ui.layout.battle.heroX` / `enemyX` | Posisi petarung. |
| `rules.juice.heavy*`, `finishingHoldScale` | Waktu dan kekuatan animasi serangan berat. |

**Jumlah level tidak dibatasi.** Anak tangga mengikuti urutan `tasks[]`; hanya lantai di sekitar layar yang digambar. Di Studio, menu **Menu & Level** menyediakan naik, turun, gandakan, dan tambah banyak level.

**Sambungan yang putus diperbaiki otomatis:** ID ganda diberi akhiran, kartu yang tidak ada dilewati dari dek, monster yang tidak ada diganti monster pertama. Tab **Periksa** di Studio menjelaskan masalahnya, termasuk level yang tidak akan pernah terbuka.

**Edit lewat klik:** di mode **Pilih**, mengetuk bagian mana pun di pratinjau Studio membuka editornya. Mode **Mainkan** menjalankan game seperti biasa. Komponen baru harus didaftarkan di `componentSlots.ts` (dengan `fields`) atau diberi `tagComponent()` agar dapat diklik.

> Di server dev, tombol **Simpan** menulis langsung ke `gameconfig/masterconfig.json`.

---

## 5. Kontrak Output Game Events & `window.BrewBrawl` API (Pure I/O)

Engine memancarkan event melalui Phaser `EventBus` internal (`InternalEvents` / `subscribeGameOutput`) dan DOM event `window.dispatchEvent(new CustomEvent('brew-brawl:output', { detail }))`:
- `game:ready`: `{ configId, version, taskCount }`, dipancarkan saat layar judul siap, yaitu setelah cerita loading selesai atau dilewati.
- `config:swapped`: `{ configId, presetKey, taskCount }`
- `shift:started`: `{ configId, taskId, menuName, waveCount }`
- `turn:ended`: `{ configId, taskId, turn, waveIndex, heroHp, heroMaxHp, enemyHp, enemyMaxHp }`
- `host:action`: `{ configId, actionId, source: "title" | "result", taskId? }`, dipancarkan saat tombol `ui.hostActions` diketuk.
- `shift:completed`: `{ configId, taskId, menuName, enemyNames, victory, wavesCleared, totalWaves, turns, heroHpRemaining, heroMaxHp, heroHpRatio, totalDamageDealt, totalDamageBlocked, cardsPlayed, durationMs, score, rankTitle, rankComment, receiptNote, completedTaskIds, completedTaskCount, totalTasks, allTasksCompleted, endedAt }`
  - `heroHpRatio`: rasio sisa HP (`0..1`) dengan presisi 4 desimal.
  - `durationMs`: durasi sesi pertarungan dalam milidetik (untuk *tie-breaker* leaderboard / analitik).
  - `endedAt`: timestamp ISO-8601 saat sesi berakhir.
  - Seluruh event ini juga dapat diinspeksi & disalin langsung dari **`Alat & Ekspor ▾ → Output Telemetri IT`** di Dev Studio.

### API Runtime Host (`window.BrewBrawl`)
- `getActiveConfig()`: mengembalikan `GameConfig` aktif yang telah dinormalisasi.
- `getPresets()` / `switchPreset(presetKey)`: membaca daftar preset dan mengganti preset aktif secara live.
- `loadConfig(rawConfig, label?)`: memuat konfigurasi JSON baru dan langsung me-hot-reload scene aktif tanpa refresh halaman.
- `getSessionState()`: membaca `{ presetKey, completedTaskIds, soundEnabled, lastResult }`.
- `jumpToScene(sceneKey, opts?)` / `getActiveSceneKey()`: melompat langsung ke `'LoadingStoryScene' | 'TitleScene' | 'OrderBoardScene' | 'BattleScene' | 'ResultScene'` (opsional `{ taskId, enemyId, victory }`). `jumpToScene`, `previewUnitAnim`, `previewAudioKey`, `getPickBoxes`, dan pembaca tekstur hanya ada saat Studio terbuka, tidak pada game pemain.
- `previewUnitAnim(unit, animName)` / `previewAudioKey(audioKey, heat?)`: memicu animasi (`'idle' | 'attack' | 'hit' | 'dead'`) atau audio preview di Live Preview.
- `getPickBoxes()`: posisi tiap komponen di layar (`{ ref, x, y, w, h }`, pecahan 0 sampai 1), dipakai Studio untuk edit lewat klik.
- `getTexturePreviewSource(key)` / `getTextureFrameInfo(key, frameIndex?)`: inspeksi sumber canvas/image dan pemotongan frame spritesheet untuk panel editor.
- `onOutput(listener)`: mendaftarkan callback berlangganan output event dan mengembalikan fungsi `unsubscribe()`.
