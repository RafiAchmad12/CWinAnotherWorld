# Brew Brawl

> **Cozy 16-Bit Pixel Deckbuilder Minigame** (`9:16` Mobile-First `720 × 1280`) — dibangun dengan **Phaser `4.0.0` ("Caladan")**, **TypeScript**, dan **Vite**, dengan arsitektur **100% agnostik & data-driven** melalui satu berkas konfigurasi [`masterconfig.json`](brew-brawl/gameconfig/masterconfig.json).

---

## Ringkasan Fitur Utama

- **Layar Portal Kafe Malam (`TitleScene`)**: Tipografi judul murni `BREW BRAWL`, interior kafe malam dengan meja lengkung crimson, *key-art* Hero Barista statis non-gameplay, serta portal biru 6-frame berputar dinamis.
- **Tangan Kartu Kipas Mobile (`BattleScene` Fan Hand)**: Lengkungan kartu parabolik ramah awam (*3-second rule*): **1-tap langsung main** (`cardPlayMode: "instant"`), wajah kartu ringkas ikon + angka (`simpleCardFaces: true`), **auto-end turn** otomatis saat energi habis (`autoEndTurn: true`), tetap mendukung drag-up & mode klasik via JSON/Dev Studio.
- **Tipografi Cozy Modern (`Fredoka` + `Nunito`)**: Bundel lokal TrueType SIL OFL 1.1 (`Regular` + `Bold`) agar angka & tombol tajam di layar HP; font retro `Silkscreen` tetap tersedia sebagai opsi JSON.
- **4 Biome Tempur Dinamis + Efek Ambien Hidup**:
  - **Padang Rumput** (`bg_battle_meadow`) — awan & dedaunan bertiup (*breeze*)
  - **Hutan Magis** (`bg_battle_forest`) — monolit rune & kunang-kunang (*fireflies*)
  - **Barren Lands** (`bg_battle_barren`) — ngarai gersang & sapuan debu (*dust*)
  - **Volcano Ridge** (`bg_battle_volcano`) — aliran lava & bara api naik (*embers*)
- **Animasi Tempur 4-State**: Spritesheet `640 × 64 px` (`idle`, `attack`, `hit`, `dead`) untuk Hero dan seluruh 5 Monster, ditambah *hit-stop*, *camera shake*, *knockback*, flash `TintModes.FILL`, dan audio 8-bit synth fallback.
- **Dev Studio Workbench (No-Code + Telemetri IT)**: Editor visual 6 area + preset 1-klik (*Mode Kasual 3 Detik* / *Mode Klasik Lengkap*) + *Live Device Preview*, top bar ramping (**`Simpan`**, **`Pratinjau HP`**, dropdown **`Alat & Ekspor ▾`** termasuk **`Output Telemetri IT`**). Otomatis **terkunci di build produksi** kecuali dibuka dengan `?demo=1`.

---

## Pratinjau Karakter & Aset Pixel

| Hero (Portal & Battle) | Monster Bahan Baku |
| :---: | :---: |
| <img src="brew-brawl/public/assets/characters/hero/hero_barista_portrait.png" width="72" alt="Hero Barista Portrait" /> <img src="brew-brawl/public/assets/characters/hero/hero_barista.png" width="64" alt="Hero Barista" /> | <img src="brew-brawl/public/assets/characters/enemies/enemy_bean_grizzly.png" width="64" alt="Bean Grizzly" /> <img src="brew-brawl/public/assets/characters/enemies/enemy_leaf_slime.png" width="64" alt="Matcha Slime" /> <img src="brew-brawl/public/assets/characters/enemies/enemy_chashu_boar.png" width="64" alt="Chashu Boar" /> <img src="brew-brawl/public/assets/characters/enemies/enemy_nori_kraken.png" width="64" alt="Nori Kraken" /> <img src="brew-brawl/public/assets/characters/enemies/enemy_butter_golem.png" width="64" alt="Butter Golem" /> |

---

## Menjalankan Proyek Secara Lokal

```bash
cd brew-brawl
npm install          # Pasang dependensi
npx tsc --noEmit     # Validasi TypeScript strict mode
npm run dev-nolog    # Jalankan Dev Server + Dev Studio (http://localhost:8080/)
npm run build-nolog  # Bangun bundle produksi ke brew-brawl/dist/
```

### Parameter URL
| URL | Mode |
|---|---|
| `http://localhost:8080/` (dev) | **Dev Studio Workbench** (aktif otomatis saat `npm run dev-nolog`) |
| `https://<prod-host>/` (build) | **Mode Produksi** (Studio & draft `localStorage` **diblokir otomatis**) |
| `?demo=1` | Membuka **Dev Studio** secara eksplisit (mis. untuk staging/klien) |
| `?demo=0` | Memaksa **Mode Produksi** saat dev server berjalan |
| `?configUrl=./custom.json` | Memuat berkas konfigurasi JSON eksternal |

---

## Struktur Repositori & Dokumentasi

```text
CWinAnotherWorld/
├── README.md                              # Halaman utama repositori GitHub
└── brew-brawl/                            # Proyek utama game (Phaser 4 + TS + Vite)
    ├── gameconfig/masterconfig.json       # Single Source of Truth tema, kartu, monster, level & aset
    ├── public/assets/                     # Aset 1× PNG, spritesheet, biome, kartu, & font
    ├── src/game/                          # Scenes, BattleEngine, GameStore, AudioManager, & Dev Studio
    ├── docs/                              # Kontrak GDD, Skema JSON, Aset, Prompt, & Laporan Audit
    └── AGENTS.md                          # Panduan & aturan teknis pengembangan
```

- [Game Design Document (GDD)](brew-brawl/docs/GDD.md)
- [Master GameConfig Data Contract](brew-brawl/docs/MASTER_GAMECONFIG_CONTRACT.md)
- [Kontrak & Spesifikasi Aset Pixel](brew-brawl/docs/ASSET_CONTRACT.md)
- [Panduan & Template Prompt Aset](brew-brawl/docs/PROMPT_ASSET.md)
- [Dev Plan Penyederhanaan UI/UX (3-Second Rule)](brew-brawl/docs/UI_UX_SIMPLIFICATION_DEVPLAN.md)
- [Laporan Audit Menyeluruh](brew-brawl/docs/AUDIT_REPORT.md)
- [Panduan Proyek (`brew-brawl/README.md`)](brew-brawl/README.md) & [Daftar Aset (`public/assets/README.md`)](brew-brawl/public/assets/README.md)
