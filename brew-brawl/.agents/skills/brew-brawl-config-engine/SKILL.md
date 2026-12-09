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
`masterconfig.json` unifies `shared` defaults with named theme `presets` (`cafe`, `ramen`, or any newly added preset):
- `ConfigLoader.resolveConfigBundle()` deep-merges `shared` + `presets[activeKey]` (and stays backward-compatible with single-preset JSON via `?configUrl=...` or live JSON paste).
- Demo Switcher buttons render dynamically from `presets` (`key`, `label`).
- Normalized `GameConfig` blocks: `meta`, `render`, `theme` (`palette` + `typography`), `assets` (`images`, `spritesheets`, `audio`, `pixelFallbacks`), `audioSettings`, `ui` (`components`, `layout`, `copy`), `rules`, `hero`, `cards`, `enemies`, `tasks`, `receiptRanks`, `defeatRank`.

## 2. Core Battle Rules (Strictly 5 Card Effects & 3 Enemy Intents)
- **Card Effects (`CardEffect[]`)**: ONLY `DAMAGE`, `BLOCK`, `HEAL`, `BUFF_NEXT_ATTACK_MULTIPLIER`, `DRAW`.
- **Enemy Intent (`EnemyIntent[]`)**: ONLY `ATTACK`, `HEAVY_ATTACK`, `BLOCK`. Supports `intentPattern: "SEQUENTIAL" | "RANDOM"`.
- **Dynamic Order Board & Multi-Wave Levels**:
  - Order Board renders any number of `tasks[]` dynamically (scrollable list).
  - Levels with `waves[]` advance seamlessly to the next wave when current enemy reaches 0 HP (applying `healHeroPercent`, `hpMultiplier`, `damageBonus`, and optional `stageOverride` bg/bgm). Victory triggers after the final wave.
  - `unlockRule` controls locked state (`NONE`, `PREVIOUS_TASK`, `TASKS_COMPLETED`).
- **Demo Switcher vs Prod**:
  - `meta.showDemoBar` (and `?demo=1` / `?demo=0` URL override) toggles the top switcher (`Cafe | Ramen | {} JSON`) for presentation vs clean production WebView embedding.
