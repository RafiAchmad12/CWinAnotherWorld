# Brew Brawl: Shift Isekai

Minigame deckbuilder turn-based 2D bergaya **16-bit pixel art** (*Phaser `4.0.0` "Caladan" + TypeScript + Vite*), berorientasi **mobile-first `9:16` (`720 × 1280`)** dan bersifat **100% agnostik / data-driven** melalui satu berkas konfigurasi [gameconfig/masterconfig.json](gameconfig/masterconfig.json).

---

## Perintah Utama (Development & Build)

```bash
npm install          # Pasang dependensi
npx tsc --noEmit     # Cek TypeScript ketat (strict mode)
npm run dev-nolog    # Jalankan Dev Server + Game Workbench (port 8080)
npm run build-nolog  # Bangun bundle produksi ke dist/ (tanpa telemetri)
```

---

## Mode Akses Cepat

- **Dev Studio Workbench (Default)**: `http://localhost:8080/` — Editor visual Non-IT + JSON Inspector + Live Device Preview, lengkap dengan tombol **`Simpan`** (menyimpan ke `localStorage` & menulis ke `gameconfig/masterconfig.json` saat dev server aktif).
- **Mode Produksi WebView**: `http://localhost:8080/?demo=0` — Tampilan layar penuh `9:16` siap uji main di ponsel/WebView (otomatis memuat perubahan tersimpan atau `gameconfig/masterconfig.json`).
- **Config / Preset Eksternal**: `?configUrl=./custom.json&preset=ramen`.

---

## Struktur Proyek & Dokumentasi Kontrak

| Path | Deskripsi |
|---|---|
| `gameconfig/masterconfig.json` | Single Source of Truth tema, copywriting, kartu, monster, level, biome, & aset. |
| `src/game/scenes/` | 6 scene Phaser 4: `BootScene` → `PreloadScene` → `TitleScene` → `OrderBoardScene` → `BattleScene` → `ResultScene`. |
| `src/game/systems/` | `BattleEngine` (pure combat/scoring logic), `GameStore`, `AudioManager` (8-bit Web Audio fallback), & `EventBus` I/O. |
| `src/game/ui/` | Dev Studio Non-IT Workbench (`DemoBar.ts`, `editor/EditorForms.ts`, `editor/uiPrimitives.ts`). |
| `public/assets/` | Aset PNG 1× pixel-art, spritesheet 4-state, biome arena, kartu *Balatro*, portal, audio, dan font. |
| [AGENTS.md](AGENTS.md) | Aturan pengembangan proyek, guardrail API Phaser 4, dan konvensi Git. |
| [docs/GDD.md](docs/GDD.md) | Game Design Document ringkas & terfinalisasi (loop, kartu, monster, biome, skor, & dev tooling). |
| [docs/MASTER_GAMECONFIG_CONTRACT.md](docs/MASTER_GAMECONFIG_CONTRACT.md) | Kontrak skema JSON `masterconfig.json` & event output engine (`game:ready`, `shift:completed`, dll). |
| [docs/ASSET_CONTRACT.md](docs/ASSET_CONTRACT.md) | Spesifikasi ukuran piksel `1×`, format spritesheet, margin 9-slice, dan workflow QA aset. |
| [docs/PROMPT_ASSET.md](docs/PROMPT_ASSET.md) | Panduan & template prompt siap pakai untuk Artist maupun AI image/audio generator. |
| [docs/UI_UX_OVERHAUL_PLAN.md](docs/UI_UX_OVERHAUL_PLAN.md) | Status rombak UI/UX Mobile Fan Hand, Portal, Biome dinamis, & backlog sprint berikutnya. |
| [public/assets/README.md](public/assets/README.md) | Direktori ringkas isi folder `public/assets/`. |
