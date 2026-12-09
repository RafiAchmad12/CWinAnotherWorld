# Brew Brawl 16-Bit Pixel Asset Studio (`pixelengine/`)

Pipeline produksi aset pixel art 16-bit tanpa dependensi eksternal (Python stdlib murni) yang telah disesuaikan khusus untuk kontrak aset `gameconfig/masterconfig.json` di **Brew Brawl: Shift Isekai**.

## Spesifikasi Aset Baku (Non-CRT, Nearest-Neighbor)

| Kategori | Ukuran 1× | Tujuan Output |
|---|---|---|
| Hero & Monster | `64 × 64 px` | `public/assets/characters/` |
| Item Menu & Ikon Kartu | `32 × 32 px` | `public/assets/items/` & `public/assets/icons/cards/` |
| Ikon Intent & Micro HUD | `24 × 24 px` | `public/assets/icons/intents/` & `public/assets/icons/ui/` |
| 9-Slice UI & Tombol (gaya bevel + drop shadow) | `36–56 px` | `public/assets/ui/` |
| Brand Logo | `120 × 48 px` | `public/assets/branding/` |
| Background Title / Board | `180 × 320 px` (`4×` ke `720×1280`) | `public/assets/backgrounds/` |
| Background Battle Stage | `360 × 275 px` (`2×` ke `720×550`) | `public/assets/backgrounds/` |

## Perintah CLI

```bash
# 1. Kompilasi seluruh aset PNG 1x ke public/assets/ + lembar QA 4x di pixelengine/previews/
python pixelengine/studio/brew_brawl_assets.py

# 2. Audit otomatis (0 anti-aliased alpha, ukuran piksel, kelengkapan key masterconfig.json)
python pixelengine/studio/qa_audit.py

# 3. Jalankan unit & integration test studio
python pixelengine/studio/test_studio.py
```
