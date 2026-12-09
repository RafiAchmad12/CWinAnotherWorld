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
3. **Cafe Flow (`?config=cafe`)**:
   - Title screen renders `Kopi Dimensi` / `BREW BRAWL` / `MULAI SHIFT`.
   - Order Board shows all 3 tasks (`Iced Americano`, `Matcha Latte`, `Butter Croissant`).
   - Battle Arena:
     - Tap card deducts energy & applies effect (`DAMAGE`, `BLOCK`, `HEAL`, `BUFF_NEXT_ATTACK_MULTIPLIER`).
     - `Double Shot` updates attack card preview & triggers `2x` damage on next attack.
     - Tapping Enemy Intent shows tooltip.
     - `AKHIRI GILIRAN` discards remaining hand, runs enemy intent, resets player block (per `resetBlockEachTurn`), increments turn, refills energy to 3, draws up to 4 cards.
     - Winning triggers Brew & Serve payoff + Digital Receipt with rank from `receiptRanks`, marks task complete on Order Board.
4. **Ramen Hot-Swap (`Ramen` preset inside `masterconfig.json` or `?preset=ramen`)**:
   - Switch to `ramen` preset -> renders `Kedai Ramen Isekai` / `BROTH BRAWL`, red/gold palette, 2 tasks (`Tonkotsu Ramen`, `Shoyu Ramen`), `Chashu Boar` and `Nori Kraken` sprites & drops, with zero hardcoded cafe strings leaking.
