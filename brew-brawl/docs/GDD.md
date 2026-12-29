# Game Design Document (GDD) — Brew Brawl Engine

> **Versi**: `2.1.0` (`2026-12-28`, dungeon chibi, musik berlapis, cerita loading) • **Engine**: Phaser `4.0.0` ("Caladan") + TypeScript + Vite  
> **Target Layar**: Mobile Portrait `9:16` (`720 × 1280` logis, `Phaser.Scale.FIT`) • **Scope**: *Pure Playable Minigame* (Input JSON → Output Gameplay/Events; tanpa ekonomi/wallet/IAP)  
> **Dokumen Terkait**: [MASTER_GAMECONFIG_CONTRACT.md](MASTER_GAMECONFIG_CONTRACT.md) • [ASSET_CONTRACT.md](ASSET_CONTRACT.md) • [AUDIT_REPORT.md](AUDIT_REPORT.md) • [UI_UX_SIMPLIFICATION_DEVPLAN.md](UI_UX_SIMPLIFICATION_DEVPLAN.md) • [UI_UX_RESEARCH_BENCHMARK_AND_IMPROVEMENT_LOG.md](UI_UX_RESEARCH_BENCHMARK_AND_IMPROVEMENT_LOG.md)

---

## 1. High Concept & Arsitektur Agnostik
**Brew Brawl** adalah *turn-based deckbuilder mini-game engine* berorientasi **satu tangan di ponsel (`30–90 detik/sesi`)**. Seluruh tema, nama brand, karakter, kartu, musuh, arena biome, palet, komponen UI 9-slice, tipografi ganda, dan copywriting (bawaan **100% Bahasa Indonesia**) dikendalikan penuh oleh [gameconfig/masterconfig.json](../gameconfig/masterconfig.json).

- **Estetika**: pixel art 8-bit resolusi rendah, karakter chibi, dungeon bawah tanah biru dengan cahaya pintu hijau. Aturan gaya: [ASSET_CONTRACT.md](ASSET_CONTRACT.md).
- **100% Agnostik & Fallback-First**: Tidak ada string domain, warna hex, atau path aset tertanam di `src/`. Jika berkas PNG/WAV/TTF belum ada, engine otomatis merender sprite piksel deterministik & audio 8-bit Web Audio tanpa crash.

---

## 2. Alur Permainan (Loading + 4 Layar)

```mermaid
flowchart LR
    L["Cerita Loading (LoadingStoryScene)"] --> T
    T["1. Gerbang (TitleScene)"] -->|"TURUN KE DUNGEON"| O["2. Tangga Dungeon (OrderBoardScene)"]
    O -->|"Pilih pintu, MASUK"| B["3. Arena (BattleScene)"]
    B -->|"Musuh kalah, bahan diracik"| R["4. Struk (ResultScene)"]
    R -->|"PINTU BERIKUTNYA"| B
    R -->|"KE TANGGA"| O
    B -->|"Nyawa habis"| R
```

**Cerita Loading** (sekitar 6,6 detik): barista jatuh ke dimensi lain dan atributnya berubah bertahap menjadi kesatria, lalu mendarat. Dapat dilewati dengan ketukan setelah aset siap.

1. **Gerbang**: satu tombol utama, menu buruan hari ini, dan maskot yang menyapa saat diketuk. Saat mulai, ksatria berjalan masuk ke gerbang.
2. **Tangga Dungeon**: tiap level adalah pintu di tangga menurun. Lampu hijau menunjukkan tingkat kesulitan. Pintu level yang sudah selesai terbuka dengan daun pintu tetap terlihat. Mengetuk pintu membuat ksatria berjalan ke sana, panel bawah menampilkan menu, lawan, dan skor. `orderBoard.view: "list"` mengembalikan daftar tiket.
3. **Arena**: ketuk kartu untuk bermain, tahan untuk membaca. Satu petunjuk hanya muncul di giliran pertama.
4. **Struk**: brand, menu, rincian skor, rekor baru, dan saran singkat saat kalah.

Progres, skor terbaik, dan pilihan suara tersimpan di perangkat pemain per `configId` (`meta.saveProgress`). Pertarungan yang belum selesai juga tersimpan setiap kali giliran pemain: bila game tertutup, game dibuka lagi langsung di pertarungan itu (paling lama 6 jam, dan hanya bila aturan kartu, musuh, dan level belum berubah).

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
- **Ksatria Dapur** (Pemburu Bahan Tavern), `32` nyawa, senjata *Golok Raksasa*.
- **Dek awal**: 3× Tebas Golok, 2× Perisai Tutup, 1× Uap Mendidih, 1× Takaran Ganda, 1× Seruput Cepat.

### 4.2 Kartu

| Kartu | Kategori | Energi | Efek | Warna |
|---|---|---|---|---|
| **Tebas Golok** | `ATTACK` | 1 | `DAMAGE 6` | merah |
| **Uap Mendidih** | `ATTACK` | 2 | `DAMAGE 11` | ungu |
| **Perisai Tutup** | `DEFEND` | 1 | `BLOCK 6` | biru |
| **Elak Jubah** | `DEFEND` | 1 | `BLOCK 4, DRAW 1` | toska |
| **Takaran Ganda** | `UTILITY` | 1 | `BUFF_NEXT_ATTACK_MULTIPLIER 2` | emas |
| **Seruput Cepat** | `UTILITY` | 1 | `HEAL 6` | merah muda |

### 4.3 Pintu, lawan, dan ruang

| # | Menu | Poin dasar | Lawan (nyawa) | Bahan | Ruang |
|---|---|---|---|---|---|
| 1 | **Es Kopi Hitam** | 150 | Beruang Sangrai (28) | Biji Kopi Murni | `bg_battle_meadow`, `dust` |
| 2 | **Susu Teh Hijau** | 200 | Lendir Teh (24) | Bubuk Teh Hijau | `bg_battle_forest`, `fireflies` |
| 3 | **Mi Kaldu Gurih** | 220 | Babi Panggang (30) | Irisan Daging Empuk | `bg_battle_barren`, `steam` |
| 4 | **Mi Kecap Laut** | 240 | Gurita Nori (26) | Kaldu Laut Dalam | `bg_battle_forest`, `fireflies` |
| 5 | **Roti Mentega** | 300 | Golem Mentega (36) | Adonan Mentega | `bg_battle_volcano`, `embers` |

### 4.4 Serangan berat

Serangan pemain dengan damage `juice.heavyDamageThreshold` ke atas atau yang digandakan, dan niat musuh `HEAVY_ATTACK`, memakai kamera sinematik: arena meredup, kamera mendekat ke penyerang yang ancang-ancang, terjangan, benturan dengan jeda beku, lalu kamera mundur. Hanya tampilan: damage tetap dihitung `BattleEngine`. Mati otomatis saat perangkat meminta gerak minimal, atau dengan `juice.heavyCinematic: false`.

### 4.5 Musik dan suara

- Setiap ruang punya lagu sendiri; judul, tangga, dan struk juga berbeda.
- Lagu pertarungan terdiri dari tiga lapisan (tenang, seru, membara). Lapisan bertambah menurut kesulitan, kedalaman level, ronde terakhir, dan saat nyawa hero atau musuh kritis.
- Efek yang sering terdengar punya beberapa variasi agar tidak monoton.
- Aturan angka: `audioSettings.heat`. Hanya suara: tidak memengaruhi pertarungan.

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
- **Predikat Rank**: ≤ 4 giliran (**PEMBURU LEGENDA**), ≤ 7 giliran (**KSATRIA ANDAL**), ≤ 99 giliran (**PEJUANG GIGIH**), kalah (**BUTUH KOPI**).
- **Output Event (`brew-brawl:output` / `window.BrewBrawl.onOutput`)**: `game:ready`, `config:swapped`, `shift:started`, `turn:ended`, `shift:completed`, `host:action`.

---

## 7. Studio Workbench Non-IT

- **Akses**: `http://localhost:8080/` membuka **Dev Studio Workbench** dengan 6 area terkategorikan (**Identitas, Portal & Teks** dengan sub-tab *Brand / Portal & Maskot / Teks per Layar*; **Tema, Font & UI** dengan sub-tab *Palet / Tipografi Judul vs Deskripsi / Inspektor Komponen 9-Slice*; **Hero & Kartu**; **Menu & Monster**; **Galeri Gambar & Audio** dengan filter 6 kategori & pencarian; **Aturan & Struk**).
- **Mode Produksi**: `?demo=0` atau tombol **`Mode Produksi`** menyembunyikan seluruh Studio chrome untuk pratinjau layar penuh `9:16` dengan background selaras `render.backgroundColor`.

**Edit lewat klik.** Pratinjau punya dua mode: **Pilih** (ketuk bagian mana pun untuk langsung membuka editornya, **← Semua menu** untuk kembali) dan **Mainkan**. Area **Gambar & Audio** memutar tiap lagu pada tingkat Tenang, Seru, dan Membara.

**Semua komponen bongkar pasang.** Menu **Semua Komponen** menjangkau seluruh config (cari, ubah, gandakan, urutkan, lepas), **Susunan Layar** memindah atau melepas elemen tiap layar, dan **Periksa** menandai sambungan yang putus. Jumlah level bebas: tangga memanjang mengikuti daftar level (diuji 150). Rincian field: `MASTER_GAMECONFIG_CONTRACT.md` bagian 4.9.
