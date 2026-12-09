# Direktori Aset `public/assets/`

Seluruh folder di bawah ini dipetakan langsung oleh [gameconfig/masterconfig.json](../../gameconfig/masterconfig.json).
Jika suatu file belum ada, engine otomatis memakai pixel-art & audio 8-bit fallback tanpa error. Anda bisa mengisi aset **secara bertahap (parsial)** file demi file.

## Struktur Folder & Spesifikasi Disarankan

| Folder | Isi / Kegunaan | Contoh Nama File | Ukuran / Catatan |
|---|---|---|---|
| `branding/` | Logo brand pada Title Screen | `brand_logo.png` | Rasio ~2.5:1 (mis. `320x128` px), transparan |
| `backgrounds/` | Latar Title, Order Board, Stage Battle | `bg_title.png`, `bg_board.png`, `bg_battle.png` | `bg_title` & `bg_board`: `720x1280` px (9:16). `bg_battle`: `720x550` px (zona stage) |
| `ui/` | Frame & tombol 9-slice | `btn_primary_9slice.png`, `btn_secondary_9slice.png`, `btn_endturn_9slice.png`, `btn_hud_9slice.png`, `panel_9slice.png`, `card_frame_9slice.png`, `receipt_9slice.png` | Persegi `48x48` atau `64x64` px; cocokkan margin `nineSlice` (`left/right/top/bottom`) di `masterconfig.json` |
| `characters/hero/` | Sprite karakter pemain | `hero_barista.png` | Persegi 1:1 (mis. `128x128` atau `256x256` px), background transparan |
| `characters/enemies/` | Sprite monster | `enemy_bean_grizzly.png`, `enemy_leaf_slime.png`, `enemy_butter_golem.png`, `enemy_chashu_boar.png`, `enemy_nori_kraken.png` | Persegi 1:1 (mis. `128x128` atau `256x256` px), background transparan |
| `items/` | Ikon menu / produk hasil buruan | `menu_americano.png`, `menu_matcha.png`, `menu_croissant.png`, `menu_tonkotsu.png`, `menu_shoyu.png` | Persegi 1:1 (mis. `128x128` px), background transparan |
| `icons/cards/` | Ikon skill kartu | `card_portafilter.png`, `card_steam.png`, `card_tray.png`, `card_apron.png`, `card_doubleshot.png`, `card_quicksip.png` | Persegi 1:1 (mis. `64x64` atau `128x128` px), background transparan |
| `icons/intents/` | Ikon niat serangan/bertahan monster | `intent_attack.png`, `intent_heavy.png`, `intent_block.png` | Persegi 1:1 (mis. `64x64` px), background transparan |
| `icons/ui/` | Ikon HUD & sistem UI | `icon_energy.png`, `icon_shield.png`, `icon_buff.png`, `icon_sound_on.png`, `icon_sound_off.png`, `icon_back.png`, `icon_star_filled.png`, `icon_star_empty.png`, `icon_check.png` | Persegi 1:1 (mis. `64x64` px), background transparan |
| `audio/bgm/` | Musik latar loop | `bgm_title.mp3`, `bgm_board.mp3`, `bgm_battle.mp3` | `.mp3` atau `.ogg` (ubah ekstensi di `masterconfig.json` bila pakai `.ogg`) |
| `audio/sfx/` | Efek suara aksi | `sfx_ui_tap.wav`, `sfx_card_play.wav`, `sfx_hit.wav`, `sfx_enemy_hit.wav`, `sfx_block.wav`, `sfx_buff.wav`, `sfx_heal.wav`, `sfx_serve.wav`, `sfx_victory.wav`, `sfx_defeat.wav` | `.wav` / `.mp3` pendek |
| `fonts/` | Custom pixel / display font | `Silkscreen-Regular.ttf` | `.ttf` / `.woff2` sesuai `theme.typography.fontUrl` |

> **Tips Lego**: Jika ingin menambah monster/menu/kartu baru atau memindahkan lokasi folder, cukup taruh file baru di folder yang sesuai lalu daftarkan key + URL-nya di `gameconfig/masterconfig.json` tanpa mengubah kode `src/`.
