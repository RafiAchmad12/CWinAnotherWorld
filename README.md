# Brew Brawl

> **Cozy 16-Bit Pixel Deckbuilder Minigame** (`9:16` Mobile-First `720 × 1280`) — dibangun dengan **Phaser `4.0.0` ("Caladan")**, **TypeScript**, dan **Vite**, dengan arsitektur **100% agnostik & data-driven** melalui satu berkas konfigurasi [`masterconfig.json`](brew-brawl/gameconfig/masterconfig.json).

---

## Ringkasan Fitur Utama

- **Layar Portal Kafe Malam (`TitleScene`)**: Tipografi judul murni `BREW BRAWL`, interior kafe malam dengan meja lengkung crimson, *key-art* Hero Barista statis non-gameplay, serta portal biru 6-frame berputar dinamis.
- **Tangan Kartu Kipas Mobile (`BattleScene` Fan Hand)**: Lengkungan kartu parabolik ala *Slay the Spire* dengan tekstur kartu portrait *Balatro* (`71 × 95 px`), mendukung *tap-to-inspect → tap/swipe-up to play* di ponsel maupun *hover/click/drag* di desktop.
- **4 Biome Tempur Dinamis + Efek Ambien Hidup**:
  - **Padang Rumput** (`bg_battle_meadow`) — awan & dedaunan bertiup (*breeze*)
  - **Hutan Magis** (`bg_battle_forest`) — monolit rune & kunang-kunang (*fireflies*)
  - **Barren Lands** (`bg_battle_barren`) — ngarai gersang & sapuan debu (*dust*)
  - **Volcano Ridge** (`bg_battle_volcano`) — aliran lava & bara api naik (*embers*)
- **Animasi Tempur 4-State**: Spritesheet `640 × 64 px` (`idle`, `attack`, `hit`, `dead`) untuk Hero dan seluruh 5 Monster, ditambah *hit-stop*, *camera shake*, *knockback*, flash `TintModes.FILL`, dan audio 8-bit synth fallback.
- **Dev Studio Workbench (No-Code + JSON)**: Editor visual 6 area + *Live Device Preview*, tombol **`Simpan`** (`localStorage` + penulisan dev ke `masterconfig.json`), serta tombol **`Mode Produksi`** (`?demo=0`).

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
| `http://localhost:8080/` | **Dev Studio Workbench** (Editor visual + Live Device Preview `9:16`) |
| `http://localhost:8080/?demo=0` | **Mode Produksi** (Tampilan WebView `9:16` layar penuh) |
| `http://localhost:8080/?configUrl=./custom.json` | Memuat berkas konfigurasi JSON eksternal |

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
- [Rencana & Status UI/UX Overhaul](brew-brawl/docs/UI_UX_OVERHAUL_PLAN.md)
- [Laporan Audit Menyeluruh](brew-brawl/docs/AUDIT_REPORT.md)
- [Panduan Proyek (`brew-brawl/README.md`)](brew-brawl/README.md) & [Daftar Aset (`public/assets/README.md`)](brew-brawl/public/assets/README.md)
