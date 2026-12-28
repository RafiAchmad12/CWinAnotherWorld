# Template Prompt Aset

Gunakan untuk memesan gambar ke artist atau generator gambar. Ukuran dan aturan lengkap ada di [ASSET_CONTRACT.md](ASSET_CONTRACT.md).

## Gaya dasar (tempel di setiap prompt)

```
Low-resolution 8-bit pixel art, flat colour ramps of 3 to 5 tones, no gradients, no material
rendering, no anti-aliasing. Dark #141026 outline around every body part. Shadows shift to blue,
highlights shift to warm yellow. Transparent background. Original design, no existing game characters.
```

Warna utama: malam `#0B1030`, batu `#2C3FA0`, tangga `#2F9BEF`, cahaya pintu `#14D488`, emas `#FFC94A`, jubah `#D13C3C`.

## Hero (120 × 88 per frame)

```
Chibi knight who hunts ingredients for a tavern. Big head, short limbs, cooking pot as helmet,
giant cleaver as sword, pot lid as shield, red cape. Facing right, feet at row 74.
Clip: [idle 8 frames | walk 8 | attack | heavy with long wind-up | guard | hit | cast | cheer | dead | wave]
```

## Monster (120 × 88 per frame)

```
Chibi monster made of [ingredient], [body shape], [one memorable feature]. Facing left, feet at row 74.
Clip: [idle | attack | heavy with long wind-up | guard | hit | dead]
```

## Menu, bahan, ikon kartu (24 × 24, 8 frame)

```
[Item], three-quarter view, readable silhouette at thumb size, 2 texel padding,
8-frame loop with [steam | sparkle | gentle bob].
```

## Ikon UI (16 × 16)

```
[Symbol], front view, at most 6 colours, readable on both dark blue and cream.
```

## Ruang dungeon (144 × 132)

```
Underground dungeon room, brick wall, barred glowing door in the centre, two torches,
empty floor in the lower 40 percent for two fighters. Palette: [blue | green | orange | red].
```

## Menambah konten

Contoh JSON untuk monster, kartu, dan level ada di [MASTER_GAMECONFIG_CONTRACT.md](MASTER_GAMECONFIG_CONTRACT.md) bagian 4.5 dan 4.6.
