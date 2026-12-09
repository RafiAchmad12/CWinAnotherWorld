# Rencana Rombak UI/UX: Mobile Fan Hand (*Slay the Spire 2* × *Balatro*)

> **Status**: Rencana Terkunci (Akan dieksekusi pada fase UI/UX berikutnya setelah fitur animasi tempur selesai)  
> **Aset Referensi yang Sudah Siap**: [card_textures_sheet.png](../public/assets/ui/card_textures_sheet.png) (`71 × 95 px` per kartu, `4 × 2` sprite board)

---

## 1. Perubahan Tata Letak *BattleScene* (Dari Grid 2×2 → Arched Fan Hand Mobile)

1. **Proporsi Zona Baru (`720 × 1280` Portrait)**:
   - **Top HUD (~10%)**: Back, Target Order + Wave pill ringkas, Turn badge, Mute toggle.
   - **Panggung Tempur (~50%)**: Diperluas agar animasi *idle, attack, hit, dead* Hero & Monster punya panggung lega (termasuk perbaikan jarak kaki sprite terhadap label nama unit agar tidak bersentuhan).
   - **Action Strip (~8%)**: Deretan Energy Orbs non-tombol di kiri, indikator Draw/Discard mini, dan tombol *Balatro* `AKHIRI GILIRAN` di kanan.
   - **Fan Hand Zone (~32%)**: Mengganti grid 2×2 kaku dengan **kipas kartu melengkung (*parabolic arch*)** untuk 4–5 kartu.

2. **Matematika & Interaksi Mobile Portrait (`9:16`)**:
   - **Kurva Kipas**: Untuk $N$ kartu ($t = i - \frac{N - 1}{2}$):
     - `x = w / 2 + t * 132`
     - `y = baseY + (t * t) * 10`
     - `angle = t * 4.5°`
   - **Tap-to-Inspect → Tap/Drag-to-Play**:
     - Tap/geser pertama mengangkat kartu lurus ke depan (`bringToTop`, `angle = 0`, `y -= 48`, `scale = 1.12`) agar deskripsi terbaca utuh tanpa tertutup kartu sebelah.
     - Tap kedua atau *swipe-up* ke arena mengeksekusi kartu.
   - **Info Puncak Wajib Terlihat Saat Overlap**: Biaya energi (`1`), judul singkat, dan preview efek (`DMG 6` / `BLK +6`) ditempatkan di bagian atas kartu yang selalu menyembul.

---

## 2. Penggantian Tekstur Master Kartu (`card_textures_sheet.png`)

Seluruh frame kartu di `BattleScene` (dan pratinjau kartu di Dev Studio) akan diganti dari kotak 9-slice polos menjadi frame dari **`card_textures_sheet.png` (`71 × 95 px`, skala `~2.5×` = `178 × 238 px`)**:

| Kategori / Kondisi Kartu | Frame dari `card_textures_sheet.png` | Penyesuaian Layout Isi Kartu |
|---|---|---|
| **Attack** (`Portafilter Bash`, `Boiling Steam`) | `card_base_crimson` *(atau `card_steel` untuk senjata logam)* | Header badge energi kanan/kiri atas, ikon `32×32` terpusat di tengah-atas, badge `DMG` tegas di bawah ikon, deskripsi 2 baris di bawah. |
| **Defend** (`Tray Parry`, `Apron Step`) | `card_base_blue` *(atau `card_steel`)* | Menggantikan strip biru datar dengan pita foil biru miring ala *Balatro*. |
| **Utility / Heal** (`Quick Sip`) | `card_glass_mint` *(atau `card_glass_rose`)* | Memanfaatkan siluet chamfer `45°` yang khas agar kartu penyembuh mudah dibedakan seketika. |
| **Buff** (`Double Shot`) | `card_gold` *(atau `card_base_poly`)* | Pelat emas berkilau menandai kartu pengganda serangan spesial. |

---

## 3. Polishing Tambahan yang Ikut Masuk Fase Rombak UI/UX

- **OrderBoardScene**: Penyesuaian tinggi kartu tiket agar tidak terpotong di posisi scroll awal + fade bawah yang lebih halus.
- **ResultScene**: Mengganti tepi gerigi struk dengan pola gerigi yang tidak ikut melar oleh horizontal `NineSlice`.
- **Dev Studio**: Label manusiawi + badge ukuran rekomendasi pada `Gambar & Audio`, auto-sync preview awal sesuai tab aktif, dan opsi *Client-Side Auto-Pixelizer* saat artist mengunggah gambar non-pixel.
