---
name: phaser4-caladan-dev
description: >-
  Use this skill whenever implementing or modifying Phaser 4.0.0 scenes, GameObjects,
  NineSlice UI, procedural pixel-art CanvasTextures, camera/hit-stop juice, or
  Web Audio 8-bit fallback synthesis in Brew Brawl.
---

# Phaser 4.0.0 ("Caladan") Development Guide for Brew Brawl

## 1. Key Phaser 4 Differences (Verified vs `node_modules/phaser/types/phaser.d.ts`)
- **Imports**: Use named imports (`import { Scene, Game, Scale, AUTO, TintModes, Math as PhaserMath } from 'phaser'`) or `import * as Phaser from 'phaser'`.
- **Fill Tint (Hit Flash)**: `setTintFill()` is deprecated/void in Phaser 4. Use:
  ```ts
  sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
  // Reset:
  sprite.clearTint();
  ```
- **NineSlice**:
  `this.add.nineslice(x, y, textureKey, undefined, width, height, leftWidth, rightWidth, topHeight, bottomHeight)`
  Supports `.setTint(color)`, `.setTintMode(...)`, `.clearTint()`, `.setSlices(...)`, `.setInteractive()`.
- **Procedural Canvas Textures**:
  Use `this.textures.createCanvas(key, width, height)` (check `!this.textures.exists(key)` first), draw crisp pixel art onto `canvasTex.getContext()`, set `imageSmoothingEnabled = false`, and call `canvasTex.refresh()`.
  Call `canvasTex.setFilter(Phaser.Textures.FilterMode.NEAREST)` when `render.pixelArt` is true.
- **No `Phaser.Geom.Point`**: Use `Phaser.Math.Vector2`.
- **Scroll Clipping**: Do NOT call `enableFilters()` on `Phaser.GameObjects.Layer` (crashes with `willRoundVertices is not a function`). Use a dedicated `Camera` viewport (`this.cameras.add(x, y, w, h)` + `ignore(...)`) for clean WebGL/Canvas scroll clipping.
- **Camera Shake**: `this.cameras.main.shake(durationMs, intensity)`.

## 2. Mobile-First Portrait Layout (`720 x 1280` Logical Resolution)
Keep all interactive elements inside the `720x1280` logical canvas (`Phaser.Scale.FIT`, `Phaser.Scale.CENTER_BOTH`).
Battle Arena zone proportions (`ui.layout.battle`):
- **Top HUD (~10% / ~128px)**: Back button, active menu target pill, turn counter pill, audio mute toggle.
- **Battle Stage (~50% / ~640px)**: Dynamic biome background + live ambient FX (`breeze`, `fireflies`, `dust`, `embers`, `steam`), Hero (left), Enemy (right) + Enemy Intent badge (tappable for tooltip) + HP bars + Shield badges + Helper prompt strip + floating damage/particles layer.
- **Status / Action Strip (~8% / ~102px)**: Energy badge (`3/3`), active buff pill (`2x ATK`), and thumb-reachable End Turn button on the right.
- **Card Hand / Thumb Zone (~32% / ~410px)**: Arched Fan Hand (`handMode: "fan"`, with `"grid"` fallback) using `card_textures_sheet` (`71×95` @ `2.5×`) portrait frames, 2-step touch inspect/swipe-up + desktop hover/click, and corner `Dek`/`Buang` pills.

## 3. Fighting-Game Juice Pattern
From `rules.juice` in JSON config:
- `hitStopMs` (e.g. 60ms): pause/hold briefly at impact frame before knockback return.
- `knockbackPx` (e.g. 18px): tween attacker lunge toward target & defender knockback away + `TintModes.FILL` white flash.
- `cameraShakeIntensity` & `cameraShakeDurationMs`: trigger `cameras.main.shake(...)` on hit impact.
- Floating pixel text (`-6`, `CRIT -12!`, `+6 BLK`, `+6 HP`, `BLOCKED!`) tweening upward + fading out.
- Particle burst (`Rectangle` or generated 4x4 pixel texture particles) around hit point.

## 4. Fallback Audio Synthesizer
If config audio files (`.mp3` / `.wav`) fail to load or are absent:
- `AudioManager` plays every sound through its own Web Audio context. Phaser's sound engine is off (`audio.noAudio`), so never use `this.sound`. Missing files fall back to retro 8-bit oscillator tones in `systems/audio/` (`tap`, `card_play`, `hit`, `block`, `buff`, `heal`, `victory`, `defeat`).
- Music lives in `assets.music` (layers looping in sync, `LayeredMusic.ts`); `MusicDirector.ts` picks the tune per place and its heat.
- Respect a global mute toggle shared across Order Board and Battle Arena.
