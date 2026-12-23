# Game Design Document (GDD) — Brew Brawl Engine

> **Versi**: `1.4.0` (`2026-12-23` — Mode Kasual 3 Detik, Pacing 90 Detik, Kontras Apple HIG, Polish Aset/Audio & Stabilitas Scene) • **Engine**: Phaser `4.0.0` ("Caladan") + TypeScript + Vite  
> **Target Layar**: Mobile Portrait `9:16` (`720 × 1280` logis, `Phaser.Scale.FIT`) • **Scope**: *Pure Playable Minigame* (Input JSON → Output Gameplay/Events; tanpa ekonomi/wallet/IAP)  
> **Dokumen Terkait**: [MASTER_GAMECONFIG_CONTRACT.md](MASTER_GAMECONFIG_CONTRACT.md) • [ASSET_CONTRACT.md](ASSET_CONTRACT.md) • [AUDIT_REPORT.md](AUDIT_REPORT.md) • [UI_UX_SIMPLIFICATION_DEVPLAN.md](UI_UX_SIMPLIFICATION_DEVPLAN.md) • [UI_UX_RESEARCH_BENCHMARK_AND_IMPROVEMENT_LOG.md](UI_UX_RESEARCH_BENCHMARK_AND_IMPROVEMENT_LOG.md)

---

## 1. High Concept & Arsitektur Agnostik
**Brew Brawl** adalah *turn-based deckbuilder mini-game engine* berorientasi **satu tangan di ponsel (`30–90 detik/sesi`)**. Seluruh tema, nama brand, karakter, kartu, musuh, arena biome, palet, komponen UI 9-slice, tipografi ganda, dan copywriting (bawaan **100% Bahasa Indonesia**) dikendalikan penuh oleh [gameconfig/masterconfig.json](../gameconfig/masterconfig.json).

- **Estetika**: 16-bit pixel art *pixel-crisp* dengan tombol taktil & frame kartu *Balatro* (`71 × 95 px`) serta kipas kartu melengkung (*Fan Hand*) *icon-over-text*.
- **100% Agnostik & Fallback-First**: Tidak ada string domain, warna hex, atau path aset tertanam di `src/`. Jika berkas PNG/WAV/TTF belum ada, engine otomatis merender sprite piksel deterministik & audio 8-bit Web Audio tanpa crash.

---

## 2. Alur Permainan (*4-Screen Flow*)

```mermaid
flowchart LR
    T["1. Beranda Portal\n(TitleScene)\nPortal + Maskot Interaktif"] -->|"Ketuk Portal / MULAI MAIN"| O["2. Daftar Pesanan\n(OrderBoardScene)\nTiket Menu Ringkas"]
    O -->|"Ketuk BURU! / ULANGI"| B["3. Arena Tempur\n(BattleScene)\nFan Hand + Biome Dinamis"]
    B -->|"Nyawa Musuh = 0\n(Animasi Saji)"| R["4. Struk Pesanan\n(ResultScene)\n3 Metrik Utama + Rank"]
    R -->|"PESANAN BERIKUTNYA / LAIN"| O
    B -->|"Nyawa Hero = 0"| R
```

1. **Beranda Portal (`TitleScene`)**: Tipografi judul utama bersih, portal dimensi beranimasi, serta **Maskot Interaktif** (`...` → gelembung dialog saat diketuk), tombol utama **`MULAI MAIN`**, tombol **`PANDUAN`** (*modal 4 langkah opsional*), dan kontrol Suara.
2. **Daftar Pesanan (`OrderBoardScene`)**: Daftar tiket (*scrollable* lewat kamera viewport terisolasi) menampilkan informasi ringkas tanpa teks berlebihan: ikon menu, nama pesanan, pratinjau lawan, bintang kesulitan, nyawa/skor terbaik, dan tombol 9-slice. *(Dapat dinonaktifkan lewat `orderBoard.enableOrderBoard: false` untuk langsung masuk ke pertarungan.)*
3. **Arena Tempur (`BattleScene`)**: Pertarungan berbasis energi dengan kepemilikan giliran jelas (`GILIRANMU` vs `MUSUH`), ring panggung aktif, penguncian visual area kartu saat giliran musuh, hint cepat Turn 1 non-blocking, serta animasi payoff *Brew & Serve* saat menang.
4. **Struk Pesanan (`ResultScene`)**: Kertas struk thermal bergerigi piksel tajam (*Peak-End Summary*) menampilkan **3 metrik inti** (`Pesanan`, `Giliran`, `Skor` / `Sisa Nyawa`), **Rank Badge** + komentar ringkas, serta tombol besar 1-tap di zona jempol bawah.

---

## 3. Mekanik Pertarungan & Aturan (*Rules*)

| Parameter | Default (`masterconfig.json`) | Perilaku di Engine (`BattleEngine`) |
|---|---|---|
| **Energi per Giliran** | `3` (`maxEnergyPerTurn`) | Terisi penuh di awal setiap giliran pemain. |
| **Tangan & Dek** | `4` kartu ditarik (`handSize`), maks `4` (`maxHandSize`), dek awal `8` kartu | Sisa kartu di akhir giliran dibuang (`discardRemainingHandOnEndTurn: true`); jika tumpukan sisa habis, tumpukan buang dikocok ulang. |
| **Perisai (*Block*) Proaktif** | Reset Hero: `true` / Reset Musuh: `false` | Perisai Hero bertahan selama giliran musuh lalu reset saat giliran Hero dimulai. **Perisai Musuh** aktif di awal giliran saat intent musuh bertipe `BLOCK`; serangan pemain memecah perisai terlebih dahulu dan menampilkan sisa damage HP bersih (`TERTAHAN!` atau `PERISAI -X • -Y`). Jika `resetEnemyBlockEachTurn: true`, sisa perisai musuh direset tepat sebelum intent giliran berikutnya dimulai. |
| **Efek Kartu Inti (5 Tipe)** | `DAMAGE`, `BLOCK`, `HEAL`, `BUFF_NEXT_ATTACK_MULTIPLIER`, `DRAW` | Pengganda (`2x SERANG`) berlaku untuk serangan berikutnya lalu kembali ke `1x`. |
| **Intent Musuh (3 Tipe)** | `ATTACK`, `HEAVY_ATTACK`, `BLOCK` | Pola `SEQUENTIAL` atau `RANDOM`; menampilkan ikon + nilai + tag kata tunggal (`SERANG` / `BERAT` / `PERISAI`), dapat diketuk untuk tooltip lengkap. |
| **Ganti Giliran / Pencegahan Salah Tekan** | `autoEndTurn: true` (jeda `280ms`) | Pada preset bawaan **Mode Kasual 3 Detik**, kartu langsung dimainkan **1-tap** (`cardPlayMode: "instant"`) dan giliran otomatis berakhir saat energi habis (tombol `AKHIRI GILIRAN` disembunyikan). Jika `autoEndTurn: false` (Mode Klasik), tap ke-1 saat masih ada kartu terjangkau meminta konfirmasi singkat (`KETUK LAGI`, timeout `2.5s`). |
| **Multi-Wave *(Opsional)*** | `waves[]` per task | Mendukung pertarungan beruntun dalam 1 pesanan dengan `hpMultiplier`, `damageBonus`, dan `healHeroPercent` antar ronde. |

---

## 4. Konten Preset Bawaan (`masterconfig.json` — Tema Kafe)

*(Seluruh entitas di bawah adalah isi preset bawaan yang dapat diubah penuh dari Studio Workbench maupun JSON eksternal.)*

### 4.1 Hero
- **Pramusaji (*Kepala Pelayan*)** — `32` Nyawa maks, senjata *Palu Espresso*.
- **Dek Awal (`8` kartu)**: `3× Hantaman Besi`, `2× Tangkis Nampan`, `1× Uap Mendidih`, `1× Takaran Ganda`, `1× Seruput Cepat`.

### 4.2 Katalog Kartu (`6` Kartu)

| Kartu | Kategori | Energi | Efek | Badge | Frame Kartu |
|---|---|---|---|---|---|
| **Hantaman Besi** | `ATTACK` | `1` | `DAMAGE 6` | `SERANG 6` | Merah (`#1`) |
| **Uap Mendidih** | `ATTACK` | `2` | `DAMAGE 11` | `SERANG 11` | Merah (`#1`) |
| **Tangkis Nampan** | `DEFEND` | `1` | `BLOCK 6` | `PERISAI +6` | Biru (`#0`) |
| **Elakan Celemek** | `DEFEND` | `1` | `BLOCK 4` + `DRAW 1` | `PERISAI +4` | Biru (`#0`) |
| **Takaran Ganda** | `UTILITY` | `1` | `2×` Serangan berikutnya | `2x SERANG` | Emas (`#6`) |
| **Seruput Cepat** | `UTILITY` | `1` | `HEAL 6` Nyawa | `PULIH +6` | Hijau (`#3`) |

### 4.3 Daftar Pesanan, Lawan & Biome Arena

| # | Pesanan | Hadiah Dasar | Lawan & Nyawa | Drop Bahan | Biome Arena (`stageOverride`) |
|---|---|---|---|---|---|
| **1** | **Es Kopi Hitam** | `150 POIN` | **Beruang Sangrai** (`28`) | *Biji Kopi Murni* | **Padang Rumput** (`bg_battle_meadow` • `breeze`) |
| **2** | **Susu Teh Hijau** | `200 POIN` | **Lendir Teh** (`24`) | *Bubuk Teh Hijau* | **Hutan Magis** (`bg_battle_forest` • `fireflies`) |
| **3** | **Mi Kaldu Gurih** | `220 POIN` | **Babi Panggang** (`30`) | *Irisan Daging Empuk* | **Barren Lands** (`bg_battle_barren` • `dust`) |
| **4** | **Mi Kecap Laut** | `240 POIN` | **Gurita Nori** (`26`) | *Kaldu Laut Dalam* | **Hutan Magis** (`bg_battle_forest` • `fireflies`) |
| **5** | **Roti Mentega** | `300 POIN` | **Golem Mentega** (`36`) | *Adonan Mentega* | **Volcano Ridge** (`bg_battle_volcano` • `embers`) |

---

## 5. Ergonomi Mobile, UI/UX & Performa (`60 FPS`)

- **Proporsi Layar `720 × 1280`**: Top HUD `9%` (`~115 px`) → Panggung `51%` (`~653 px`) → Action Strip `8%` (`~102 px`) → Fan Hand `32%` (`~410 px`).
- **Standar Sentuh & Safe Area Android**:
  - `MIN_LOGICAL_TOUCH_TARGET = 96 px` (`48 dp` pada viewport 360dp); tombol kontrol tepi berjarak minimal `32 px` (`16 dp`) dari batas kiri/kanan layar untuk menghindari *Android back swipe gesture*.
  - Tombol aksi utama berukuran `>= 94–104 px` di zona jempol bawah.
- **Kartu *Icon-Over-Text* & Rendering `Container` Tajam (`60 FPS`)**:
  - Setiap kartu kipas dirender langsung sebagai hierarki Phaser `GameObjects.Container` (menggantikan *RenderTexture baking* sebelumnya untuk mencegah distorsi & kebocoran state), lengkap dengan pembersihan tween dan pelacakan `pointerId` per gestur.
  - Wajah kartu hanya menampilkan Biaya Energi, Judul, Ikon Utama (`68 × 68`), dan Badge Aksi (`SERANG 6` / `PERISAI +6`), sementara deskripsi lengkap tampil secara *progressive disclosure* saat kartu diketuk.
  - Drag kartu memunculkan zona lempar dengan ikon & teks status ganda (`↑ GESER KE ATAS` vs `✓ LEPAS UNTUK MAIN!`) agar aman bagi penderita buta warna.

---

## 6. Sistem Skor, Rank & Kontrak Event I/O

- **Skor Menang**:
  $$\text{Skor} = \max\big(100,\ \text{RewardMenu} + (\text{SisaNyawa} \times 10) + (\text{TotalPerisai} \times 3) - (\text{Giliran} \times 25)\big)$$
  *(Jika kalah, skor = `0`.)*
- **Predikat Rank**: `<= 4` giliran (**BARISTA LEGENDA**), `<= 7` giliran (**PRAMUSAJI ANDAL**), `> 7` giliran (**PEJUANG LEMBUR**), Kalah (**BUTUH KOPI**).
- **Output Event (`brew-brawl:output` / `window.BrewBrawl.onOutput`)**: `game:ready`, `config:swapped`, `shift:started`, `turn:ended`, `shift:completed`.

---

## 7. Studio Workbench Non-IT

- **Akses**: `http://localhost:8080/` membuka **Dev Studio Workbench** dengan 6 area terkategorikan (**Identitas, Portal & Teks** dengan sub-tab *Brand / Portal & Maskot / Teks per Layar*; **Tema, Font & UI** dengan sub-tab *Palet / Tipografi Judul vs Deskripsi / Inspektor Komponen 9-Slice*; **Hero & Kartu**; **Menu & Monster**; **Galeri Gambar & Audio** dengan filter 6 kategori & pencarian; **Aturan & Struk**).
- **Mode Produksi**: `?demo=0` atau tombol **`Mode Produksi`** menyembunyikan seluruh Studio chrome untuk pratinjau layar penuh `9:16` dengan background selaras `render.backgroundColor`.
