# Game Design Document (GDD) — Brew Brawl: Shift Isekai

> **Versi**: `1.2.0` (Finalisasi Sprint UI/UX & Biome) • **Engine**: Phaser `4.0.0` ("Caladan") + TypeScript + Vite  
> **Target Layar**: Mobile Portrait `9:16` (`720 × 1280` logis, `Phaser.Scale.FIT`) • **Scope**: *Pure Playable Minigame* (Input JSON → Output Gameplay/Events; tanpa ekonomi/wallet/IAP)  
> **Dokumen Terkait**: [MASTER_GAMECONFIG_CONTRACT.md](MASTER_GAMECONFIG_CONTRACT.md) • [ASSET_CONTRACT.md](ASSET_CONTRACT.md) • [UI_UX_OVERHAUL_PLAN.md](UI_UX_OVERHAUL_PLAN.md)

---

## 1. High Concept & Arah Visual
**Brew Brawl: Shift Isekai** adalah minigame *casual turn-based deckbuilder* tempat seorang barista/pramusaji memasuki portal dimensi biru di kafenya untuk memburu monster bahan baku demi menyelesaikan tiket pesanan pelanggan.

- **Estetika**: 16-bit pixel art *cozy café-fantasy* berpalet hangat (`<= 32` warna, tanpa efek CRT/blur), memadukan tombol taktil & kartu *Balatro* (`71 × 95 px`) dengan tangan kartu kipas (*Fan Hand*) ala *Slay the Spire*.
- **100% Agnostik & Fallback-First**: Seluruh teks, palet, statistik, kartu, monster, biome, dan aset dikendalikan oleh [gameconfig/masterconfig.json](../gameconfig/masterconfig.json), dengan fallback pixel prosedural & Web Audio 8-bit otomatis bila berkas aset eksternal tidak ada.

---

## 2. Alur Permainan (*Core Loop*)

```mermaid
flowchart LR
    T["1. Layar Portal\n(TitleScene)\nHero + Portal Biru"] -->|"Tap Portal / MULAI SHIFT"| O["2. Papan Pesanan\n(OrderBoardScene)\nPilih Tiket Menu"]
    O -->|"Tap BURU!"| B["3. Arena Tempur\n(BattleScene)\nFan Hand + Biome Dinamis"]
    B -->|"HP Musuh = 0\n(Brew & Serve Payoff)"| R["4. Struk Shift\n(ResultScene)\nSkor, Rank & Progres"]
    R -->|"AMBIL TASK LAIN"| O
    B -->|"HP Hero = 0"| R
```

1. **Layar Portal (`TitleScene`)**: Judul tipografi murni `BREW BRAWL` melayang di atas kafe malam (`bg_title`), **Hero key-art portrait** bersandar di meja counter lengkung merah sebelah kanan sambil menggesturkan pemain masuk ke **portal dimensi biru** animasi 6-frame di sebelah kiri.
2. **Papan Pesanan (`OrderBoardScene`)**: Daftar tiket menu harian (*scrollable*) menampilkan ikon menu, bintang kesulitan (`1–3`), pratinjau monster & HP, hadiah poin, serta status (`BURU!` / `SELESAI` / `TERKUNCI`).
3. **Arena Tempur (`BattleScene`)**: Pertarungan giliran berbasis energi melawan monster bahan makanan di biome arena hidup (dengan efek ambien bergerak), diakhiri animasi *KO/Dead* dan bahan jatuh ke ikon menu (*Brew & Serve Payoff*).
4. **Struk Penyelesaian (`ResultScene`)**: Kertas struk ringkasan hasil shift (menu, monster, total turn, sisa HP, skor, dan predikat rank).

---

## 3. Mekanik Pertarungan & Aturan (*Rules*)

| Parameter | Nilai Default (`masterconfig.json`) | Perilaku di Engine (`BattleEngine`) |
|---|---|---|
| **Energi per Giliran** | `3` (`maxEnergyPerTurn`) | Terisi penuh tiap awal giliran pemain. |
| **Ukuran Tangan & Dek** | `4` kartu ditarik (`handSize`), maks `4` (`maxHandSize`), dari `8` kartu awal | Sisa kartu di akhir giliran masuk ke tumpukan buang (`discardRemainingHandOnEndTurn: true`); jika dek habis, tumpukan buang dikocok ulang. |
| **Perisai (*Block*)** | Reset Hero: `true` / Reset Musuh: `false` | Block Hero habis di awal giliran Hero berikutnya; Block Monster bertahan hingga ditembus damage. |
| **Efek Kartu Inti (5 Tipe)** | `DAMAGE`, `BLOCK`, `HEAL`, `BUFF_NEXT_ATTACK_MULTIPLIER`, `DRAW` | Buff pengganda (`2x ATK`) berlaku pada serangan pertama setelah buff aktif lalu kembali ke `1x`. |
| **Intent Musuh (3 Tipe)** | `ATTACK`, `HEAVY_ATTACK`, `BLOCK` | Pola `SEQUENTIAL` (berurutan) atau `RANDOM`; intent berikutnya selalu ditampilkan di atas monster & dapat di-tap untuk tooltip. |
| **Multi-Wave *(Opsional)*** | `waves[]` per task | Mendukung pertarungan beruntun dalam 1 shift dengan `hpMultiplier`, `damageBonus`, dan `healHeroPercent` antar wave. |

---

## 4. Konten Aktif: Hero, Kartu, Monster & Biome

### 4.1 Hero
- **Pramusaji (*Head Server*)** — `32 HP` maks, senjata *Portafilter Hammer*.
- **Dek Awal (`8` kartu)**: `3× Portafilter Bash`, `2× Tray Parry`, `1× Boiling Steam`, `1× Double Shot`, `1× Quick Sip`.

### 4.2 Katalog Kartu (`6` Kartu)

| Kartu | Kategori | Energi | Efek | Badge | Frame Kartu (`card_textures_sheet.png`) |
|---|---|---|---|---|---|
| **Portafilter Bash** | `ATTACK` | `1` | `DAMAGE 6` | `DMG 6` | Crimson Ribbon (`#1`) |
| **Boiling Steam** | `ATTACK` | `2` | `DAMAGE 11` | `DMG 11` | Crimson Ribbon (`#1`) |
| **Tray Parry** | `DEFEND` | `1` | `BLOCK 6` | `BLOCK +6` | Blue Ribbon (`#0`) |
| **Apron Step** | `DEFEND` | `1` | `BLOCK 4` + `DRAW 1` | `BLOCK +4` | Blue Ribbon (`#0`) |
| **Double Shot** | `UTILITY` | `1` | `2×` Damage serangan berikutnya | `NEXT 2X` | Golden Crema (`#6`) |
| **Quick Sip** | `UTILITY` | `1` | `HEAL 6` HP | `HEAL +6` | Matcha Glass (`#3`) |

### 4.3 Pesanan (*Tasks*), Monster & Biome Arena Dinamis

| # | Pesanan | Hadiah Dasar | Monster & HP | Drop Bahan | Biome Arena & Efek Ambien (`stageOverride`) |
|---|---|---|---|---|---|
| **1** | **Iced Americano** | `150 PTS` | **Bean Grizzly** (`28 HP`) | *Biji Espresso Murni* | **Padang Rumput** (`bg_battle_meadow` • `breeze`: awan & daun terbang) |
| **2** | **Matcha Latte** | `200 PTS` | **Matcha Slime** (`24 HP`) | *Bubuk Ceremonial Matcha* | **Hutan Magis** (`bg_battle_forest` • `fireflies`: rune glow & kunang-kunang) |
| **3** | **Tonkotsu Ramen** | `220 PTS` | **Chashu Boar** (`30 HP`) | *Irisan Chashu Empuk* | **Barren Lands** (`bg_battle_barren` • `dust`: panas horizon & sapuan debu) |
| **4** | **Shoyu Ramen** | `240 PTS` | **Nori Kraken** (`26 HP`) | *Kaldu Shoyu Laut Dalam* | **Hutan Magis** (`bg_battle_forest` • `fireflies`) |
| **5** | **Butter Croissant** | `300 PTS` | **Butter Golem** (`36 HP`) | *Adonan Mentega Emas* | **Volcano Ridge** (`bg_battle_volcano` • `embers`: lava jatuh & bara api naik) |

*(Tersedia juga biome klasik `bg_battle` — Interior Kafe Malam dengan `ambientFx: "steam"` di Dev Studio.)*

---

## 5. UI/UX & Game Feel (*BattleScene*)

- **Proporsi Portrait `720 × 1280`**: Top HUD `10%` (`128 px`) → Panggung Tempur `50%` (`640 px`) → Action Strip `8%` (`102 px`) → Fan Hand `32%` (`410 px`).
- **Tangan Kartu Kipas (*Fan Hand*)**:
  - Kartu disusun pada lengkungan parabolik (`x = w/2 + t·132`, `y = baseY + t²·10`, `angle = t·4.5°`, jarak otomatis memadat saat `>= 5` kartu), dengan orb biaya energi & judul di tepi atas agar tetap terbaca saat bertumpuk.
  - **Interaksi**: Pada layar sentuh (*touch*), tap ke-1 mengangkat & meluruskan kartu sambil menggeser tetangganya; tap ke-2 atau geser/tarik kartu ke atas (`dy < -95` / melewati batas hand) memainkan kartu. Pada desktop mouse, hover mengangkat kartu dan klik/drag mengeksekusi kartu.
- **Animasi & Feedback Tempur (*Juice*)**:
  - Setiap unit tempur memakai spritesheet 4-state (`640 × 64 px`, 10 frame): `idle` (`0–2`), `attack` (`3–5`), `hit` (`6–7`), `dead` (`8–9`).
  - Efek pukulan: `hitStopMs: 60`, `knockbackPx: 18`, `cameraShake: 0.008` (`120 ms`), flash putih `TintModes.FILL`, partikel piksel, dan angka kerusakan melayang (`CRIT -12!` dll).

---

## 6. Sistem Skor, Rank & Kontrak Event I/O

- **Skor Menang**:
  $$\text{Skor} = \max\big(100,\ \text{RewardMenu} + (\text{SisaHP} \times 10) + (\text{TotalBlock} \times 3) - (\text{Turn} \times 25)\big)$$
  *(Jika kalah, skor = `0`.)*
- **Predikat Rank**:
  - Menang dalam `<= 4` turn: **BARISTA LEGENDA**
  - Menang dalam `<= 7` turn: **PRAMUSAJI ANDAL**
  - Menang `> 7` turn: **SURVIVOR LEMBUR**
  - Kalah: **BUTUH ESPRESSO**
- **Output Event (`brew-brawl:output` / `window.BrewBrawl.onOutput`)**: `game:ready`, `config:swapped`, `shift:started`, `turn:ended`, `shift:completed`.

---

## 7. Dev Studio & Alur Konfigurasi Non-IT

- **URL Mode**: Default (`http://localhost:8080/`) membuka **Dev Studio Workbench** (`Brand & Teks`, `Tema & Warna`, `Hero & Kartu`, `Menu & Monster`, `Gambar & Audio`, `Aturan & Struk` + Live Device Preview); `?demo=0` atau tombol **`Mode Produksi`** membuka tampilan WebView `9:16` penuh.
- **Persistensi**: Tombol **`Simpan`** menyimpan editan form/JSON & gambar lokal (`data:` URL) ke `localStorage` (`brew_brawl_saved_config_v1`) dan menulis ke `gameconfig/masterconfig.json` saat dev server berjalan (`POST /__dev/save-config`), sementara `Reset` memulihkan `masterconfig.json` asli.

---

## 8. Backlog Sprint Lanjutan *(Di Luar Sprint Ini)*
- Polish tinggi tiket & gradasi fade scroll pada `OrderBoardScene`.
- Perombakan tepi gerigi non-stretch pada struk kertas thermal `ResultScene`.
- Opsi *Client-Side Auto-Pixelizer* di Dev Studio untuk gambar non-pixel.
