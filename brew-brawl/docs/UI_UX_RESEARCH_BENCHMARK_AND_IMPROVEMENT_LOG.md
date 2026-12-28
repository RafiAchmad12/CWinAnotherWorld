# Riset UI/UX Game Development, Benchmark Audit & Log Improvement — Brew Brawl

> **Tanggal Dokumen**: 2026-12-17 • **Status Eksekusi**: **SELESAI** (Sprint 1–3, overhaul ergonomi mobile `48dp`/`16dp`, lokalisasi penuh Bahasa Indonesia, & penyederhanaan beban kognitif telah diterapkan dan diverifikasi).  
> **Target Platform**: Mobile-Only Portrait WebView (`720 × 1280`, rasio `9:16`, Phaser `4.0.0` "Caladan")  
> **Prinsip Arsitektur**: 100% Agnostik & Config-Driven via `gameconfig/masterconfig.json`  
> **Tujuan**: Menjadikan riset UI/UX game development dari sumber terintegritas sebagai fondasi desain khas **Brew Brawl**, mengaudit seluruh komponen & scene secara objektif dengan skor benchmark, serta menyusun **Log Improvement** terstruktur untuk eksekusi sprint berikutnya.

---

## Bagian 1 — Landasan Riset UI/UX Game Development (Proven Sources)

Bagian ini merangkum 5 pilar standar industri yang terbukti pada pengembangan game mobile, pixel-art, dan *digital card battler*:

### 1.1 Cognitive Science, Usability & Engage-ability — Dr. Celia Hodent (*The Gamer's Brain*)
- **Cognitive Economy & Working Memory**: Memori kerja manusia sangat terbatas. Setiap *cognitive noise* (ikon ambigu, teks terlalu kecil, hierarki rancu, teks panjang saat bertarung) mencuri kapasitas otak dari *core fun* dan memutus *flow*.
- **Sensory & Cognitive Affordances**: Elemen interaktif harus langsung mengomunikasikan fungsinya tanpa perlu manual: tombol harus tampak bisa ditekan (*bevel*, bayangan, kontras); elemen non-interaktif tidak boleh menyerupai tombol (*no false affordances*).
- **Closing the Feedback Loop**: Setiap input harus dibalas dalam hitungan milidetik secara sinkron (visual + audio + micro-motion) agar pemain tidak ragu apakah sentuhannya terbaca.

### 1.2 Mobile Ergonomics & Touch Target Standards — Steven Hoober, Apple HIG & Material Design
- **Thumb Zone (Steven Hoober)**: Riset penggunaan ponsel menunjukkan **49%** pengguna memegang ponsel satu tangan, **36%** menyangga satu tangan dan mengetuk dengan tangan lain, dan **75%+ interaksi digerakkan oleh ibu jari**.
  - **Green Zone (1/3 bawah)**: Area sapuan alami jempol → wajib untuk aksi berfrekuensi tinggi (kartu di tangan, `AKHIRI GILIRAN`, CTA utama).
  - **Yellow Zone (tengah)**: Butuh sedikit peregangan → cocok untuk arena aksi, target tap opsional, dan daftar gulir.
  - **Red Zone (sudut atas)**: Sulit dijangkau satu tangan → tempatkan aksi jarang atau berisiko (tombol Back, Mute, Pengaturan).
- **Touch Target Size & Spacing**:
  - **Apple HIG**: Minimum **`44 × 44 pt`**.
  - **Google Material Design**: Minimum **`48 × 48 dp`** (~7–9 mm fisik).
  - **Realitas Mobile Game**: Ujung ibu jari menempel miring dengan area kontak lebih lebar dibanding telunjuk. Di atas ukuran ~40pt, **jarak antar target (`≥ 8–12 pt`)** dan **invisible hitbox padding** sama pentingnya dengan ukuran visual untuk mencegah *fat-finger mistap* / *rage tap*.

### 1.3 Accessibility & Visual Readability — Game Accessibility Guidelines (GAG) & Xbox Accessibility Guidelines (XAG)
- **Kontras Luminansi (WCAG)**: Minimal **`4.5:1`** untuk teks normal dan **`3.0:1`** untuk teks besar/elemen UI tebal. Teks di atas latar dinamis/ilustrasi wajib diberi panel pelindung (*backing plate*), *drop shadow*, atau *outline/stroke* gelap yang tegas.
- **Redundant Coding (Colorblind-Safe, ~1 dari 12 pria CVD)**: Warna **tidak boleh** menjadi satu-satunya penanda status. Harus selalu dikombinasikan dengan **Bentuk + Ikon + Teks** (mis. Merah + Ikon Pedang + `DMG`, Biru + Ikon Perisai + `BLK`, Emas + Ikon Kilat + `2x`).
- **3-Level Visual Hierarchy Rule**: Maksimal 3 tingkat hierarki visual aktif dalam satu layar (*Primary* → aksi saat ini, *Secondary* → informasi pendukung, *Tertiary* → konteks/metadata).

### 1.4 Digital Card Battler Benchmarks — *Slay the Spire*, *Balatro*, & *Marvel Snap*
- ***Slay the Spire***: Standar emas **Enemy Intent System** (ikon niat + angka eksak di atas kepala musuh) serta posisi **Energy Cost** yang konsisten di pojok kiri atas kartu (mudah dipindai saat kartu saling bertumpuk).
- ***Balatro***: Mengubah UI 2D menjadi objek fisik yang memuaskan (*tactile pop-up* saat kartu dipilih, animasi miring/tilt saat di-hover/drag, pengkodean warna matematika yang tegas, dan perayaan skor bertahap).
- ***Marvel Snap***: Standar emas **Mobile-First Portrait (`9:16`)**: teks kartu dipangkas seminimal mungkin, hierarki vertikal atas-tengah-bawah bersih, kartu di tangan mengipas dinamis, serta pemisahan tegas antara *inspect/staging* dan *commit*.

### 1.5 Pixel Art Typography, 9-Slice Integrity & Game Juice — *Celeste*, *Stardew Valley*, & *Vlambeer*
- **Grid-Lock & Pixel Density Parity**: Font dan komponen UI pixel tidak boleh tercampur antara aset *chunky* (skala `2.5×–3×`) dengan border tipis `1×` atau font sistem *thin* (`monospace`).
- **9-Slice Pixel Alignment**: Saat 9-slice di-stretch, sudut harus tetap utuh; tepi yang memiliki pola berulang (seperti **gerigi kertas thermal**) tidak boleh ditarik lurus (*stretched*) secara horizontal karena akan gepeng menjadi garis datar.
- **Vlambeer ("The Art of Screenshake") & Button Shape Psychology**:
  - Tombol dengan sudut lembut/bevel tebal mengundang *confirm/play*; bentuk tajam memicu kesiagaan/aksi tempur.
  - Setiap interaksi tombol harus memiliki **press state** instan (squash ke bawah + *tint* + SFX) dan aksi tempur memiliki *lunge*, *hit-stop*, *hit-flash*, *knockback*, serta partikel terarah.

---

## Bagian 2 — Translasi Menjadi Ciri Khas Brew Brawl ("Thermal Café & Brass Counter Pixel RPG")

Riset di atas diterjemahkan menjadi **5 Hukum Desain Brew Brawl** yang menjaga identitas unik game kafe isekai sambil tetap **100% agnostik** terhadap `masterconfig.json`:

### 2.1 Lima Hukum Desain Brew Brawl
1. **Hukum Kepadatan Pixel (`2.5×` Parity Law)**  
   Seluruh aset gameplay (`card_textures_sheet` `71×95 → 178×238` = `2.5×`, `hero_barista` `64×64 → 180×180` = `2.8×`) berskala ~`2.5×`. Oleh karena itu, border panel, tombol 9-slice (`48×48`), ikon UI, dan tipografi harus terasa sepadan ketebalannya (border efektif `4–6 px` pada kanvas `720px`, bukan garis tipis `1–2 px`).
2. **Hukum Hitbox Mobile (`≥ 88 px` Logical Law)**  
   Pada layar HP umum (`360–390 px` CSS width), kanvas `720 px` menyusut dengan faktor **`0.50× – 0.54×`**. Artinya:
   - Target `44–48 dp` di layar fisik = **`88–96 px` logis** di kanvas Phaser!
   - Jika tampilan visual tombol dibuat ringkas (mis. `68×68 px` untuk HUD atau `132×34 px` untuk pill Deck), **`input.hitArea` wajib diperluas secara tak terlihat** minimal mencapai `88–96 px` pada sumbu terkecilnya, dengan jarak antar target minimal `16–20 px` logis (`8–10 px` CSS).
3. **Hukum Tipografi & Kontras Thermal Café (`WCAG + Stroke`)**  
   - **Font**: Membutuhkan pixel font tebal berkarakter (*chunky*) untuk judul/angka (`Silkscreen` atau sejenisnya yang sudah terbundel di `public/assets/fonts/`) + font bodi yang jelas untuk deskripsi kartu agar tetap terbaca pada ukuran efektif `7–9 px` CSS di layar HP.
   - **Audit Kontras Aktual Palet `masterconfig.json`** (dihitung langsung dengan rumus luminansi WCAG 2.1):

| Pasangan Token Palet | Hex FG / BG | Rasio WCAG | Status & Aturan Pemakaian |
|---|---|---:|---|
| `textPrimary` di atas `panelBg` | `#2B1B17` / `#FFF8EC` | **15.64 : 1** | **AAA** — Ideal untuk teks bodi & struk. |
| `textLight` di atas `bgStage` | `#FFF8EC` / `#3B2823` | **13.14 : 1** | **AAA** — Ideal untuk HUD & stage gelap. |
| `ink` di atas `accent` | `#1E1410` / `#F2B705` | **9.93 : 1** | **AAA** — Ideal untuk orb energi, rank badge, counter turn. |
| `ink` di atas `cardBuff` | `#1E1410` / `#E09619` | **7.35 : 1** | **AAA** — Sangat jelas untuk badge `2x ATK`. |
| `textMuted` di atas `panelBg` | `#6E5549` / `#FFF8EC` | **6.50 : 1** | **AA+** — Aman untuk subjudul & metadata. |
| `primaryDark` di atas `panelBg` | `#A4471E` / `#FFF8EC` | **5.69 : 1** | **AA** — Aman untuk judul bagian di atas krem. |
| `textLight` di atas `danger` | `#FFF8EC` / `#D94343` | **4.11 : 1** | **AA Large** — Wajib `stroke: ink (3–4px)` untuk teks < 24px. |
| `textLight` di atas `cardDefend` | `#FFF8EC` / `#3B82C4` | **3.84 : 1** | **AA Large** — Wajib `stroke: ink (3–4px)`. |
| `textLight` di atas `cardAttack` | `#FFF8EC` / `#E05246` | **3.64 : 1** | **AA Large** — Wajib `stroke: ink (3–4px)`. |
| `textLight` di atas `primary` | `#FFF8EC` / `#DF6C20` | **3.16 : 1** | **AA Large** — Wajib `stroke: ink (4px)` pada tombol oranye. |
| `primary` di atas `panelBg` | `#DF6C20` / `#FFF8EC` | **3.16 : 1** | **Perhatian** — Terlalu terang untuk teks kecil di atas krem; gunakan `primaryDark` (`5.69:1`)! |
| `textLight` di atas `cardUtility` | `#FFF8EC` / `#49A078` | **3.02 : 1** | **Batas Bawah** — Wajib `stroke: ink` tebal atau ganti teks ke `ink`. |
| `textLight` di atas `success` | `#FFF8EC` / `#4EA862` | **2.80 : 1** | **GAGAL WCAG** tanpa stroke — Gunakan `ink` (`#1E1410`) atau `strokeThickness ≥ 4`! |

4. **Hukum Metafora Diegetik Kafe ("Counter → Tiket → Dapur → Struk")**  
   Setiap layar adalah satu stasiun kerja barista: *Portal Meja Kasir* (`TitleScene`), *Papan Tiket Dapur* (`OrderBoardScene`), *Arena Racik & Pertarungan* (`BattleScene`), dan *Struk Thermal Kasir* (`ResultScene`). Tidak boleh ada elemen UI yang terasa seperti kotak *placeholder* developer di atas dunia kafe tersebut.
5. **Hukum Feedback 3-Saluran (*Triple-Channel Feedback*)**  
   Setiap interaksi bermakna harus memicu minimal 2 dari 3 saluran: **Visual** (squash/tint/particle) + **Audio** (SFX selaras aksi) + **Micro-motion** (recoil/pop/shake), serta siap memanggil `navigator.vibrate?.(...)` opsional untuk haptic ringan di Android WebView.

---

## Bagian 3 — Audit Mendalam & Penilaian Komponen dan Scene

### 3.1 Scorecard Benchmark Keseluruhan

| Dimensi Evaluasi | Skor | Ringkasan Temuan Berbasis Kode |
|---|---:|---|
| **1. Arsitektur & Zona Portrait Mobile** | **8.5 / 10** | Pembagian `BattleScene` (`10% / 50% / 8% / 32%`), dual-gesture touch, dan inertia scroll sudah tepat. |
| **2. Performa Rendering (60FPS Readiness)** | **8.0 / 10** | *Card baking* ke `RenderTexture` & ambient batch loop sudah sangat membaik; masih perlu pooling ringan untuk partikel hit. |
| **3. Kepatuhan Agnostik & Config-Driven** | **9.0 / 10** | Hampir 100% copy, palet, layout, dan maskot dikendalikan `masterconfig.json` (kecuali label `'X'` modal dan beberapa posisi koordinat hardcoded di scene). |
| **4. Konsistensi Bentuk Tombol & 9-Slice** | **5.5 / 10** | Tombol di `OrderBoardScene` masih `Rectangle` manual alih-alih 9-slice; `receipt_9slice.png` terdistorsi memanjang saat ditarik ke `612×970`. |
| **5. Tipografi & Keterbacaan Mobile** | **4.5 / 10** | File `Silkscreen-Regular.ttf` kosong di disk → 100% game jatuh ke font `monospace` generik; kontras `success`/`primary` pada teks putih butuh penyesuaian. |
| **6. Ergonomi Touch Target (`≥ 88px` Logis)** | **6.0 / 10** | CTA utama sudah besar (`548×94`), tetapi tombol sekunder (`68px`), HUD (`68×68`), pile (`132×34`), intent (`136×60`), dan idle bubble (`92×42`) masih di bawah `88px` logis (`< 44px` CSS di HP `360px`). |
| **7. Game Juice, Affordance & Diegetic Polish** | **6.5 / 10** | Animasi kartu & payoff sudah ada, namun elemen HUD target/turn/rank masih berupa `Rectangle` flat polos dan belum ada haptic feedback / *button press squash* seragam di semua elemen tappable. |
| **Skor Rata-Rata Saat Ini** | **6.9 / 10** | **Layak & Fungsional**, dengan potensi besar melonjak ke **9.0+** setelah perbaikan tipografi, konsistensi tombol/9-slice, dan hitbox mobile. |

---

### 3.2 Kritik Detail per Komponen UI

#### A. Bentuk Tombol & Tactile Feedback
| Komponen | Lokasi & Ukuran Logis (Ukuran Fisik @360px) | Kritik Benchmark & Rekomendasi |
|---|---|---|
| `primaryButton` (`Title`, `Result`, `Tutorial`) | `ui_btn_primary` (`48×48` 9-slice) → `548×94` (`274×47px` CSS) | Ukuran & feedback tekan (`pressedScale: 0.96`, `y + 4`) sangat baik. **Cacat**: tekstur `48×48` tidak di-scale pixel-nya (border tipis dibanding kartu `2.5×`). |
| `secondaryButton` (`Title`, `OrderBoard`, `Result`) | `ui_btn_secondary` (`48×48`) → `240–340 × 68` (`120–170 × 34px` CSS) | Tinggi `68px` logis (`34px` CSS) **di bawah standar 44pt/48dp**. Wajib dinaikkan minimal `80–88px` logis atau diberi `hitArea` ekstra. |
| `endTurnButton` (`BattleScene`) | `ui_btn_endturn` (`48×48`) → `264×78` (`132×39px` CSS) | Berada di Green Zone jempol kanan, punya *pulse* hijau saat energi habis (sangat bagus!). Tinggi perlu naik ke `86–88px` logis agar sejajar `44dp`. |
| `hudButton` (`Title` Sound, `Battle` Back/Sound) | `ui_btn_hud` (`36×36`) → `68×68` (`34×34px` CSS) | Visual `68×68` cukup rapi di Red Zone, tetapi **hitbox wajib diperluas ke `92×92`** (`hitArea` tak terlihat) agar tidak memicu *rage tap* saat ingin mute/kembali. |
| Tiket CTA (`OrderBoardScene`) | Raw `Rectangle` (`140×72` / `70×36px` CSS) | **Inkonsisten**: satu-satunya tombol utama yang tidak memakai `createNineSliceButton` / `ui_btn_primary`. Seluruh kartu juga menjadi tombol sehingga tap dan scroll terasa rancu. |
| `idleBubble` (`TitleScene`) & `intentContainer` (`BattleScene`) | `92×42` (`46×21px` CSS) & `136×60` (`68×30px` CSS) | Secara visual mungil (bagus), tetapi tinggi hitArea terlalu sempit untuk jari. Perlu perluasan `hitArea` minimum tinggi `84–88px`. |

#### B. Tipografi & Sistem Teks
1. **Krisis Identitas Font (`monospace` fallback)**: `public/assets/fonts/Silkscreen-Regular.ttf` tidak ada di disk. Seluruh judul (`BREW BRAWL`), angka DMG/HP, label tombol, dan struk memakai `monospace` sistem yang tipis dan tidak kohesif dengan pixel art.
2. **Kontras Warna Tanpa Stroke**:
   - `OrderBoardScene` memakai `color: p.primary` (`#DF6C20`, rasio `3.16:1`) pada `taskBoardTitle` di atas `panelBg` (`#FFF8EC`), dan `TutorialModal` memakainya pada `headerTitle` — lebih aman menggunakan `p.primaryDark` (`#A4471E`, rasio `5.69:1`).
   - Status/Badge `p.success` (`#4EA862`) dengan teks `p.textLight` (`#FFF8EC`) hanya memiliki rasio **`2.80:1`** jika tanpa stroke tebal.
3. **Tabular Numerals & Angka Pertarungan**: Angka dinamis pada HP bar (`32/32`), counter turn (`TURN 1`), dan badge struk akan lebih stabil jika memakai font pixel dengan lebar angka konsisten (*fixed-width digits*).

#### C. 9-Slice Panels & Tepi Gerigi Struk
1. **`receipt_9slice.png` (`52×52`) di `ResultScene`**: Ditarik ke `612×970` (`~12×` lebar). Area tengah horizontal (`16px`) tertarik sepanjang `576px`, membuat detail gerigi kertas di tepi atas/bawah **melar horizontal** dan tidak terlihat seperti kertas sobekan kasir thermal.
2. **Overuse `Rectangle` Flat di HUD**: Target Pill, Turn Pill, Energy Buff Pill, Hero Name Tag, dan Title Micro-Guide masih memakai `Rectangle` polos dengan stroke rata, belum memakai `panel_9slice` atau gaya bevel pixel konsisten.

---

### 3.3 Kritik & Skor per Scene

| Scene | Skor | Kekuatan Saat Ini | Kelemahan Utama yang Perlu Diperbaiki |
|---|---:|---|---|
| **BootScene & PreloadScene** | **6.5 / 10** | Preflight asset probe aman, fallback prosedural zero-crash, *fade-in* sudah ada. | Loading bar masih persegi grafis polos; belum menampilkan `brand_logo` atau animasi ikon cangkir/portal saat loading. |
| **TitleScene** | **7.5 / 10** | Komposisi portal + maskot di counter kuat, maskot interaktif dengan `"..."` → dialog, `brand_logo` terpasang, ada Sound toggle & animasi masuk. | Hitbox `idleBubble` & `soundBtn` `< 88px`; font judul jatuh ke `monospace`; saat `showMicroGuide: false` area bawah CTA (`y: 1120–1260`) terasa agak kosong; belum ada indikator jumlah dialog (mis. `1/3`) atau prompt visual di maskot. |
| **OrderBoardScene** | **6.5 / 10** | Struktur 3-zona (Header/Scroll/Footer), inertia scroll mulus, pemisahan label `SELESAI` & `ULANGI`. | Tombol `ULANGI`/`BURU!` masih `Rectangle` manual (bukan 9-slice); tombol footer tinggi `68px` (`34px` CSS); tidak ada badge *High Score* / *Best Rank* per order untuk memicu *replayability*; header `taskBoardTitle` pakai `primary` (`3.16:1`). |
| **BattleScene** | **7.5 / 10** | Zona portrait ideal, *card baking* ke `RenderTexture` 60FPS, *ground shadows*, hero buff badge, *drop zone* visual, konfirmasi keluar, pile peek modal, dan payoff *Brew & Serve* ber-animasi. | Ukuran visual kartu (`178×238`) + deskripsi 3 baris dengan `monospace` masih terasa padat; tombol `endTurn` (`78px`), `hudButton` (`68px`), dan `pile` (`34px`) butuh perluasan `hitArea` `≥ 88px`; HP bar masih *snap* instan tanpa animasi *delayed damage bar* (bar putih/kuning susut); belum ada *haptic pulse* saat impact/play card; energy orb bertabrakan jika `maxEnergy > 4`. |
| **ResultScene** | **7.0 / 10** | Metafora struk kasir kuat, progres shift (`X/5`), stempel miring `SIAP SAJI!`, tombol lanjut order berikutnya langsung, dan anti-overflow baris kanan. | `receipt_9slice` geriginya melar horizontal; tidak ada animasi *count-up* skor (efek *Balatro* / mesin kasir yang memuaskan); `rankBox` masih kotak kuning polos; tidak ada catatan/highlight rekor baru (*Best Turn* / *No-Damage Bonus*). |
| **TutorialModal** | **7.5 / 10** | 4-step jelas, mendukung swipe horizontal, diagram memakai ikon kartu asli dari `config.cards`, 100% config-driven. | Tombol navigasi bawah `68px` (`34px` CSS); tombol `X` (`68×56`) kecil untuk jari; slide visual masih statis tanpa animasi kecil (*micro-demo* kartu/intent bergerak). |

---

## Bagian 4 — Log Improvement Prioritas (Setelah Riset UI/UX)

Berikut daftar perbaikan terstruktur yang siap dieksekusi pada sprint berikutnya, tetap tunduk pada aturan **100% agnostik & dikendalikan `masterconfig.json`**:

### Prioritas P0 — Fondasi Tipografi, Ergonomi Sentuh & Kontras (Dampak Tertinggi)
| ID | Target | Deskripsi Improvement | Benchmark Acuan |
|---|---|---|---|
| **UX-01** | `public/assets/fonts/` + `masterconfig.json` | Bundel pixel font asli yang mendukung penuh karakter Latin (`Silkscreen-Regular.ttf` / `PressStart2P` atau pixel font readable untuk header & angka + font bodi pixel-friendly yang bersih) agar game tidak jatuh ke `monospace` OS. | Pixel Typography & Brand Cohesion |
| **UX-02** | `ThemedUI.ts`, `TitleScene`, `OrderBoardScene`, `BattleScene`, `ResultScene`, `TutorialModal` | Terapkan **Hukum Hitbox Mobile (`≥ 88 px` Logis)**: perluas `input.hitArea` minimal `88×88` pada `hudButton`, `pile` pills, `intentContainer`, `idleBubble`, serta naikkan tinggi tombol sekunder/navigasi/End Turn ke `80–88 px` logis. | Steven Hoober, Apple HIG (`44pt`), Material (`48dp`) |
| **UX-03** | `masterconfig.json` + `OrderBoardScene`, `TutorialModal`, `BattleScene` | Perbaiki pasangan kontras lemah: ubah judul di atas `panelBg` dari `primary` (`3.16:1`) ke `primaryDark` (`5.69:1`), dan pastikan seluruh teks di atas `success` (`2.80:1`) / `cardUtility` (`3.02:1`) memakai warna `ink` (`#1E1410`) atau `strokeThickness ≥ 4`. | WCAG 2.1 / GAG (`4.5:1` & `3.0:1`) |

### Prioritas P1 — Konsistensi Komponen, 9-Slice & Diegetic Polish
| ID | Target | Deskripsi Improvement | Benchmark Acuan |
|---|---|---|---|
| **UX-04** | `ResultScene.ts` | Perbaiki tepi gerigi Struk Thermal: gunakan *tiled/repeated* pixel serrated edge (pola gerigi berulang di atas & bawah struk dengan `TileSprite` atau prosedur grid) agar tepi struk tajam tanpa ikut melar oleh `NineSlice`. | Pixel 9-Slice Integrity & Diegetic Receipt |
| **UX-05** | `OrderBoardScene.ts` | Ganti tombol CTA `Rectangle` manual pada setiap tiket order dengan komponen berbasis `createNineSliceButton` (`primaryButton` / `secondaryButton` mini) agar konsisten dengan seluruh tombol game, dan pisahkan area klik CTA vs drag area agar scroll bebas *flicker*. | Celia Hodent (Consistent Affordance) |
| **UX-06** | `BattleScene.ts` | Tambahkan **Trailing Damage Bar** (lapisan putih/kuning di belakang fill HP Hero & Enemy yang menyusut dengan *tween* `350ms` setelah hit) untuk meningkatkan kejelasan besaran damage yang masuk (*feedback loop*). | Vlambeer Game Juice & STS Readability |
| **UX-07** | `BattleScene.ts` | Buat **Energy Orbs dinamis & aman overflow**: jika `maxEnergy > 4`, atur jarak/baris orb atau tampilkan orb tunggal + angka besar (`3/3`) agar tidak pernah menabrak `buffPillContainer`. | Dynamic Agnostic Layout |
| **UX-08** | `ThemedUI.ts` + `BattleScene.ts` | Tambahkan **Optional Haptic Feedback Bridge** (`navigator.vibrate?.(...)` yang dikendalikan flag `rules.juice.hapticsEnabled` di `masterconfig.json`) saat card play, crit hit, dan victory payoff di mobile WebView. | Mobile Tactile Microinteractions |
| **UX-09** | `PreloadScene.ts` | Upgrade layar loading: tampilkan `brand_logo` berdenyut pelan + label status loading agnostik dari `masterconfig.json` di atas progress bar berbingkai `panel_9slice` (bukan kotak grafis polos). | First Impression & Brand Continuity |

### Prioritas P2 — Retention, Micro-Animations & Juiciness Lanjutan
| ID | Target | Deskripsi Improvement | Benchmark Acuan |
|---|---|---|---|
| **UX-10** | `ResultScene.ts` | Tambahkan **Score Count-Up Animation** (angka skor berhitung cepat `0 → total` diiringi bunyi *tick* kasir / chiptune) dan highlight kondisi bonus (mis. tanpa kehilangan HP / turn cepat). | Balatro Tactile Reward & Retention |
| **UX-11** | `OrderBoardScene.ts` & `GameStore.ts` | Simpan dan tampilkan **Best Rank / Best Score** per task selama sesi pada tiket yang sudah `SELESAI`, memberi alasan kuat bagi pemain untuk menekan tombol `ULANGI`. | Replayability & Mastery Loop |
| **UX-12** | `TitleScene.ts` | Tambahkan indikator halaman kecil di sudut expanded bubble maskot (mis. `1/3`) dan animasi *ambient steam* tipis di cangkir kopi di atas meja counter merah agar scene terasa hidup tanpa menambah beban CPU. | Micro-storytelling & Cozy Atmosphere |
| **UX-13** | `BattleScene.ts` | Tambahkan **Card Tap Preview Highlight** di Stage saat kartu Attack/Defend di-inspect: munculkan *preview badge* di atas target (mis. `-12` berkedip di HP Enemy atau `+6` biru di Shield Hero) sebelum kartu dilepas. | Slay the Spire / Balatro Clarity of Action |
| **UX-14** | `TutorialModal.ts` | Tambahkan animasi ringan pada diagram slide (mis. ikon kartu berdenyut/bergeser naik pada slide 2, ikon intent bergoyang pada slide 3) serta perbesar tombol `X` hitbox menjadi `88×88`. | Active Visual Onboarding |
| **UX-15** | `masterconfig.json` + `ThemedUI.ts` | Uji **Grayscale & Squint Accessibility Pass** setelah font pixel terpasang, memastikan semua badge HUD (`Target`, `Turn`, `Rank`) memakai 9-slice / sudut konsisten alih-alih `Rectangle` polos. | GAG Accessibility Verification |

---

## Ringkasan Langkah Eksekusi yang Disarankan
1. **Sprint 1 (P0)**: Pasang font pixel di `public/assets/fonts/` → Terapkan `Hukum Hitbox ≥ 88px` di seluruh tombol/ikon interaktif → Perbaiki 3 pasangan kontras WCAG di `masterconfig.json` & scene.
2. **Sprint 2 (P1)**: Perbaiki gerigi struk `ResultScene` + seragamkan tombol 9-slice di `OrderBoardScene` + tambahkan *trailing HP damage bar*, *energy overflow guard*, dan *haptic hook* opsional.
3. **Sprint 3 (P2)**: Tambahkan *score count-up*, *Best Rank* di Order Board, *damage preview* di stage saat inspect kartu, dan animasi diagram tutorial.

---

## Bagian 5: Perombakan Dungeon Chibi (2026-12-28)

| Masalah | Perubahan |
|---|---|
| Teks di layar 360 px terlalu kecil | Teks penting minimal 22 px logis, angka energi dan skor lebih besar |
| Pilih level terasa seperti daftar admin | Tangga dungeon dengan pintu, ksatria berjalan ke pintu pilihan |
| Semua serangan terasa sama | Serangan berat punya ancang-ancang, zoom, benturan, dan jeda beku |
| Kartu mirip satu sama lain | Enam warna bingkai, satu per kartu |
| Skor tidak dijelaskan | Rincian skor di struk, tanda rekor baru, saran saat kalah |
| Progres hilang saat dimuat ulang | Tersimpan di perangkat per `configId` |
| Aset lambat dianggap hilang | Aset lambat tetap ditunggu, gambar cadangan hanya untuk file yang gagal |

### Lanjutan hasil QA (2026-12-28)

| Masalah | Perubahan |
|---|---|
| Musik dan efek terasa tipis dan sama di semua tempat | Lagu per ruang dengan tiga lapisan yang memanas, 45 file efek dengan variasi |
| Pintu level yang selesai tidak terlihat | Daun pintu tetap tampil saat terbuka |
| Loading hanya berupa bar | Cerita barista jatuh dan berubah menjadi kesatria |
| Editor sulit dicari | Klik bagian di pratinjau untuk langsung membuka editornya |

**Belum terbukti:** apakah pelanggan baru paham tanpa bantuan. Uji dengan lima orang, catat waktu ke kartu pertama, jumlah yang selesai satu pintu, dan apakah mereka bisa menjelaskan niat musuh.
