---
name: brew-brawl-config-engine
description: >-
  Use this skill when designing, parsing, validating, or executing data from
  gameconfig/masterconfig.json, implementing the declarative card/enemy battle
  engine, or testing runtime preset hot-swap.
---

# Brew Brawl Agnostic Config & Rule Engine (`v1.1.0`)

Read [MASTER_GAMECONFIG_CONTRACT.md](../../../docs/MASTER_GAMECONFIG_CONTRACT.md) as the source of truth.

## 1. Unified Master Config (`gameconfig/masterconfig.json`)
`gameconfig/masterconfig.json` is the single master configuration (`schemaVersion: "1.1.0"`) using the Cafe UI theme (`BREW BRAWL`) while merging all Cafe + Ramen menus & monsters (`Iced Americano`/`Bean Grizzly`, `Matcha Latte`/`Matcha Slime`, `Tonkotsu Ramen`/`Chashu Boar`, `Shoyu Ramen`/`Nori Kraken`, `Butter Croissant`/`Butter Golem`):
- `ConfigLoader.resolveConfigBundle()` normalizes the single master JSON (and also supports optional `shared` + `presets` bundles if provided via `?configUrl=...` or live JSON edit), plus merges any newly added asset keys onto saved `localStorage` configs (`brew_brawl_saved_config_v1`).
- `DemoBar` provides the 6-area no-code Studio Workbench on desktop dev mode (`?demo=1` or `meta.showDemoBar`), `JSON` modal inspector, `Reset`, `Simpan` (writes to `localStorage` and `POST /__dev/save-config`), `Unduh Config`, `Mode Produksi`, and dynamically adds preset buttons whenever `presets` has >1 entry.
- Normalized `GameConfig` blocks: `meta`, `render`, `theme` (`palette` + `typography`), `assets` (`images`, `spritesheets` with `idle/attack/hit/dead`, `audio`, layered `music`, `pixelFallbacks`), `audioSettings` (with `heat`), `ui` (`components` including `cardSheet`, `icons`, `loadingStory`, `slots`, `layout` including `title.portal*` & `battle.handMode/fan*`, `copy`), `rules`, `hero` (with optional non-gameplay `portraitKey`), `cards`, `enemies`, `tasks` (with biome `stageOverride.bgKey` + `ambientFx`), `receiptRanks`, `defeatRank`.

## 2. Core Battle Rules (Strictly 5 Card Effects & 3 Enemy Intents)
- **Card Effects (`CardEffect[]`)**: ONLY `DAMAGE`, `BLOCK`, `HEAL`, `BUFF_NEXT_ATTACK_MULTIPLIER`, `DRAW`.
- **Enemy Intent (`EnemyIntent[]`)**: ONLY `ATTACK`, `HEAVY_ATTACK`, `BLOCK`. Supports `intentPattern: "SEQUENTIAL" | "RANDOM"`.
- **Dynamic Order Board & Multi-Wave Levels**:
  - Order Board renders any number of `tasks[]` dynamically (scrollable list).
  - Levels with `waves[]` advance seamlessly to the next wave when current enemy reaches 0 HP (applying `healHeroPercent`, `hpMultiplier`, `damageBonus`, and optional `stageOverride` bg/bgm). Victory triggers after the final wave.
  - `unlockRule` controls locked state (`NONE`, `PREVIOUS_TASK`, `TASKS_COMPLETED`).
- **Demo Switcher vs Prod**:
  - `meta.showDemoBar` (and `?demo=1` / `?demo=0` URL override) toggles between the Studio Workbench (desktop split editor + live preview) and clean Production Mobile/WebView mode (`Mode Produksi`).
