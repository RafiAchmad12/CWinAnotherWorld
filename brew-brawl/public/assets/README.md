# Direktori Aset `public/assets/`

Seluruh folder di bawah ini dipetakan langsung oleh [gameconfig/masterconfig.json](../../gameconfig/masterconfig.json) (kontrak rinci di [docs/ASSET_CONTRACT.md](../../docs/ASSET_CONTRACT.md)).
Jika suatu file belum ada, engine otomatis memakai pixel-art & audio 8-bit fallback tanpa error. Anda bisa mengisi atau menukar aset **secara parsial** file demi file.

## Struktur Folder & Spesifikasi Aktual

| Folder | Isi / Kegunaan | Contoh Nama File | Ukuran 1× & Catatan |
|---|---|---|---|
| `branding/` | Logo brand di top bar Dev Studio | `brand_logo.png` | `120 × 48 px`, transparan |
| `backgrounds/` | Latar Title, Order Board, & 5 Stage Biome Battle | `bg_title.png`, `bg_board.png`, `bg_battle.png`, `bg_battle_meadow.png`, `bg_battle_forest.png`, `bg_battle_barren.png`, `bg_battle_volcano.png` | `bg_title` & `bg_board`: `180 × 320 px` (`4×` → `720×1280`). `bg_battle_*`: `360 × 320 px` (`2×` → `720×640`; `bg_battle.png` klasik `360 × 275 px`). |
| `ui/` | Frame 9-slice, Master Card Board, & Portal Sheet | `btn_primary_9slice.png`, `btn_secondary_9slice.png`, `btn_endturn_9slice.png`, `btn_hud_9slice.png`, `panel_9slice.png`, `card_frame_9slice.png`, `receipt_9slice.png`, `card_textures_sheet.png`, `portal_isekai_sheet.png` | 9-slice: `36–56 px` sesuai `nineSlice` di `masterconfig.json`. Kartu *Balatro*: `284 × 190 px` (`4×2` @ `71×95`). Portal biru: `576 × 96 px` (`6` frame @ `96×96`). |
| `characters/hero/` | Sprite tempur, spritesheet 4-state, & portrait portal | `hero_barista.png`, `hero_barista_sheet.png`, `hero_barista_portrait.png` | Statis tempur `64 × 64 px`; spritesheet 4-state `640 × 64 px` (`10` frame); key-art portal non-gameplay `96 × 96 px`. |
| `characters/enemies/` | Sprite statis & spritesheet 4-state monster | `enemy_bean_grizzly*.png`, `enemy_leaf_slime*.png`, `enemy_butter_golem*.png`, `enemy_chashu_boar*.png`, `enemy_nori_kraken*.png` | Statis `64 × 64 px`; spritesheet 4-state `640 × 64 px` (`idle` 0–2, `attack` 3–5, `hit` 6–7, `dead` 8–9), menghadap kiri. |
| `items/` | Ikon menu / produk hasil buruan | `menu_americano.png`, `menu_matcha.png`, `menu_croissant.png`, `menu_tonkotsu.png`, `menu_shoyu.png` | `32 × 32 px`, background transparan |
| `icons/cards/` | Ikon skill kartu | `card_portafilter.png`, `card_steam.png`, `card_tray.png`, `card_apron.png`, `card_doubleshot.png`, `card_quicksip.png` | `32 × 32 px`, background transparan |
| `icons/intents/` | Ikon niat serangan/bertahan monster | `intent_attack.png`, `intent_heavy.png`, `intent_block.png` | `24 × 24 px`, background transparan |
| `icons/ui/` | Ikon HUD & sistem UI | `icon_energy.png`, `icon_shield.png`, `icon_buff.png`, `icon_sound_on.png`, `icon_sound_off.png`, `icon_back.png`, `icon_star_filled.png`, `icon_star_empty.png`, `icon_check.png` | `24 × 24 px`, background transparan |
| `audio/bgm/` | Musik latar loop | `bgm_title.mp3`, `bgm_board.mp3`, `bgm_battle.mp3` | `.mp3` / `.ogg` (fallback synth otomatis bila absen) |
| `audio/sfx/` | Efek suara aksi | `sfx_ui_tap.wav`, `sfx_card_play.wav`, `sfx_hit.wav`, `sfx_enemy_hit.wav`, `sfx_block.wav`, `sfx_buff.wav`, `sfx_heal.wav`, `sfx_serve.wav`, `sfx_victory.wav`, `sfx_defeat.wav` | `.wav` / `.mp3` pendek |
| `fonts/` | Custom display, body & pixel font | `Fredoka-Regular.ttf`, `Fredoka-Bold.ttf`, `Nunito-Regular.ttf`, `Nunito-Bold.ttf`, `Silkscreen-Regular.ttf`, `Silkscreen-Bold.ttf` | `.ttf` / `.woff2` sesuai `theme.typography` (`Fredoka` + `Nunito` default) |

> **Tips Agnostik**: Jika menambah monster, kartu, biome panggung, atau level baru, taruh PNG skala `1×` di folder yang sesuai lalu daftarkan key & URL-nya di `gameconfig/masterconfig.json` (atau edit & simpan langsung via Dev Studio).
