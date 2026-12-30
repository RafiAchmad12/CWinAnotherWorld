# Kontrak Aset Brew Brawl

> **Versi**: 2.1 (dungeon chibi, musik berlapis, cerita loading, 2026-12-28)
> **Sumber data**: [gameconfig/masterconfig.json](../gameconfig/masterconfig.json)
> **Template prompt**: [PROMPT_ASSET.md](PROMPT_ASSET.md)

## 1. Aturan gaya

- **Grid rendah.** Satu texel tampil sebagai 5 px logis untuk karakter dan arena, 4 px untuk UI, kartu, ikon, dan peta. Jangan mencampur ukuran texel dalam satu gambar.
- **Warna datar 3 sampai 5 tingkat** per bahan, tanpa gradasi halus dan tanpa tekstur material. Bayangan bergeser ke biru, sorotan bergeser ke kuning.
- **Outline gelap `#141026`** setebal 1 texel di sekeliling tiap bagian tubuh, bukan hanya siluet luar.
- **Proporsi chibi**: kepala sekitar setengah tinggi badan, mata besar, tangan dan kaki pendek.
- **Alpha hanya 0 atau 255** untuk karakter, item, dan ikon.
- Hero menghadap **kanan**, monster menghadap **kiri**.

## 2. PixelForge, mesin aset

Seluruh gambar dibuat oleh `tools/pixelforge/` (Node murni, tanpa dependensi).

| Berkas | Isi |
|---|---|
| `px.mjs` | Kanvas piksel, ramp warna, outline per bagian, rotasi piksel, pose |
| `hero.mjs`, `monsters.mjs` | Karakter dan klip animasinya |
| `items.mjs` | Menu, bahan, ikon kartu, ikon UI, efek |
| `ui.mjs` | 9-slice, sheet kartu, lambang |
| `dungeon.mjs` | Pintu, tangga, lampu, gerbang, latar |
| `build.mjs` | Ekspor PNG dan pencocokan dengan config |

```bash
npm run assets                                 # bangun semua, lalu tulis metadata sheet ke config
node tools/pixelforge/build.mjs hero           # hanya yang namanya mengandung "hero"
node tools/pixelforge/build.mjs --out /tmp/x   # pratinjau tanpa menimpa
npm run assets:check                           # cocokkan sheet dengan config dan periksa batas memori
node tools/pixelforge/build.mjs --sync         # tulis metadata sheet ke config
```

Setelah membangun sebagian gambar saja, jalankan `--sync` lalu `--check`.

### Batas memori: 10 MB

Yang membebani HP adalah ukuran gambar di memori (lebar × tinggi × 4 byte), bukan ukuran file PNG. Seluruh gambar game bersama-sama tidak boleh melewati **10 MB**; `npm run assets:check` gagal bila lewat.

Sheet karakter (`*_pack.png`) disimpan tanpa ruang kosong, dan frame kembar hanya disimpan sekali. Letak setiap frame ada di field `packed` pada config. Field itu ditulis oleh `--sync`, jangan diubah dengan tangan. Gambar `story_fall` dan `story_well` dilepas dari memori setelah cerita loading selesai.

## 3. Ukuran

| Aset | Ukuran frame | Catatan |
|---|---|---|
| Hero dan monster | 120 × 88 | Kaki di baris 74 (`anchorY` 74/88). Ruang kosong dipakai untuk ayunan senjata |
| Potret hero (`hero_barista_portrait`) | 120 × 88 | Klip `idle`, `walk`, `wave`, `cheer` |
| Menu, bahan, ikon kartu | 24 × 24, 8 frame | Klip `idle` |
| Ikon UI dan niat musuh | 16 × 16 | Tidak bergerak |
| Efek (`vfx_*`) | 48 × 48, 6 frame | Klip `play` sekali jalan |
| Kartu (`ui_card_sheet`) | 41 × 55, 4 × 2 | 0 biru, 1 merah, 2 ungu, 3 hijau, 4 toska, 5 merah muda, 6 emas, 7 punggung kartu |
| Gerbang judul (`portal_isekai`) | 76 × 76, 8 frame, 4 kolom | |
| Pintu (`map_door`) | 26 × 49 | Klip `locked`, `idle`, `open`, `cleared`. Daun pintu tetap terlihat di `cleared` |
| Lantai (`map_floor`) | 96 × 96 | Dibalik otomatis untuk lantai ganjil |
| Tangga (`map_stairs`) | 62 × 50 | |
| Cerita loading, tokoh (`story_fall`) | 120 × 88, 32 frame | Klip `gear_0` sampai `gear_5` (atribut bertambah), lalu `land` |
| Cerita loading, sumur (`story_well`) | 90 × 160, 8 frame | Klip `idle` |
| `bg_title`, `bg_board` | 144 × 320 | |
| `bg_battle*` | 144 × 132 | |

### Klip animasi karakter

| Klip | Hero | Monster | Dipakai saat |
|---|---|---|---|
| `idle` | ya | ya | Diam |
| `attack` | ya | ya | Serangan biasa |
| `heavy` | ya | ya | Serangan berat, dengan ancang-ancang |
| `guard`, `hit`, `dead` | ya | ya | Bertahan, kena pukul, kalah |
| `cast`, `cheer`, `walk`, `wave` | ya | tidak | Pulih, menang, berjalan, menyapa |

`attack` dan `heavy` wajib punya `hitFrame`. Engine menahan terjangan agar benturan jatuh tepat di frame itu. Klip yang tidak ada diganti `attack` atau `idle`, jadi sheet sederhana tetap berjalan.

## 4. Kunci lama yang dipertahankan

Kunci seperti `hero_barista`, `portal_isekai`, dan `bg_battle_meadow` tetap memakai nama lama walau isinya kini ksatria, gerbang, dan ruang dungeon. Kunci adalah **slot**, bukan deskripsi gambar. Menggantinya akan merusak config klien yang sudah ada.

## 5. Bila file hilang atau lambat

- File 404 atau rusak: engine menggambar pengganti dan game tetap berjalan.
- File lambat: tetap dimuat, tidak dianggap hilang.
- Bagian peta yang hilang dilewati saja; hanya bila gambar pintu tidak ada, layar pilih level kembali ke daftar tiket.
- Uji dengan `?fallback=1`.

## 6. Mengganti aset sendiri

1. Buat PNG 1× sesuai tabel di atas, tanpa anti-alias.
2. Letakkan di `public/assets/`, lalu daftarkan di `assets.images` atau `assets.spritesheets`.
3. Bila ukuran frame berbeda, ubah `frameWidth`, `frameHeight`, `displayScale`, dan `anchorY`. Untuk sheet kisi biasa, hapus field `packed` (unggahan lewat Studio melakukannya sendiri).
4. Uji di layar 360 × 640.

Gambar AI atau foto tidak dikonversi otomatis. Kecilkan dahulu dengan nearest neighbor, batasi warnanya, dan buang latarnya.

## 7. SoundForge, mesin audio

Semua musik dan efek dibuat oleh `tools/soundforge/`: `dsp.mjs` (instrumen), `songs.mjs` (lagu), `sfx.mjs` (efek), `build.mjs` (ekspor MP3).

```bash
npm run audio                                      # bangun semua
node tools/soundforge/build.mjs bgm_battle_forest  # hanya yang namanya cocok
npm run audio:check                                # cocokkan file dengan config
node tools/soundforge/build.mjs --sync             # tulis daftar audio ke config
```

| Lagu | Tempat | Lapisan |
|---|---|---|
| `bgm_title` | Judul | 1 |
| `bgm_board` | Tangga dungeon | 3 |
| `bgm_battle_meadow` | Gudang Kopi | 3 |
| `bgm_battle_forest` | Gua Teh | 3 |
| `bgm_battle_barren` | Dapur Kaldu | 3 |
| `bgm_battle_volcano` | Oven Raksasa | 3 |
| `bgm_battle` | Arena lain | 3 |
| `bgm_result` | Struk | 1 |

- Lapisan masuk pada panas 0, 0.45, dan 0.85: tenang, seru, membara.
- Semua lapisan satu lagu harus sama panjang dan sama tempo. File diberi bantalan 0,12 detik di awal (`loopStart`) agar sambungan putaran halus.
- Mengganti lagu: taruh `.mp3` atau `.ogg`, daftarkan di `assets.music`. Satu lapisan saja sudah cukup.
- Mengganti efek: `.mp3`, `.ogg`, atau `.wav` pendek di `assets.audio`. Tambahkan `_2`, `_3` untuk variasi.
- Tanpa file, engine memakai synth 8-bit.
