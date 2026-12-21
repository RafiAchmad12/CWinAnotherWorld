# UI/UX Simplification Dev Plan — Brew Brawl (3-Second Rule)

> **Status**: `SELESAI (2026-12-21)` — diimplementasikan di `02e4105`, diperkaya font `Fredoka + Nunito` (`cab6b6c`), telemetri IT (`57026df`), Studio non-coder (`1b3b956`), dan prod release gating (`f02fae0`).  
> **Tanggal**: 2026-12-21  
> **Baseline Commit**: `3a9edfd` (`main`)  
> **Tujuan**: Menyederhanakan UI/UX agar **pemain awam (pasca-order di kafe) paham inti permainan dalam 3 detik**, bebas tumpang tindih, minim teks, ramah ikon — **tanpa menghilangkan esensi game maupun fleksibilitas JSON/Dev Studio**.

---

## 1. Ruang Lingkup & Aturan Tetap (Guardrails)

### Dipertahankan Penuh
- **`OrderBoardScene`**: Tetap aktif sebagai pintu konfigurasi event/menu dari tim bisnis klien.
- **Dev Studio Workbench** (`EditorForms.ts`, `DemoBar.ts`): Tetap dipertahankan dan diperbarui agar semua opsi baru bisa diatur non-code.
- **Layout `fan` hand**: Tetap menggunakan tangan kartu kipas (bukan dipaksa ke grid), hanya sudut/jarak/ukuran/ruang bawah dirapikan agar tidak tumpang tindih.
- **Biaya energi bervariasi**: Tetap mendukung kartu biaya `1`, `2`, dst. (tidak dipukul rata).
- **100% agnostik & data-driven**: Semua perilaku & tampilan baru dikendalikan dari `gameconfig/masterconfig.json` dan bertipe aman di `src/game/types/config.ts`.
- **Pure game I/O**: Tanpa currency, wallet, reward economy, IAP, atau backend auth.

### Disempurnakan
- **Auto-End Turn**: Giliran otomatis berakhir (jeda singkat agar animasi bernapas) saat energi habis atau tidak ada kartu yang bisa dimainkan.
- **Minim teks → ikon + angka**: Mengurangi teks penjelasan, helper strip, label pil berlebihan, dan tombol raksasa yang saling berebut ruang.
- **Tipografi pixel asli**: Mengaktifkan `Silkscreen-Bold.ttf` & `Silkscreen-Regular.ttf` yang sudah ada di `public/assets/fonts/`.

---

## 2. Rencana Perubahan Config JSON (`GameConfig`)

Penambahan flag opsional (backward-compatible) pada `ui.layout` dan `rules` — nilai default diatur agar langsung memberi pengalaman "3 detik paham":

| Path Config | Tipe | Default | Fungsi |
| :--- | :--- | :--- | :--- |
| `theme.typography.fontFamily` | `string` | `"Silkscreen"` | Aktifkan pixel font judul/angka (sudah ada di `public/assets/fonts/`). |
| `theme.typography.fontUrl` | `string` | `"./assets/fonts/Silkscreen-Regular.ttf"` | URL font Regular (`BootScene` otomatis memuat `-Bold.ttf` juga). |
| `theme.typography.bodyFontFamily` | `string` | `"Silkscreen"` | Tipografi konsisten untuk teks ringkas. |
| `theme.typography.bodyFontUrl` | `string` | `"./assets/fonts/Silkscreen-Regular.ttf"` | URL font bodi. |
| `ui.layout.title.showGuideAsIcon` | `boolean` | `true` | Jadikan tombol Panduan ikon `?` kecil di sudut atas agar CTA utama tunggal (`MULAI`). |
| `ui.layout.orderBoard.minimalTickets` | `boolean` | `true` | Tiket menu ringkas: Ikon Menu + Nama + Bintang + Sprite Lawan + 1 tombol Play tegas (tanpa *flavor text*). |
| `ui.layout.battle.autoEndTurn` | `boolean` | `true` | Akhiri giliran otomatis saat energi habis / tak ada kartu playable (dengan jeda `autoEndTurnDelayMs`). |
| `ui.layout.battle.autoEndTurnDelayMs` | `number` | `450` | Jeda napas sebelum giliran musuh dimulai otomatis. |
| `ui.layout.battle.cardPlayMode` | `'instant' \| 'inspect'` | `'instant'` | `1-tap` langsung main (drag-up tetap didukung); `'inspect'` mempertahankan mode 2-tap lama. |
| `ui.layout.battle.showPileButtons` | `boolean` | `false` | Sembunyikan pil `Deck` / `Discard` di mode kasual agar kipas kartu lega & tidak tertabrak. |
| `ui.layout.battle.showTurnPill` | `boolean` | `false` | Sembunyikan pil teks `GILIRAN` di Top HUD (diganti glow aktif di kaki Hero/Musuh). |
| `ui.layout.battle.showCoachBanner` | `boolean` | `false` | Nonaktifkan pil teks `coachBanner` yang memantul masuk ke area stage. |
| `ui.layout.battle.showHelperStrip` | `boolean` | `false` | Sudah ada; ubah default ke `false` agar panggung lebih lega. |
| `ui.layout.battle.simpleCardFaces` | `boolean` | `true` | Fokus 3 elemen utama kartu: Orb Biaya + Ikon Besar + Angka Aksi Tebal. |

---

## 3. Fase Eksekusi Bertahap

### Fase 0 — Tipografi Pixel & Sinkronisasi Dokumen
- **File**: `gameconfig/masterconfig.json`, `docs/AUDIT_REPORT.md`
- **Pekerjaan**:
  - Sambungkan `Silkscreen-Regular.ttf` (dan auto-load `Silkscreen-Bold.ttf`) pada `theme.typography`.
  - Pastikan fallback ke `monospace` tetap aman jika font gagal dimuat.
  - Sinkronkan status font di `docs/AUDIT_REPORT.md`.
- **Verifikasi**: Judul, angka HP, angka DMG, orb biaya, dan tombol tampil dengan font `Silkscreen`.

### Fase 1 — Fondasi Config & Kontrol Dev Studio
- **File**: `src/game/types/config.ts`, `src/game/config/ConfigLoader.ts`, `gameconfig/masterconfig.json`, `src/game/ui/editor/EditorForms.ts`
- **Pekerjaan**:
  - Tambahkan tipe & default normalization untuk seluruh flag baru di Bagian 2.
  - Ekspos toggle `autoEndTurn`, `cardPlayMode`, `showPileButtons`, `showTurnPill`, `showCoachBanner`, `simpleCardFaces`, `minimalTickets`, dan `showGuideAsIcon` di Dev Studio agar tim non-code klien tetap bisa mengubahnya per event.
- **Verifikasi**: `npx tsc --noEmit` lulus (`0` error); config lama tanpa field baru tetap ter-normalize tanpa crash.

### Fase 2 — Bedah UI/UX Layar Utama (Hapus Tumpang Tindih & Beban Baca)
- **2A. `TitleScene.ts`**:
  - Jadikan 1 fokus CTA utama (`MULAI`) yang tegas.
  - Jika `showGuideAsIcon: true`, pindahkan Panduan menjadi tombol ikon `?` kecil di sudut atas bersama tombol Suara.
- **2B. `OrderBoardScene.ts`**:
  - Pertahankan alur papan pesanan & scroll kamera.
  - Mode `minimalTickets: true`: tata ulang isi tiket menjadi 4 elemen jernih (**Ikon Menu** | **Nama + Bintang** | **Mini-Sprite Lawan** | **1 Tombol Play Kanan**), stempel centang `✓` untuk tiket selesai, tanpa teks *flavor* panjang.
  - Pastikan batas tap tombol vs area drag/scroll jelas.
- **2C. `BattleScene.ts`** *(titik perubahan utama)*:
  - **Top HUD**: Back (kiri) — Ikon Menu + Nama (tengah) — Sound (kanan). Pil `Turn` disembunyikan bila `showTurnPill: false`.
  - **Action Strip**: Hapus tombol `AKHIRI GILIRAN` raksasa saat `autoEndTurn: true` (hanya muncul bila `autoEndTurn: false`, atau tombol mini darurat bila masih ada sisa energi namun 0 kartu bisa dimainkan). Tampilkan **Orb Energi besar yang menyala** + **badge `2×` kondisional** saja.
  - **Stage**: Hapus `coachBanner` yang memantul masuk panggung bila `showCoachBanner: false`. Pastikan niat musuh ringkas (**1 ikon besar + 1 angka**).
  - **Fan Hand**: Pertahankan kipas `fan`! Kalibrasi `fanCardScale`, `fanSpacingPx`, dan `fanAngleStep` agar orb biaya kiri atas + ikon tengah tiap kartu **selalu terlihat penuh**. Sembunyikan pil `Deck` / `Discard` bila `showPileButtons: false`.
  - **Wajah Kartu & Affordance**: Mode `simpleCardFaces: true` menonjolkan Orb Biaya + Ikon Besar + Angka Aksi; kartu yang energinya tidak cukup otomatis redup (`alpha` turun + posisi sedikit turun), kartu playable terang & sedikit terangkat.
  - **Alur Interaksi**: Mode `cardPlayMode: 'instant'` memainkan kartu langsung pada **1 tap** (drag-up tetap berfungsi). Setelah efek kartu selesai dan tidak ada kartu playable tersisa, `autoEndTurn` otomatis memicu giliran musuh setelah `autoEndTurnDelayMs`.
- **2D. `ResultScene.ts`**:
  - Pertahankan metafora struk thermal & stempel miring.
  - Ringkas isi struk menjadi **3 metrik ikon utama** (`Skor`, `Giliran`, `Sisa HP`), 1 stamp status, 1 CTA utama besar (`LANJUT` / `ULANGI`), dan 1 tombol sekunder kecil kembali ke `OrderBoardScene`.

### Fase 3 — Verifikasi Akhir & Pemolesan Ringan
- Jalankan `npx tsc --noEmit` dan `npm run build-nolog`.
- Uji alur penuh di viewport mobile `9:16` (`360×640` / `720×1280` logis):
  - `Title` → `OrderBoard` → `Battle` → `Auto-End Turn` → `Victory/Defeat` → `Result` → `Next Order` / `Retry`.
  - Uji toggle `autoEndTurn: false` & `cardPlayMode: 'inspect'` dari Dev Studio untuk memastikan backward-compatibility 100%.
- Commit perubahan per fase dengan format Conventional Commits (`feat:`, `fix:`, `docs:`).

---

## 4. Kriteria Sukses ("3-Second Rule" Acceptance Checklist)

- [ ] Tidak ada elemen UI yang saling bertumpuk di `BattleScene` (HUD, stage, energy strip, fan hand).
- [ ] Pemain baru bisa tahu tanpa membaca manual: **mana kartu yang bisa diketuk**, **sisa energi**, **niat musuh**, dan **kapan giliran berpindah**.
- [ ] **1 tap** pada kartu langsung beraksi (di mode default `'instant'`).
- [ ] **Auto-End Turn** berjalan mulus saat energi habis / tidak ada kartu yang terjangkau.
- [ ] `OrderBoardScene` tetap jadi pintu event klien dengan tiket yang bersih dan mudah dipindai.
- [ ] Dev Studio tetap dapat mengatur semua flag baru secara live.
- [ ] `Silkscreen` pixel font aktif dan terbaca tajam di seluruh layar.
- [ ] `npx tsc --noEmit` dan `npm run build-nolog` keluar dengan kode `0`.

---

## 5. Catatan Risiko & Mitigasi

| Risiko | Mitigasi |
| :--- | :--- |
| Auto-End Turn terasa terlalu cepat / memotong animasi kartu | Gunakan `autoEndTurnDelayMs` (`450ms`) yang menunggu `isAnimating` / `resolvePostCardEffects` selesai terlebih dahulu, dan batalkan timer otomatis pada `shutdown`. |
| Perubahan `BattleScene.ts` (2.719 LOC) memicu regresi | Ubah terarah per zona (`TopHUD` → `ActionStrip` → `HandZone` → `CardWidget`), jaga hook Dev Studio (`previewUnitAnim`, `syncConfig`, `jumpToScene`), serta uji build setelah setiap fase. |
| Config lama di `localStorage` user belum punya field baru | `ConfigLoader.ts` menyediakan nilai default aman untuk setiap field opsional baru. |
