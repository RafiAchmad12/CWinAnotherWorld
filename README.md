# Brew Brawl — Mini-Game Interaktif Pasca-Order untuk Platform Kafe

> **Mini-game kartu kasual (`9:16` Mobile WebView / PWA)** yang dirancang untuk dimainkan pelanggan **sebentar tepat setelah memesan menu** (*aturan 3 detik langsung paham*).  
> Dibangun dengan **Phaser `4.0.0` ("Caladan")**, **TypeScript**, dan **Vite**, dengan arsitektur **100% agnostik & data-driven** melalui satu berkas konfigurasi [`masterconfig.json`](brew-brawl/gameconfig/masterconfig.json).

---

## Ringkasan Eksekutif (Untuk Stakeholder)

| Aspek | Penjelasan Singkat |
| :--- | :--- |
| **Tujuan Produk** | Hiburan singkat **30–90 detik** saat pelanggan menunggu pesanan kafe disiapkan. |
| **Mudah Dipahami (3-Second Rule)** | Pemain langsung paham lewat **ikon + angka besar**, **1-tap main kartu**, dan **ganti giliran otomatis** saat energi habis — tanpa perlu membaca tutorial panjang. |
| **Fleksibel untuk Kampanye / Event** | Seluruh **nama brand, logo, warna, font, menu, monster, tingkat kesulitan, & teks** dapat diubah lewat **Dev Studio (tanpa coding)** atau file JSON. |
| **Aman & Murni (Pure Game I/O)** | Engine **tidak menyimpan** saldo, koin, dompet, voucher, atau login. Semua sistem *reward*, kupon, dan *leaderboard* sepenuhnya berada di kendali **Tim IT Klien** lewat output JSON. |
| **Aman untuk Rilis Produksi** | Pada build produksi (`dist/`), **seluruh tombol Dev Studio & draft lokal diblokir otomatis** agar tidak pernah terlihat oleh pelanggan akhir. |

---

## 1. Alur Pengalaman Pelanggan

```mermaid
flowchart LR
    O["Pelanggan Selesai Order<br/>di Platform Kafe"] --> T["1. Layar Judul<br/>Logo + Portal + Tombol MULAI"]
    T --> B["2. Daftar Pesanan<br/>(Order Board Event Klien)"]
    B --> G["3. Arena Tempur<br/>1-Tap Kartu + Auto-End Turn"]
    G --> R["4. Struk Hasil<br/>Skor + Rank + Stempel"]
    R -->|"Lanjut / Ulangi"| B
    R -.->|"Output JSON<br/>(shift:completed)"| IT["Sistem IT Klien<br/>(Leaderboard / Reward)"]
```

1. **Layar Judul (`TitleScene`)**: Fokus tunggal pada tombol **`MULAI`** dengan maskot interaktif & ikon **`?`** kecil di sudut atas bila pemain ingin melihat panduan.
2. **Daftar Pesanan (`OrderBoardScene`)**: Tiket menu ringkas (ikon menu, nama, bintang kesulitan, mini-sprite lawan, tombol main) — setiap tiket mewakili **1 event/tantangan** yang bisa diatur tim bisnis klien.
3. **Arena Tempur (`BattleScene`)**: Tangan kartu kipas lega (*fan hand*) dengan **biaya energi bervariasi**, wajah kartu **ikon + angka besar**, **1-tap langsung main**, dan **ganti giliran otomatis** begitu energi habis.
4. **Struk Hasil (`ResultScene`)**: Metafora **struk thermal kasir** berisi 3 metrik inti (Menu/Giliran/Skor atau Sisa HP), stempel status, dan tombol **`Lanjut`** / **`Ulangi`**.

---

## 2. Arsitektur Data & Integrasi (Input → Engine → Output)

```mermaid
flowchart LR
    subgraph ClientBiz["Tim Bisnis / Marketing Klien"]
        S["Dev Studio Workbench<br/>(No-Code + Live Preview HP)"]
    end

    subgraph DataIn["Input Konfigurasi"]
        J["masterconfig.json<br/>(Tema, Font, Menu, Kartu, Lawan, Aturan)"]
    end

    subgraph Engine["Brew Brawl Engine (Phaser 4)"]
        L["ConfigLoader & Asset Fallback<br/>(Aman jika aset/audio belum ada)"]
        C["BattleEngine & Scenes<br/>(Murni gameplay & hitung skor)"]
        L --> C
    end

    subgraph DataOut["Output Telemetri JSON"]
        E["Event Bus:<br/>window.BrewBrawl.onOutput<br/>& DOM brew-brawl:output"]
    end

    subgraph ClientIT["Sistem IT Klien"]
        API["Backend / API Klien<br/>(Leaderboard, Statistik, Reward)"]
    end

    S -->|"Simpan / Unduh Config"| J
    J --> L
    C --> E
    E -->|"shift:completed<br/>(Skor, Durasi, Damage, HP)"| API
```

### Pembagian Peran yang Jelas

| Pihak | Tanggung Jawab | Tidak Perlu Menyentuh |
| :--- | :--- | :--- |
| **Tim Bisnis / Non-Coder** | Mengatur event, tema brand, nama menu, tingkat kesulitan, teks promosi, & preset gaya main (*Mode Kasual 3 Detik* vs *Mode Klasik*) lewat **Dev Studio**. | Kode sumber (`src/`), build pipeline, database. |
| **Tim IT Klien** | Memasang WebView/PWA build produksi (`dist/`), mengirim URL config (`?configUrl=`), dan menangkap event `shift:completed` untuk *leaderboard* / *reward*. | Logika pertarungan & animasi Phaser. |
| **Brew Brawl Engine** | Menjalankan mini-game `9:16` secara mulus (`60 FPS`), fallback otomatis bila aset gagal dimuat, dan mengeluarkan metrik matematis akurat. | Wallet, currency, autentikasi, atau API bisnis klien. |

---

## 3. Cara Kerja 1 Ronde Pertarungan (Aturan 3 Detik)

```mermaid
sequenceDiagram
    actor U as Pelanggan
    participant G as Arena Battle
    participant E as BattleEngine
    participant H as Sistem IT Klien

    U->>G: Ketuk 1x Kartu (mis. Serang 6)
    G->>E: Kurangi energi & hitung efek
    E-->>G: Hasil (damage / perisai / heal / 2x)
    G-->>U: Animasi pukulan + suara + angka pop-up

    Note over G,E: Jika energi habis / tak ada kartu terjangkau
    G->>E: Auto-End Turn (jeda ~280ms)
    E-->>G: Aksi lawan (Serang / Tahan)
    G-->>U: Update HP & giliran baru

    alt HP Lawan = 0 (Menang) atau HP Hero = 0 (Kalah)
        E->>H: Emit shift:completed (JSON Telemetri)
        G-->>U: Tampilkan Struk Hasil & Stempel
    end
```

---

## 4. Kontrak Output JSON (Siap untuk Leaderboard & Analitik IT)

Setiap kali pelanggan menyelesaikan 1 ronde, engine memancarkan event **`shift:completed`** melalui `window.BrewBrawl.onOutput(...)` atau `window.addEventListener('brew-brawl:output', ...)`. Tim IT juga dapat melihat & menyalin contoh JSON aslinya langsung dari Dev Studio (**`Alat & Ekspor ▾ → Output Telemetri IT`**).

```json
{
  "configId": "brew-brawl-master-v1",
  "taskId": "task_americano",
  "menuName": "Es Kopi Hitam",
  "enemyNames": ["Beruang Sangrai"],
  "victory": true,
  "wavesCleared": 1,
  "totalWaves": 1,
  "turns": 4,
  "heroHpRemaining": 24,
  "heroMaxHp": 32,
  "heroHpRatio": 0.75,
  "totalDamageDealt": 28,
  "totalDamageBlocked": 12,
  "cardsPlayed": 7,
  "durationMs": 26420,
  "score": 416,
  "rankTitle": "BARISTA LEGENDA",
  "completedTaskIds": ["task_americano"],
  "completedTaskCount": 1,
  "totalTasks": 5,
  "allTasksCompleted": false,
  "endedAt": "2026-12-21T03:00:00.000Z"
}
```

| Metrik Kunci | Kegunaan untuk Tim IT Klien |
| :--- | :--- |
| `score` | Skor akhir pemain (siap untuk papan peringkat / *leaderboard*). |
| `durationMs` | Lama ronde dalam milidetik (*tie-breaker* peringkat & analitik engagement). |
| `turns` & `cardsPlayed` | Mengukur efisiensi bermain & validasi kewajaran skor. |
| `heroHpRemaining` / `heroHpRatio` | Rasio sisa HP (`0..1`) untuk pembobotan lintas level. |
| `totalDamageDealt` / `totalDamageBlocked` | Statistik tambahan untuk ringkasan atau *achievement* di aplikasi klien. |
| `completedTaskCount` / `totalTasks` | Menghitung persentase progres kampanye/event pelanggan. |

---

## 5. Pratinjau Karakter & Aset Visual

- **Tipografi Modern**: Pairing lokal **`Fredoka`** (judul, angka, tombol) + **`Nunito`** (info singkat) — ramah mata di layar HP. Font retro **`Silkscreen`** tetap tersedia sebagai opsi konfigurasi JSON.
- **4 Biome Arena Dinamis**: Padang Rumput (*breeze*), Hutan Magis (*fireflies*), Barren Lands (*dust*), dan Volcano Ridge (*embers*).
- **Animasi 4-State & Audio Fallback**: Spritesheet `idle`, `attack`, `hit`, `dead` untuk Hero & seluruh Monster, efek *hit-stop*, *camera shake*, *knockback*, dan kartu `Container` tajam tanpa *RenderTexture* blur. Dilengkapi *fallback* audio Web Audio 8-bit dengan *alias SFX* & *ducking* otomatis.
- **Splash Awal Cepat**: `BootScene` langsung menampilkan judul & brand saat probe aset berjalan sehingga WebView seluler tidak pernah tampil layar kosong.

| Hero (Portal & Battle) | Monster Bahan Baku |
| :---: | :---: |
| <img src="brew-brawl/public/assets/characters/hero/hero_barista_portrait.png" width="72" alt="Hero Barista Portrait" /> <img src="brew-brawl/public/assets/characters/hero/hero_barista.png" width="64" alt="Hero Barista" /> | <img src="brew-brawl/public/assets/characters/enemies/enemy_bean_grizzly.png" width="64" alt="Bean Grizzly" /> <img src="brew-brawl/public/assets/characters/enemies/enemy_leaf_slime.png" width="64" alt="Matcha Slime" /> <img src="brew-brawl/public/assets/characters/enemies/enemy_chashu_boar.png" width="64" alt="Chashu Boar" /> <img src="brew-brawl/public/assets/characters/enemies/enemy_nori_kraken.png" width="64" alt="Nori Kraken" /> <img src="brew-brawl/public/assets/characters/enemies/enemy_butter_golem.png" width="64" alt="Butter Golem" /> |

---

## 6. Mode Operasi: Development, Staging & Production

| Lingkungan / URL | Perilaku |
| :--- | :--- |
| **`npm run dev-nolog`** (`http://localhost:8080/`) | **Dev Studio aktif otomatis** untuk mengedit & mempratinjau konfigurasi. |
| **Build Produksi `dist/`** (`https://<host-klien>/`) | **100% tampilan game bersih.** Seluruh tombol Studio & draft `localStorage` **diblokir otomatis**. |
| **`?demo=1`** (pada staging) | Membuka Dev Studio secara eksplisit untuk review atau setup event tim klien. |
| **`?demo=0`** (pada dev) | Memaksa tampilan penuh Mode Produksi di mesin lokal. |
| **`?configUrl=./event.json`** | Memuat file konfigurasi kampanye/event eksternal dari server klien. |

---

## 7. Menjalankan Proyek Secara Lokal

```bash
cd brew-brawl
npm install          # Pasang dependensi
npx tsc --noEmit     # Validasi TypeScript strict mode
npm run dev-nolog    # Jalankan Dev Server + Dev Studio (http://localhost:8080/)
npm run build-nolog  # Bangun bundle produksi siap rilis ke brew-brawl/dist/
```

---

## 8. Struktur Repositori & Indeks Dokumentasi

```text
CWinAnotherWorld/
├── README.md                              # Ringkasan stakeholder & panduan integrasi
└── brew-brawl/                            # Proyek utama game (Phaser 4 + TS + Vite)
    ├── gameconfig/masterconfig.json       # Single Source of Truth tema, kartu, monster, level & aset
    ├── public/assets/                     # Aset PNG, spritesheet, biome, kartu, & font (Fredoka/Nunito/Silkscreen)
    ├── src/game/                          # Scenes, BattleEngine, GameStore, AudioManager, & Dev Studio
    ├── docs/                              # Kontrak GDD, Skema JSON, Aset, DevPlan & Laporan Audit
    └── AGENTS.md                          # Panduan & aturan teknis pengembangan
```

- [Game Design Document (GDD)](brew-brawl/docs/GDD.md)
- [Master GameConfig Data Contract](brew-brawl/docs/MASTER_GAMECONFIG_CONTRACT.md)
- [Dev Plan Penyederhanaan UI/UX (3-Second Rule)](brew-brawl/docs/UI_UX_SIMPLIFICATION_DEVPLAN.md)
- [Laporan Audit Menyeluruh](brew-brawl/docs/AUDIT_REPORT.md)
- [Kontrak & Spesifikasi Aset Pixel](brew-brawl/docs/ASSET_CONTRACT.md)
- [Panduan & Template Prompt Aset](brew-brawl/docs/PROMPT_ASSET.md)
- [Panduan Teknis (`brew-brawl/README.md`)](brew-brawl/README.md) & [Daftar Aset (`public/assets/README.md`)](brew-brawl/public/assets/README.md)
