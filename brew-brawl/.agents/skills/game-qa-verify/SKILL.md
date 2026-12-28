---
name: game-qa-verify
description: >-
  Use this skill before claiming a feature or build is complete. Covers
  TypeScript strict checks, Vite production build, and live browser QA across
  both cafe and ramen configs.
---

# Brew Brawl Verification & QA Checklist

## 1. Static Checks & Production Build
Run in workspace root:
1. `npx tsc --noEmit` — must exit `0` with zero errors or unused symbols.
2. `npm run build-nolog` — must build `dist/` cleanly with zero Vite/Terser errors.

## 2. Live Browser E2E Verification
Start `npm run dev-nolog` (port `8080`) as a daemon and verify via the `browser` subagent:
1. **Console & Asset Health**: Zero uncaught runtime errors or Phaser missing-texture crashes (procedural fallbacks must cleanly cover absent PNG/WAV files).
2. **Portrait 9:16 Presentation**: Canvas renders crisp pixel aesthetics at `720x1280` aspect ratio with all interactive elements visible and tappable.
3. **Cafe Master Flow (`gameconfig/masterconfig.json`)**:
   - Title screen renders active `meta.brandName` / `meta.gameTitle` (`BREW BRAWL`), hero portal portrait, animated portal ring/sheet, and `TURUN KE DUNGEON`, after the loading story.
   - Order Board shows all 5 merged tasks (`Iced Americano`, `Matcha Latte`, `Tonkotsu Ramen`, `Shoyu Ramen`, `Butter Croissant`) with scrollable list + scrollbar.
   - Battle Arena:
     - Renders dynamic biome background & `ambientFx` per task `stageOverride`, plus arched `fan` card hand (or `grid` if configured).
     - Inspect/play card deducts energy & applies effect (`DAMAGE`, `BLOCK`, `HEAL`, `BUFF_NEXT_ATTACK_MULTIPLIER`).
     - `Double Shot` updates attack card preview & triggers `2x` damage on next attack.
     - Tapping Enemy Intent shows tooltip.
     - `AKHIRI GILIRAN` discards remaining hand, runs enemy intent, resets player block (per `resetBlockEachTurn`), increments turn, refills energy to 3, draws up to 4 cards.
     - Winning triggers Brew & Serve payoff + Digital Receipt with rank from `receiptRanks`, marks task complete on Order Board.
4. **Studio Workbench, Persistence & Prod Toggle (`JSON` / `Simpan` / `Mode Produksi` / `?demo=0`)**:
   - Editing values or adding levels via the 6-area Studio Workbench or `JSON` modal inspector live-updates the preview cleanly, and `Simpan` / `Reset` persist/restore cleanly.
   - In `Pilih` mode, clicking any part of the preview opens its editor; `Mainkan` plays the game.
   - Clicking `Mode Produksi` or loading `?demo=0` hides the Studio Workbench & top bar cleanly for WebView production mode.
