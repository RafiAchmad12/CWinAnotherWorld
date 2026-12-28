# `public/assets/`

Gambar di sini dibuat oleh `tools/pixelforge/` dan dipetakan oleh [masterconfig.json](../../gameconfig/masterconfig.json).
Jangan menyunting PNG langsung bila gambarnya berasal dari PixelForge: ubah sumbernya, lalu jalankan `npm run assets`.
Ukuran dan klip animasi: [docs/ASSET_CONTRACT.md](../../docs/ASSET_CONTRACT.md).

| Folder | Isi |
|---|---|
| `backgrounds/` | Judul, peta, dan lima ruang tempur |
| `branding/` | Lambang |
| `characters/` | Hero dan monster, statis dan sheet |
| `icons/` | Ikon kartu, niat musuh, dan UI |
| `items/` | Menu dan bahan |
| `map/` | Pintu, lantai, tangga, lampu |
| `ui/` | 9-slice, sheet kartu, gerbang |
| `vfx/` | Efek pukulan, pulih, tangkis, serangan berat |
| `story/` | Tokoh dan latar cerita loading |
| `audio/bgm/`, `audio/sfx/` | Musik berlapis dan efek, dibuat `tools/soundforge/` (`npm run audio`) |
| `fonts/` | Font |

File yang hilang diganti gambar atau suara bawaan engine tanpa error.
