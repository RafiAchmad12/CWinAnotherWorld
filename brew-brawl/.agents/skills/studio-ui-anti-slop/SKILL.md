---
name: studio-ui-anti-slop
description: >-
  Enforces studio-grade dark UI/UX ergonomics and anti-AI-slop rules for Brew
  Brawl's Non-IT Game Workbench, including neutral VS Code Dark palette separation,
  native OS typography with tabular numerals, strict Lucide iconography, and
  progressive 3-tier disclosure for Business & Marketing maintainers.
---

# Studio UI/UX Anti-Slop Guard (Brew Brawl Workbench)

Apply these mandatory rules whenever designing or modifying the Brew Brawl Dev Studio UI (`index.html`, `public/style.css`, `src/game/ui/`):

## 1. Studio vs Game Visual Separation (VS Code Dark Neutral Chrome)
Never tint the Dev Workbench chrome with the game's theme palette (e.g. coffee brown `#120E0C`), so any client theme inside the 9:16 canvas contrasts cleanly:
- **Activity / Nav Rail & Preview Dock**: `#181818`
- **Main Editor Surface**: `#1E1E1E`
- **Elevated Card / Control Surface**: `#252526` (hover `#2A2D2E`, active `#37373D`)
- **Hairline Borders & Dividers**: `1px solid #303033` / `#3C3C3C`
- **Text Hierarchy (Anti-Halation — avoid pure `#FFFFFF` on `#000000`)**:
  - Primary label / value: `#E0E0E0`
  - Body / secondary label: `#CCCCCC`
  - Muted helper / hint: `#9D9D9D`
  - Active selection accent: `#007ACC` / `#3794FF` (or subtle `#094771` fill)

## 2. Native OS Typography + Tabular Numerals
Do **not** load generic external webfont boilerplate (`Inter`, `Roboto`, `Space Grotesk`) for the Studio shell:
- **UI & Controls Stack**: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- **Technical / Numeric / Code Stack**: `Consolas, "SF Mono", "Cascadia Mono", ui-monospace, monospace`
- **Tabular Figures Mandatory**: Apply `font-variant-numeric: tabular-nums` on all numeric steppers, HP/DMG/PTS badges, turn counters, and hex readouts so values never jitter horizontally during live edits.

## 3. Strict Lucide Vector Iconography (Zero Emoji Slop)
- All Studio icons (nav rail, buttons, steppers, delete, upload, preview audio) MUST come from `lucide` via `lucideIcons.ts` with uniform stroke (`1.75px–2px`).
- **Zero Unicode emojis** (`🔥`, `🛡️`, `🚀`, etc.) anywhere in HTML, CSS, or DOM builders.

## 4. Non-IT Progressive Disclosure (3-Tier Hierarchy)
Business & Marketing maintainers must feel comfortable without touching technical internals:
1. **Tier 1 — Visual Selector Cards**: Crisp pixel-art canvas thumbnails with plain names and key metric (`HP 24`, `150 PTS`). Clicking any card **immediately syncs the right Live Device Preview** (e.g. clicking `Matcha Slime` immediately swaps `BattleScene` to `Matcha Slime`).
2. **Tier 2 — Essential Business Fields**: Name, Title, HP, Drop Item, Card Copy, Colors, Switch Toggles (pill switches, not raw tiny checkboxes), and plain helper hints.
3. **Tier 3 — Collapsible `Pengaturan Teknis / Lanjutan` (`<details>`)**: Technical identifiers (`spriteKey`, file paths, scaling multipliers, `hitStopMs`, turn penalties, unlock rules) tucked cleanly inside collapsible drawers, while raw JSON remains behind the header `JSON` button.

## 5. Anti-Slop Surface & Density Rules
- Use crisp purposeful corners (`4px–8px` for tool controls; avoid bubbly pill-on-pill clutter).
- Zero neon ambient glows, zero backdrop blur glassmorphism, and zero gratuitous motion.
- Keep all Studio UI dynamically mounted only in Dev Mode so `?demo=0` Production Mobile WebView ships clean and unaffected.
