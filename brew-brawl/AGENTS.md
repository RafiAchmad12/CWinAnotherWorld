# Brew Brawl — Project Guidelines

## 1. Tech Stack & Commands
- **Engine**: Phaser `4.0.0` ("Caladan") — **NOT Phaser 3**. Always verify signatures against `node_modules/phaser/types/phaser.d.ts` before using unfamiliar APIs.
- **Language**: TypeScript (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`).
- **Bundler**: Vite (`vite/config.dev.mjs`, `vite/config.prod.mjs`).
- **Safe Dev/Build Commands**:
  - Typecheck: `npx tsc --noEmit`
  - Dev server (no telemetry): `npm run dev-nolog` (port `8080`)
  - Prod build (no telemetry): `npm run build-nolog`
  - Art: `npm run assets` / `assets:check`; audio: `npm run audio` / `audio:check` (never hand-edit generated PNG/MP3 files)

## 2. Scope: Pure Game Creation (Input-Output Only)
- Focus strictly on the **playable minigame** (Loading Story -> Title/Portal -> Order Board -> Turn-Based Battle Arena -> Brew & Serve Payoff -> Digital Receipt/Result).
- **No business/economy side**: Do NOT implement currencies, wallets, balances, voucher redemption, IAP, authentication, or backend commerce APIs.
- Treat `gameconfig/*.json` as the **input** contract and gameplay state / result summary (score, turns, rank, completed tasks, clean callback/event hooks) as the **output**.

## 3. 100% Agnostic & Data-Driven Architecture
- **Zero hardcoded domain data in `src/`**: Never hardcode brand names, UI text/copy, hex palette colors, card names/stats, monster names/stats, or asset paths inside scenes or systems.
- All visuals, layout tokens, rules, copywriting, cards, enemies, tasks, and ranks must be read from the active `GameConfig` resolved out of `gameconfig/masterconfig.json` (single unified Cafe-themed master JSON fusing Cafe + Ramen items/monsters, with optional `?configUrl=...`, `?demo=0|1`, and runtime hot-swap via `window.BrewBrawl`).
- **Fallback-First Asset Loading**: Every image, 9-slice UI texture, font, and audio key referenced in `assets` must gracefully fall back to procedurally generated pixel-art/CanvasTextures or Web Audio 8-bit synthesis if external files are absent or fail to load. Never let missing files crash WebView.

### Modular Component Rule (standing)
- **Every part of the game is a plug-and-unplug component** that can be edited, added or removed from JSON and from the Studio editor. New features are not done until both work.
- On-screen elements get an entry in `src/game/config/componentSlots.ts` and go through `applySlot`/`trackSlots` (`src/game/graphics/ComponentSlots.ts`).
- Every new on-screen element must be clickable in the Studio preview: slots get `fields` in `componentSlots.ts`, content gets `tagComponent()` (`src/game/graphics/StudioPick.ts`) with a matching case in `src/game/ui/editor/pickTargets.ts`.
- New config fields need a default in `ConfigLoader.ts`; removing any component (or leaving a dangling id) must never crash. Report broken links in `ConfigAudit.ts`.
- Content lists have no fixed length: the stair map must stay smooth with 100+ levels (only nearby floors are drawn).

## 4. Git Workflow (Conventional Commits)
- **Auto-commit every completed, verified change** using standard Conventional Commits prefixes (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`, `test:`, `style:`) with a concise imperative description.
- Always run `npx tsc --noEmit` and `npm run build-nolog` before committing code changes.

## 5. Phaser 4 ("Caladan") API Guardrails
- **Hit Flash / Fill Tint**: `setTintFill()` is removed in Phaser 4. Use `obj.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL)` and reset with `obj.clearTint()`.
- **Coordinates**: `Phaser.Geom.Point` is removed; use `Phaser.Math.Vector2`.
- **9-Slice UI**: `scene.add.nineslice(x, y, key, frame, width, height, left, right, top, bottom)` supports `setTint`, `setTintMode`, `setSlices`, `tileX`, `tileY`.
- **Pixel Art**: Respect `render.pixelArt` from config; keep logical resolution `720x1280` (9:16 portrait) with `Phaser.Scale.FIT` and `Phaser.Scale.CENTER_BOTH`.

## 6. Relevant Project Skills & Agents
- Skills in `.agents/skills/`: `phaser4-caladan-dev`, `brew-brawl-config-engine`, `game-qa-verify`.
- Custom Agents in `.agents/agents/`: `phaser-architect`, `pixel-audio-crafter`, `game-qa-verifier`.
