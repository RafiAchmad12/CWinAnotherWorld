# Brew Brawl

Minigame deckbuilder turn-based 2D bergaya **pixel art 8-bit chibi** (*Phaser `4.0.0` "Caladan" + TypeScript + Vite*), berorientasi **mobile-first `9:16` (`720 × 1280`)** dan bersifat **100% agnostik / data-driven** melalui satu berkas konfigurasi [gameconfig/masterconfig.json](gameconfig/masterconfig.json).

---

## Perintah Utama (Development & Build)

```bash
npm install          # Pasang dependensi
npx tsc --noEmit     # Cek TypeScript ketat (strict mode)
npm run dev-nolog    # Jalankan Dev Server + Game Workbench (port 8080)
npm run build-nolog  # Bangun bundle produksi ke dist/ (termasuk service worker PWA)
npm run assets       # Bangun ulang gambar (PixelForge); assets:check untuk memeriksa
npm run audio        # Bangun ulang musik & efek (SoundForge); audio:check untuk memeriksa
```

---

## Mode Akses Cepat

- **Dev Studio Workbench (Dev Default)**: `http://localhost:8080/` — Editor visual Non-IT (preset *Mode Kasual 3 Detik* / *Mode Klasik Lengkap*), *Live Device Preview* yang bisa diklik untuk langsung membuka editor komponennya (mode **Pilih** / **Mainkan**), top bar ramping (**`Simpan`**, **`Pratinjau HP`**, dropdown **`Alat & Ekspor ▾`** berisi *Output Telemetri IT*, *Edit Data JSON*, *Unduh Konfigurasi*, *Kembalikan ke Awal*).
- **Mode Produksi WebView (Release Default)**: Pada build `npm run build-nolog`, **Dev Studio & override `localStorage` diblokir otomatis** agar tidak pernah bocor ke pengguna akhir. Di dev server, gunakan `http://localhost:8080/?demo=0` untuk uji tampilan penuh.
- **Staging / Review Klien**: Tambahkan `?demo=1` bila perlu membuka Studio secara eksplisit pada build staging.
- **PWA**: `src/game/systems/AppShell.ts` mengatur layar penuh otomatis, tombol pasang, dan service worker. Service worker dibuat dari `vite/sw.template.js`. Yang disimpan untuk offline: semua kecuali musik (disimpan saat pertama diputar) dan Dev Studio. File di `public/assets` diberi `?v=<hash>` saat build, jadi rilis baru tidak tercampur file lama dan gambar hanya diunduh ulang bila berubah. Uji dengan build produksi, bukan dev server.
- **Config / Preset Eksternal**: `?configUrl=./custom.json&preset=ramen`.

---

## Struktur Proyek & Dokumentasi Kontrak

| Path | Deskripsi |
|---|---|
| `gameconfig/masterconfig.json` | Single Source of Truth tema, copywriting, kartu, monster, level, biome, & aset. |
| `src/game/scenes/` | 7 scene Phaser 4: `BootScene` (splash awal cepat) → `PreloadScene` + `LoadingStoryScene` (cerita loading) → `TitleScene` → `OrderBoardScene` → `BattleScene` (kartu `Container`, *auto-end turn* `280ms`) → `ResultScene`. Bagian arena ada di `scenes/battle/`: `CardFace`, `BattleVfx`, `AmbientFx`, `BattleModals`, `BrewPayoff`. |
| `src/game/systems/` | `BattleEngine` (pure combat/scoring logic), `GameStore`, `GameHealth` (game tetap jalan setelah error atau sentuhan yang hilang), `AudioManager` (efek & *ducking*), `audio/` (fallback synth 8-bit), `LayeredMusic` & `MusicDirector` (musik berlapis per tempat), & `EventBus` I/O. |
| `src/game/ui/` | Dev Studio Non-IT Workbench (`DemoBar.ts`, `editor/EditorForms.ts`, `editor/PreviewPicker.ts`, `editor/uiPrimitives.ts`). |
| `public/assets/` | Aset PNG 1× pixel-art, spritesheet, cerita loading, biome arena, kartu *Balatro*, portal, audio, dan font (`Fredoka`, `Nunito`, `Silkscreen`). |
| `tools/pixelforge/`, `tools/soundforge/` | Mesin pembuat gambar dan audio. |
| [AGENTS.md](AGENTS.md) | Aturan pengembangan proyek, guardrail API Phaser 4, dan konvensi Git. |
| [docs/GDD.md](docs/GDD.md) | Game Design Document resmi (alur 4 layar, mekanik tempur proaktif, katalog preset bawaan, skor & Studio). |
| [docs/MASTER_GAMECONFIG_CONTRACT.md](docs/MASTER_GAMECONFIG_CONTRACT.md) | Kontrak skema JSON `masterconfig.json`, maskot interaktif, tipografi ganda, komponen 9-slice, & event output. |
| [docs/ASSET_CONTRACT.md](docs/ASSET_CONTRACT.md) | Spesifikasi ukuran piksel `1×`, format spritesheet, margin 9-slice, dan workflow QA aset. |
| [docs/PROMPT_ASSET.md](docs/PROMPT_ASSET.md) | Panduan & template prompt siap pakai untuk Artist maupun AI image/audio generator. |
| [docs/AUDIT_REPORT.md](docs/AUDIT_REPORT.md) | Laporan audit menyeluruh (game core, kebocoran lifecycle, lokalisasi ID, & build verification). |
| [docs/UI_UX_SIMPLIFICATION_DEVPLAN.md](docs/UI_UX_SIMPLIFICATION_DEVPLAN.md) | Dev plan penyederhanaan UI/UX *3-second rule* (selesai diimplementasikan). |
| [docs/UI_UX_RESEARCH_BENCHMARK_AND_IMPROVEMENT_LOG.md](docs/UI_UX_RESEARCH_BENCHMARK_AND_IMPROVEMENT_LOG.md) | Riset UI/UX mobile gim kartu, benchmark komponen, & log eksekusi improvement. |
| [public/assets/README.md](public/assets/README.md) | Direktori ringkas isi folder `public/assets/`. |
