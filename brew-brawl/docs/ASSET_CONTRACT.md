# Kontrak Persyaratan & Panduan Produksi Aset — Brew Brawl: Shift Isekai

> **Status Dokumen**: Referensi Teknis & Artistik v1.0 (Berlaku untuk Kanvas Logis `720 × 1280` / `9:16`, Phaser `4.0.0` `pixelArt: true`)  
> **Sumber Kebenaran Data**: [gameconfig/masterconfig.json](../gameconfig/masterconfig.json)  
> **Panduan & Template Prompt Siap Pakai**: [PROMPT_ASSET.md](PROMPT_ASSET.md)

Dokumen ini menjelaskan **apa saja yang bisa dibaca oleh engine Brew Brawl**, **apakah aset non-pixel / AI-generated otomatis terkonversi**, serta **spesifikasi ukuran, margin 9-slice, palet, dan workflow produksi aset** untuk Artist, Desainer UI/UX, maupun tim Non-IT.

---

## 1. Apa yang Bisa Dibaca oleh Engine Game?

Saat booting ([AssetProbe.ts](../src/game/config/AssetProbe.ts) → [PreloadScene.ts](../src/game/scenes/PreloadScene.ts)), game membaca seluruh mapping aset dari `masterconfig.json`:

| Tipe Aset | Lokasi di `masterconfig.json` | Format yang Bisa Dibaca Browser | Mekanisme Fallback Otomatis |
|---|---|---|---|
| **Gambar Statis** (Sprite, Ikon, Backdrop, 9-Slice) | `assets.images.<key>` | `.png` *(disarankan)*, `.jpg`, `.webp`, `blob:`, `data:` | Jika URL kosong / `404` / gagal probe, otomatis pakai pixel matrix atau 9-slice prosedural ([ProceduralAssetGenerator.ts](../src/game/graphics/ProceduralAssetGenerator.ts)). |
| **Spritesheet Animasi** *(opsional)* | `assets.spritesheets.<key>` | `.png` grid seragam (`frameWidth × frameHeight`) + daftar frame animasi (`idle`, `attack`, `hit`, `ko`) | Bila tidak didefinisikan, engine memakai gambar statis di `assets.images.<key>` + tween gerak ringan. |
| **Pixel Matrix Inline** *(opsional)* | `assets.pixelFallbacks.sprites.<key>` | Array string ASCII di dalam JSON (`customPalette` + matrix) | Dipakai jika file PNG eksternal belum tersedia di `public/assets/`. |
| **Musik & SFX** | `assets.audio.<key>` | `.mp3`, `.wav`, `.ogg` *(tergantung dukungan codec WebView)* | Jika file absen/gagal load, otomatis disintesis via Web Audio 8-bit (`lofi_cafe`, `arcade_bright`, `taiko_dojo`). |
| **Font Pixel / Display** | `theme.typography.fontUrl` | `.ttf`, `.woff2` | Jatuh ke `theme.typography.fallbackFont` (`monospace`). |

> **Catatan Penting Probe**: `AssetProbe.ts` melakukan request `HEAD` (atau `GET` fallback) ke setiap URL sebelum memuatnya ke Phaser, dan menolak respons bertipe `text/html` agar server SPA tidak memicu error decode di WebView.

---

## 2. Kesiapan Konversi Aset Non-Pixel / AI-Generated Menjadi Pixel Rendered

**Jawaban Jujur Kondisi Saat Ini: BELUM Otomatis di Runtime Browser.**

Apabila seorang Artist atau pengguna Non-IT memasukkan gambar **non-pixel** (misalnya ilustrasi digital resolusi tinggi `1024 × 1024 px` atau hasil *AI Image Generator* yang memiliki gradasi halus, tepi *anti-aliased*, atau latar belakang putih/hijau):

1. **Apa yang terjadi sekarang di Dev Studio (`Ganti Gambar`)**:
   - Upload lokal di [DemoBar.ts](../src/game/ui/DemoBar.ts) hanya membuat `URL.createObjectURL(file)` (`blob:...`) dan langsung memasukkannya ke `assets.images[key]`.
   - [PreloadScene.ts](../src/game/scenes/PreloadScene.ts) langsung memuat gambar mentah via `this.load.image(key, url)` lalu [ThemedUI.ts](../src/game/graphics/ThemedUI.ts) mengecilkan tampilan dengan `.setDisplaySize(w, h)`.
2. **Dampak visual jika file non-pixel dimasukkan mentah**:
   - **Tidak ada downsampling ke grid piksel (`64×64` / `32×32`)** — gambar tetap beresolusi tinggi dan hanya mengalami *nearest-neighbor decimation* kasar di GPU, menghasilkan piksel berkedip (*shimmering*) dan tidak menyatu dengan sprite piksel lain (*mixels*).
   - **Tidak ada penghapusan background otomatis** — JPG atau PNG tanpa alpha transparan akan tampil sebagai kotak solid menutupi latar panggung.
   - **Tidak ada binarisasi alpha (`0` vs `255`) maupun kuantisasi palet** — tepi halus (*semi-transparent fringe*) tetap terbawa.
   - **URL `blob:` bersifat sementara** — jika `masterconfig.json` diunduh setelah memakai `Ganti Gambar`, URL `blob:` tidak akan terbawa saat dipindahkan ke server/build produksi.

### Solusi Saat Ini (Offline Converter di `pixelengine/`)
Untuk mengubah konsep AI atau gambar non-pixel sebelum masuk ke `public/assets/`, project sudah memiliki alat bantu di `pixelengine/`:
- Gunakan `python pixelengine/studio/extract_palette.py <gambar_konsep> --out <palette.json>` untuk mengekstrak palet 16-bit (`<= 32` warna) sekaligus menyaring background solid/green-screen/magenta.
- Lakukan *downscale nearest-neighbor* + perapian outline 1px di Aseprite ke ukuran target pada Section 3 sebelum menaruh PNG ke `public/assets/`.

---

## 3. Spesifikasi & Ukuran Rekomendasi Setiap Komponen Aset

Semua ukuran di bawah dikalibrasi untuk **kanvas logis `720 × 1280 px`** (`pixelArt: true`, skala bulat `2×`, `3×`, `4×` agar tajam tanpa *mixels* dan **tanpa efek CRT**):

### 3.1 Karakter, Monster, Item & Ikon

| Key / Kategori | Ukuran Kanvas 1× (Wajib) | Ukuran Tampil di Game | Rasio & Alignment | Aturan Piksel |
|---|---|---|---|---|
| **Hero** (`hero_barista`) | **`64 × 64 px`** | `156–164 px` (`~2.5×`–`3×`) | `1:1`, kaki berpijak rata di `y ≈ 58–59` (`pivot [0.5, 0.92]`) | PNG RGBA lossless, alpha `0` atau `255` saja, outline gelap `#1E1410` 1px, maksimal 32 warna. |
| **Monster** (`enemy_*`) | **`64 × 64 px`** | `156 px` (`Battle`), `32–34 px` (`Order`) | `1:1`, menghadap ke kiri (ke arah Hero) atau simetris depan | Hindari detail tipis `1px` melayang; gunakan 3-tone shading cahaya dari kiri-atas (`45°`). |
| **Menu Item** (`menu_*`) | **`32 × 32 px`** | `86 px` (`Order`), `92 px` (`Result`) | `1:1`, terpusat dengan padding tepi `2–3 px` | Siluet mudah dikenali pada ukuran kecil di ponsel (`430px`). |
| **Ikon Kartu** (`card_*`) | **`32 × 32 px`** | `48–54 px` (`Battle`) | `1:1`, padding tepi `2–3 px` | Warna ikon harus kontras di atas kotak latar `#F4E4C8`. |
| **Ikon Intent & Micro HUD** (`intent_*`, `icon_*`) | **`24 × 24 px`** *(atau `16 × 16 px`)* | `22–34 px` | `1:1`, simetris / terpusat | Minimalis, maksimal 4–6 warna agar jelas saat jadi badge HP/energi/bintang. |
| **Brand Logo** (`brand_logo`) | **`120 × 48 px`** *(atau `240 × 96 px`)* | Dinamis di Dev Studio / Title | `2.5 : 1` horizontal | Transparan atau badge berbingkai `#1E1410`. |

### 3.2 Background & Stage

| Key | Ukuran 1× Disarankan | Ukuran Tampil | Rasio | Panduan Komposisi Artistik |
|---|---|---|---|---|
| **`bg_title`** | **`180 × 320 px`** *(atau `360 × 640 px`)* | `720 × 1280 px` (`4×` / `2×`) | **`9 : 16`** | Area atas (`y 0..90` pada 1×) akan tertutup signboard judul; area bawah (`y 255..320`) adalah lantai gelap tenang agar tombol `MULAI SHIFT` & panduan 3 langkah tetap kontras. |
| **`bg_board`** | **`180 × 320 px`** *(atau `360 × 640 px`)* | `720 × 1280 px` | **`9 : 16`** | Gunakan tekstur kayu/papan gelap bernilai rendah kontras agar deretan kartu pesanan `#FFF8EC` langsung menonjol. |
| **`bg_battle`** | **`360 × 275 px`** | `720 × 550 px` (`2×`, `stageHeightRatio: 0.43`) | **`~1.31 : 1`** | **Garis lantai wajib berada di `~72%` tinggi gambar (`y ≈ 198` pada `360×275`)** agar kaki Hero & Monster berpijak tepat di lantai. Area tengah di belakang karakter harus cukup gelap/tenang agar bar HP & nama terbaca. |

### 3.3 Komponen UI 9-Slice (`public/assets/ui/`)

Sistem 9-slice memotong gambar menjadi 9 zona berdasarkan margin `nineSlice: { left, right, top, bottom }` di `masterconfig.json`. **Margin tidak boleh lebih besar dari setengah ukuran file PNG!**

| Key | File PNG | Ukuran Disarankan | Margin `nineSlice` | Syarat Warna & Gaya (*Balatro-Tactile*) |
|---|---|---|---|---|
| **`ui_btn_primary`** | `btn_primary_9slice.png` | `48 × 48 px` | `16, 16, 16, 16` | Sudut terpotong piksel `2px`, outline `#1E1410`, bevel atas terang, bibir bawah tebal, + drop shadow bawah `3px`. |
| **`ui_btn_secondary`** | `btn_secondary_9slice.png` | `48 × 48 px` | `16, 16, 16, 16` | Isi krem `#FFF8EC` agar teks gelap `#2B1B17` kontras. |
| **`ui_btn_endturn`** | `btn_endturn_9slice.png` | `48 × 48 px` | `14, 14, 14, 14` | **WAJIB berdasar putih/krem netral (`#FFFDF7`)** karena Phaser memakai `setTint()` (`MULTIPLY`) untuk mengubah warnanya menjadi Terracotta saat idle dan Hijau saat energi habis! |
| **`ui_btn_hud`** | `btn_hud_9slice.png` | `36 × 36 px` | `10, 10, 10, 10` | Token persegi mini untuk tombol kembali & mute di HUD. |
| **`ui_panel`** | `panel_9slice.png` | `56 × 56 px` | `20, 20, 20, 20` | Latar `#FFF8EC`, outline `#1E1410`, hiasan paku keling sudut opsional di dalam area margin `20px`. |
| **`ui_card_frame`** | `card_frame_9slice.png` | `48 × 48 px` | `12, 12, 12, 12` | Bingkai kartu main bergaya *Balatro* dengan sudut terpotong piksel & bibir shadow bawah. |
| **`ui_receipt_paper`** | `receipt_9slice.png` | `52 × 52 px` | `18, 18, 18, 18` | Warna kertas `#FFFDF7` dengan gerigi struk di tepi atas & bawah. *(Catatan: pola gerigi di zona tengah akan ikut meregang jika margin horizontal diisi gerigi; untuk gerigi seragam di tepi lebar, jaga pola gerigi tetap halus atau buat via overlay terpisah).* |

### 3.4 Tipografi & Audio
- **Font (`assets/fonts/`)**: Format `.ttf` / `.woff2`. Jika memakai font bitmap/pixel (mis. `Silkscreen` atau `m6x11plus`), gunakan ukuran logis **kelipatan genap/integer minimal `16px–18px`** pada kanvas `720×1280` supaya tetap terbaca pada layar ponsel `360–430px` (`~0.55×` skala).
- **Audio (`assets/audio/`)**:
  - **BGM**: `.mp3` atau `.ogg` stereo/mono, *loop-friendly*, dinormalisasi ringan (diatur oleh `audioSettings.bgmVolume` default `0.35`).
  - **SFX**: `.wav` pendek (`< 0.5–1.5 detik`) bebas *trailing silence* di awal file agar sinkron dengan efek *hit-stop* (`60ms`).

---

## 4. Palet Warna Induk (*Master Palette* 16-Bit)

Untuk menjaga seluruh aset dari Artist maupun generator prosedural tetap serasi, gunakan palet baku (lihat juga [PROMPT_ASSET.md](PROMPT_ASSET.md) atau `pixelengine/palettes/brew_brawl_16bit.json` di workspace lokal):
- **Outline Universal**: `#1E1410` (jangan gunakan `#000000` murni pada area dalam)
- **Kertas & Sorotan**: `#FFFDF7`, `#FFF8EC`, `#E2CDAE`
- **Tema Kafe & Aksen**: Terracotta `#D97736`, Vivid Gold `#F2B705`, Coffee `#6B4226`, Plum Malam `#3B2640` / `#26182B`
- **Semantik Kartu & Bar**: Serang `#E05246`, Bertahan `#3B82C4`, Pulih/Matcha `#4EA862`

---

## 5. Cara Memproduksi & Menguji Aset (Workflow Lengkap)

### Jalur A — Produksi Aset via `pixelengine/` *(Tool Internal Lokal, di-gitignore dari Produksi)*
1. Edit atau tambah builder di `pixelengine/studio/` (`builders_sprites.py`, `builders_icons.py`, `builders_ui.py`).
2. Jalankan kompilasi ke `public/assets/`:
   ```bash
   python pixelengine/studio/brew_brawl_assets.py
   ```
3. Jalankan audit QA otomatis (cek seluruh 40 key `masterconfig.json`, `0` piksel semi-transparan, dimensi exact):
   ```bash
   python pixelengine/studio/qa_audit.py
   ```
4. Buka lembar inspeksi `4×` di `pixelengine/previews/` (`characters_4x.png`, `icons_4x.png`, `ui_frames_3x.png`) untuk pemeriksaan visual.

### Jalur B — Produksi Manual oleh Artist (Aseprite / Pixel Editor)
1. Muat palet `pixelengine/palettes/brew_brawl_16bit.json`.
2. Buat kanvas tepat pada ukuran 1× di Section 3 (`64×64`, `32×32`, `24×24`, `360×275`, `180×320`).
3. Matikan *anti-aliasing* pada seluruh kuas, penghapus, dan transformasi.
4. Export sebagai **PNG RGBA 8-bit skala `1×`** (jangan di-upscale ke `512×512` saat menyimpan!) ke folder yang sesuai di `public/assets/`, lalu verifikasi dengan `python pixelengine/studio/qa_audit.py`.

### Jalur C — Dari Konsep AI / Ilustrasi Non-Pixel
1. Simpan gambar konsep mentah di folder kerja sementara (jangan langsung ke `public/assets/`).
2. Ekstrak palet & pisahkan background via `python pixelengine/studio/extract_palette.py <gambar> --out palette.json`.
3. *Downscale* menggunakan mode **`Nearest Neighbor`** ke ukuran 1× target, bersihkan alpha semi-transparan (strict `0` atau `255`), perjelas outline `#1E1410` 1px, baru export ke `public/assets/`.
