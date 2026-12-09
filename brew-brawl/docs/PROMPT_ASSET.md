# Prompt & Panduan Produksi Aset — Brew Brawl: Shift Isekai

> **Tujuan Dokumen**: Panduan praktis dan *template prompt* siap pakai untuk **Artist**, **Tim Marketing/Non-IT**, maupun **AI Generator** (*Gemini / ChatGPT / PixelLab / Aseprite / Suno*) agar setiap aset baru langsung serasi secara visual, proporsi, dan teknis dengan game **Brew Brawl** tanpa perlu trial-and-error.
>
> **Dokumen Terkait**: Spesifikasi teknis & format baca engine lihat [ASSET_CONTRACT.md](ASSET_CONTRACT.md).

---

## 1. Aturan Wajib (*Golden Rules*) Sebelum Membuat Aset

Setiap aset visual yang dibuat (manual maupun AI) **wajib** mematuhi 6 aturan ini:

1. **Gaya Visual**: 16-bit SNES/GBA modern *cozy café-fantasy*, garis bersih, kontras tinggi, **tanpa efek televisi CRT / scanline / vignette / noise blur**.
2. **Arah Cahaya Baku**: Cahaya datang dari **kiri-atas (`45°`)**, bayangan jatuh ke **kanan-bawah**. Gunakan 3 tingkat warna (*Highlight → Base → Shadow*).
3. **Outline Universal**: Gunakan garis luar gelap espresso **`#1E1410`** selebar `1 px` (hindari `#000000` murni di bagian dalam).
4. **Latar Belakang Sprite/Ikon**: Harus **transparan bersih (`alpha = 0` atau `255` saja, tidak ada pinggiran setengah transparan/buram)**. Jika AI generator tidak mendukung PNG transparan, wajib minta **latar warna solid rata** (mis. `#00FF00` hijau neon atau `#FF00FF` magenta) — **JANGAN pernah minta background kotak catur (*checkerboard*)** karena sering ikut tergambar sebagai piksel!
5. **Skala Piksel Tunggal (*No Mixels*)**: Export file PNG akhir pada **ukuran 1× aslinya** (`64×64`, `640×64`, `96×96`, `576×96`, `284×190`, `32×32`, `24×24`, `360×320`, `180×320`), jangan disimpan sebagai gambar `1024×1024` yang diperkecil paksa dengan anti-aliasing.
6. **Tidak Ada Teks di Dalam Gambar**: Jangan memasukkan teks nama kartu, HP, atau tulisan "BURU!" di dalam gambar sprite/ikon/tombol karena seluruh teks dirender dinamis oleh game.

---

## 2. Master Color Palette (Copy-Paste ke Prompt / Aseprite)

Gunakan palet inti ini agar aset buatan siapa pun langsung menyatu dengan tema **Brew Brawl**:

```text
Outline Ink     : #1E1410 (Espresso dark)
Paper / Foam    : #FFFDF7 (Highlight), #FFF8EC (Cream), #E2CDAE (Shadow)
Terracotta CTA  : #F49856 (Hi), #D97736 (Base), #A4471E (Shadow)
Vivid Gold      : #FFEA6C (Hi), #F2B705 (Base), #BC7C0C (Shadow)
Coffee / Wood   : #9C623C (Hi), #6B4226 (Base), #422513 (Shadow)
Crimson Attack  : #FF7A6C (Hi), #E05246 (Base), #9E2626 (Shadow)
Electric Shield : #6CB2F0 (Hi), #3B82C4 (Base), #225285 (Shadow)
Emerald / Matcha: #7ED08E (Hi), #4EA862 (Base), #2A703E (Shadow)
Cafe Night Wall : #3B2640 (Base), #26182B (Dark)
```

---

## 3. Template Prompt Siap Pakai (Tinggal Ganti Bagian `[...]`)

### Template 1 — Hero / Karakter Pemain (`64 × 64 px`)
Cocok untuk menambah karakter pemain alternatif (mis. Barista, Pastry Chef, Bartender).

```text
Create a crisp 16-bit SNES-style pixel art character sprite of [DESKRIPSI HERO, mis: a cozy fantasy cafe pastry chef wearing a white toque hat and terracotta apron, holding a giant golden whisk].
Requirements:
- Native 64x64 pixel grid aesthetic, integer pixel edges, NO anti-aliasing, NO blur, NO CRT scanlines.
- Character faces slightly right / front-right 3/4 view (standing on the left side of a battle stage).
- Feet planted flat near the bottom center (around y=58 of 64), 4px margin from edges.
- Clean 1px dark espresso outline (#1E1410), 3-tone cel shading with top-left 45-degree lighting.
- Warm cafe-fantasy palette (#FFF8EC, #D97736, #F2B705, #4EA862, #6B4226).
- Isolated on a completely flat solid #00FF00 chroma-key background (NO checkerboard, NO floor shadow, NO text).
```

### Template 1B — Art Portrait Hero Non-Gameplay Layar Portal (`96 × 96 px`) & Spritesheet 4-State (`640 × 64 px`)
- **Portrait Key-Art (`hero_barista_portrait.png` — `96 × 96 px`)**: Sprite statis non-gameplay bergaya *character showcase*; karakter bersandar santai di kanan menggesturkan tangan ke kiri menuju portal biru, bagian bawah (`> 79%` tinggi) terselip di belakang meja counter lengkung. Gunakan pencahayaan rim `#6CB2F0` tipis pada sisi kiri yang menghadap portal.
- **Spritesheet Animasi Tempur (`*_sheet.png` — `640 × 64 px`, `10` frame @ `64 × 64 px`)**: Susun horizontal berurutan tanpa jarak antar sel: frame `0–2` (*Idle*), `3–5` (*Attack* ayunan/terjang), `6–7` (*Hit* tersentak), `8–9` (*Dead/KO* tumbang).

---

### Template 2 — Monster / Boss Bahan Makanan & Minuman (`64 × 64 px`)
Cocok untuk menambah monster baru di `Menu & Monster`. **Wajib menghadap ke kiri** (ke arah Hero).

```text
Create a crisp 16-bit SNES-style pixel art RPG monster sprite of [NAMA & DESKRIPSI MONSTER, mis: a grumpy Caramel Macchiato Slime monster with whipped-cream horns and caramel drizzle armor].
Requirements:
- Native 64x64 pixel grid aesthetic, sharp pixel edges, NO anti-aliasing, NO blur, NO CRT effect.
- Character faces slightly LEFT / front-left 3/4 view (positioned on the right side facing the hero).
- Grounded cleanly near bottom center with 4px outer padding.
- Expressive readable silhouette and glowing eyes, 1px dark espresso outline (#1E1410), 3-tone shading from top-left 45-degree light.
- Vibrant high-contrast colors harmonious with #1E1410, #FFF8EC, #D97736, #F2B705, #6B4226.
- Isolated on a completely flat solid #00FF00 background (NO checkerboard, NO ground cast shadow, NO UI/text).
```

---

### Template 3 — Ikon Menu / Produk Makanan & Minuman (`32 × 32 px`)
Tampil di tiket `OrderBoardScene` dan struk kemenangan `ResultScene`.

```text
Create a crisp 16-bit pixel art food/drink item icon of [NAMA MENU, mis: an iced caramel macchiato in a clear tall cup with whipped cream, caramel swirl, and straw].
Requirements:
- Native 32x32 pixel icon grid, super readable silhouette at small mobile size.
- Centered with 2-3px padding around all sides, NO anti-aliasing, NO blur, NO drop shadow.
- 1px dark espresso outline (#1E1410), top-left 45-degree highlight, rich appetizing colors.
- Isolated on a completely flat solid #00FF00 background (NO checkerboard, NO frame, NO text).
```

---

### Template 4 — Ikon Kartu Skill (`32 × 32 px`)
Tampil di dalam kotak `#F4E4C8` pada setiap kartu tempur di `BattleScene`.

```text
Create a crisp 16-bit pixel art RPG skill icon representing [NAMA & OBJEK SKILL, mis: a pressurized silver espresso steam wand shooting bright steam droplets].
Requirements:
- Native 32x32 pixel grid, bold single focal object (avoid cluttered tiny details).
- Centered with 2-3px outer padding, 1px dark espresso outline (#1E1410), crisp specular shine.
- High contrast against a warm cream card background (#F4E4C8).
- NO text, NO numbers, NO card border, flat solid #00FF00 background only.
```

---

### Template 5 — Ikon Micro HUD & Intent Monster (`24 × 24 px`)
Untuk simbol kecil (`intent_attack`, `intent_heavy`, `intent_block`, `icon_energy`, `icon_shield`, `icon_star_*`).

```text
Create a minimalist 16-bit pixel art UI micro-icon of [SIMBOL, mis: a fiery crimson double-headed battle axe].
Requirements:
- Native 24x24 pixel grid, thick readable shape using at most 4-6 solid colors.
- 1px dark outline (#1E1410), NO gradients, NO anti-aliasing, NO text.
- Flat solid #00FF00 background, centered with 2px padding.
```

---

### Template 6 — Background Biome Pertarungan (`360 × 320 px`) & Layar Penuh (`180 × 320 px`)

**A. Background Biome Tempur (`bg_battle_meadow.png`, `bg_battle_forest.png`, `bg_battle_barren.png`, `bg_battle_volcano.png` — `360 × 320 px`)**
```text
Create a 16-bit pixel art 2D RPG battle stage background depicting [TEMA BIOME, mis: an enchanted twilight forest clearing with mossy trees and glowing blue rune monolith / scorched desert canyon / sunlit grassy meadow / jagged obsidian volcano caldera with lava streams].
CRITICAL LAYOUT RULES:
- Exact 360x320 aspect ratio (scaled 2x cleanly to 720x640), NO characters, NO monsters, NO UI boxes, NO text.
- Ground horizon line MUST sit around y=200 of 320px (~62.5% height), with a rich dark earthy/stone band across y=220..320 so unit names and HP bars stay 100% readable.
- Use crisp layered convex pixel shapes and 16-bit dithering, NO CRT scanlines, NO blur.
```

**B. Background Portal & Order Board (`bg_title.png` / `bg_board.png` — `180 × 320 px`)**
```text
Create a vertical 9:16 16-bit pixel art background of [TEMA: for bg_title, dark plum cafe ceiling & lanterns at top, starry arched cafe window on middle-left behind a portal, and a curved crimson mahogany counter on middle-right above dark wood floorboards].
CRITICAL LAYOUT RULES:
- Exact 9:16 portrait ratio (180x320 native pixel grid).
- For bg_title: leave the top 22% dark and clean for text-only game title typography (no signboard panel), and keep the bottom wood floor dark for the CTA button and 3-step guide.
- NO characters, NO UI buttons, NO text, NO CRT scanlines.
```

---

### Template 7 — Komponen Tombol & Bingkai 9-Slice (`48 × 48 px`)
Untuk tombol/panel UI taktil ala *Balatro* (tanpa CRT).

```text
Create a 48x48 pixel UI 9-slice button/panel tile in Balatro-inspired chunky 16-bit arcade style:
- Pixel-rounded corners (2px corner bevel, NOT sharp 90-degree box), 3px outer border in #1E1410.
- 3px bright highlight bevel along the inside top edge, 5px darker extrusion lip along the inside bottom edge, plus a 3px external drop shadow beneath.
- Color rule:
  * For primaryButton: terracotta #D97736 fill (#F49856 top, #A4471E lip).
  * For secondaryButton / panel / cardFrame: warm cream #FFF8EC fill (#FFFDF7 top, #E2CDAE lip).
  * For endTurnButton (IMPORTANT): use neutral bright cream-white #FFFDF7 fill so the game engine can tint it both terracotta and emerald green cleanly via multiply tint!
- NO text inside the tile, transparent outer corners.
```

---

### Template 8 — Musik Latar (BGM) & Efek Suara (SFX)
Untuk generator audio AI (*Suno / Udio / ElevenLabs / SFXR / Bfxr*):

- **Prompt BGM (`bgm_title.mp3`, `bgm_board.mp3`, `bgm_battle.mp3`)**:
  - *Title / Board*: `"Cozy 16-bit SNES chiptune mixed with warm lo-fi cafe Rhodes piano, 95 BPM, cheerful loopable instrumental, clean mix, no vocals, 30-45 seconds seamless loop."`
  - *Battle*: `"Upbeat energetic 16-bit fantasy RPG battle chiptune with brassy synth lead and punchy snare, 132 BPM, playful tavern brawl vibe, seamless instrumental loop, no vocals."`
- **Aturan SFX (`sfx_*.wav`)**:
  - Durasi singkat `0.15s – 0.8s`, format `.wav` 44.1kHz, **pangkas hening (*silence*) di 0.00s awal** agar pukulan sinkron dengan efek *hit-stop* `60ms`.

---

## 4. Cara Mengolah Hasil AI / Gambar Non-Pixel Menjadi PNG Siap Pakai

Jika aset dihasilkan oleh AI image generator (biasanya keluar sebagai `1024×1024` `.jpg`/`.png`) atau digambar resolusi tinggi, **jangan langsung dipasang ke game** sebelum melewati 4 langkah ini:

1. **Pisahkan Background**:
   - Gunakan tools penghapus latar solid/chroma atau jalankan ekstraktor palet internal (bila tersedia di lingkungan produksi lokal: `python pixelengine/studio/extract_palette.py <file> --out palette.json`).
2. **Perkecil ke Ukuran 1× dengan `Nearest Neighbor`**:
   - Di Aseprite / Photoshop / GIMP, ubah ukuran kanvas ke **`64×64`** (Hero/Monster), **`96×96`** (`hero_barista_portrait`), **`32×32`** (Item/Kartu), **`24×24`** (Micro Icon), **`360×320`** (Biome Battle), atau **`180×320`** (`bg_title`/`bg_board`) menggunakan resampling **`Nearest Neighbor`** (bukan Bicubic/Bilinear!).
3. **Binarisasi Alpha & Rapikan Outline**:
   - Pastikan tidak ada piksel setengah transparan (`alpha` hanya `0` atau `255` — di Aseprite bisa pakai *Posterize Alpha* / *Threshold*).
   - Pertegas garis luar dengan `#1E1410` selebar `1px` dan hapus piksel liar (*orphan pixels*) yang terlepas dari siluet.
4. **Simpan & Uji di Brew Brawl**:
   - Simpan sebagai **PNG RGBA 8-bit skala `1×`** ke folder `public/assets/...` sesuai `masterconfig.json`, atau uji langsung via **`Gambar & Audio → Ganti Gambar`** maupun **`Upload Spritesheet`** di Dev Studio (kini disimpan sebagai `data:` URL dan bisa ditekan **`Simpan`** agar langsung aktif di `Mode Produksi` / `?demo=0`). Untuk build produksi final yang ramping, taruh PNG ke `public/assets/` dan pakai path relatif `./assets/...` di `masterconfig.json`.

---

## 5. Template JSON Siap Pakai Saat Menambah Konten Baru

Jika ingin menambah **1 Monster + 1 Menu Level + 1 Kartu Skill baru** ke `gameconfig/masterconfig.json` (atau lewat Modal `</> JSON` di Dev Studio):

### Tambah Monster Baru (`enemies[]`)
```json
{
  "id": "enemy_caramel_slime",
  "name": "Caramel Slime",
  "title": "Lendir Karamel Gosong",
  "maxHp": 30,
  "spriteKey": "enemy_caramel_slime",
  "dropItemId": "item_caramel",
  "dropItemName": "Sirup Karamel Emas",
  "intentPattern": "SEQUENTIAL",
  "intentLoop": [
    { "type": "ATTACK", "value": 6, "iconKey": "intent_attack", "label": "Tepok Karamel" },
    { "type": "BLOCK", "value": 5, "iconKey": "intent_block", "label": "Lapisan Gula" },
    { "type": "HEAVY_ATTACK", "value": 10, "iconKey": "intent_heavy", "label": "Ledakan Karamel" }
  ]
}
```
*(Jangan lupa daftarkan `"enemy_caramel_slime": "./assets/characters/enemies/enemy_caramel_slime.png"` di blok `assets.images`, serta opsional entri animasi 4-state di `assets.spritesheets` dan `"stageOverride": { "bgKey": "bg_battle_forest", "ambientFx": "fireflies" }` pada item `tasks[]`!)*

### Tambah Kartu Skill Baru (`cards[]`)
```json
{
  "id": "card_milk_foam",
  "name": "Foam Barrier",
  "category": "DEFEND",
  "cost": 1,
  "iconKey": "icon_tray",
  "shortLabel": "BLK +7",
  "description": "Tahan serangan dengan busa susu tebal.",
  "effects": [
    { "type": "BLOCK", "value": 7 }
  ]
}
```
*(Tipe efek yang didukung engine: `"DAMAGE"`, `"BLOCK"`, `"HEAL"`, `"BUFF_NEXT_ATTACK_MULTIPLIER"`, `"DRAW"`.)*
