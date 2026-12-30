import { GameObjects, Scene, Textures, TintModes } from 'phaser';
import { hexToNumber, isForceFallbackEnabled, isStudioSession } from '../config/ConfigLoader';
import { applySlot, addDecorations } from '../graphics/ComponentSlots';
import { loadSheet } from '../graphics/PackedSheet';
import { prefersReducedMotion, resolveBodyFontFamily, resolveFontFamily } from '../graphics/ThemedUI';
import { needsFullscreenTap } from '../systems/AppShell';
import { AudioManager } from '../systems/AudioManager';
import { GameStore } from '../systems/GameStore';
import type { GameConfig, LoadingBeatConfig, SpritesheetAssetConfig } from '../types/config';

/** Registry keys shared with the loading scenes. */
export const LOADED_IMAGE_URLS_KEY = '__loadedImageUrls';
export const LOAD_PROGRESS_KEY = '__loadProgress';
export const GAME_LOADED_KEY = '__gameLoaded';

const PROGRESS_SEGMENTS = 14;
const EXIT_MS = 280;
/** How long the landing waits for the tap that lets the browser go fullscreen. */
const TAP_WAIT_MS = 10000;

export function canTellLoadingStory(config: GameConfig): boolean {
    const story = config.ui.loadingStory;
    return story.enabled && story.beats.length > 0 && Boolean(config.assets.spritesheets[story.sheetKey]?.url) && !isForceFallbackEnabled();
}

/** Art that only the story shows, so it need not stay in memory. The Studio keeps it for its previews. */
export function isStoryOnly(config: GameConfig, key: string): boolean {
    const { sheetKey, backdropKey } = config.ui.loadingStory;
    if ((key !== sheetKey && key !== backdropKey) || isStudioSession()) return false;
    const rest = { ...config, assets: null, ui: { ...config.ui, loadingStory: null } };
    return !JSON.stringify(rest).includes(JSON.stringify(key));
}

/**
 * Plays over the loading work: the barista falls between worlds and puts on one piece of gear per beat.
 * The last beat (the landing) waits until everything is loaded, so a slow phone just falls a little longer.
 */
export class LoadingStoryScene extends Scene {
    private preview = false;
    private beat = -1;
    private beatMs = 0;
    private totalMs = 0;
    private leaving = false;
    private shownProgress = 0;
    private nextPropMs = 500;
    private propIndex = 0;
    private hero!: GameObjects.Sprite;
    private backdrop?: GameObjects.Sprite;
    private caption!: GameObjects.Text;
    private hint!: GameObjects.Text;
    private bar!: GameObjects.Graphics;
    /** Lit segments on screen now; the bar is only redrawn when this changes. */
    private drawnSegments = -1;
    private props: GameObjects.Image[] = [];

    constructor() {
        super('LoadingStoryScene');
    }

    public init(data?: { preview?: boolean }): void {
        this.preview = data?.preview ?? false;
        this.beat = -1;
        this.beatMs = 0;
        this.totalMs = 0;
        this.leaving = false;
        this.shownProgress = 0;
        this.nextPropMs = 500;
        this.propIndex = 0;
        this.backdrop = undefined;
        this.props = [];
    }

    public preload(): void {
        const { ui, assets } = GameStore.getConfig();
        const urls = { ...((this.registry.get(LOADED_IMAGE_URLS_KEY) as Record<string, string> | undefined) ?? {}) };
        for (const key of [ui.loadingStory.sheetKey, ui.loadingStory.backdropKey]) {
            const sheet = assets.spritesheets[key];
            if (!sheet?.url || this.textures.exists(key)) continue;
            loadSheet(this, key, sheet);
            if (isStoryOnly(GameStore.getConfig(), key)) continue;
            // The main loader sees these as done and does not fetch them again
            this.load.once(`filecomplete-spritesheet-${key}`, () => {
                urls[key] = sheet.url;
                this.registry.set(LOADED_IMAGE_URLS_KEY, urls);
            });
        }
    }

    public create(): void {
        const config = GameStore.getConfig();
        const story = config.ui.loadingStory;
        if (!this.textures.exists(story.sheetKey)) {
            this.scene.stop();
            return;
        }
        if (config.render.pixelArt) this.textures.get(story.sheetKey).setFilter(Textures.FilterMode.NEAREST);
        this.events.once('shutdown', () => {
            for (const key of [story.sheetKey, story.backdropKey]) {
                if (isStoryOnly(config, key) && this.textures.exists(key)) this.textures.remove(key);
            }
        });
        this.cameras.main.setBackgroundColor(config.render.backgroundColor);
        this.build(config);

        this.input.on('pointerdown', () => {
            AudioManager.unlock();
            if (this.isLoaded() && (story.skippable || this.awaitsTap())) this.leave();
        });
        this.nextBeat();
    }

    /** Redraws for a new screen size without starting the story over. */
    public relayout(): void {
        if (this.beat < 0) return;
        const caption = this.caption.text;
        this.tweens.killAll();
        this.children.removeAll(true);
        this.props = [];
        this.backdrop = undefined;
        const config = GameStore.getConfig();
        this.build(config);
        this.caption.setText(caption);
        if (this.beat === config.ui.loadingStory.beats.length - 1) this.addGround();
    }

    private build(config: GameConfig): void {
        const story = config.ui.loadingStory;
        const p = config.theme.palette;
        const { width: w, height: h } = this.scale;
        const safe = GameStore.getSafeInsets();
        if (this.textures.exists(story.backdropKey)) {
            if (config.render.pixelArt) this.textures.get(story.backdropKey).setFilter(Textures.FilterMode.NEAREST);
            this.backdrop = this.add.sprite(w / 2, h / 2, story.backdropKey, 0);
            this.backdrop.setScale(Math.max(w / this.backdrop.width, h / this.backdrop.height));
        }

        const sheet = config.assets.spritesheets[story.sheetKey];
        this.hero = this.add.sprite(w / 2, h * 0.47, story.sheetKey, 0).setDepth(5);
        this.hero.setOrigin(0.5, sheet.anchorY ?? 0.5).setScale(sheet.displayScale ?? 6);
        applySlot(this, config, 'loading.hero', [this.hero]);

        const label = (y: number, text: string, size: number, color: string, font: string) =>
            this.add
                .text(w / 2, y, text, {
                    fontFamily: font, fontSize: `${size}px`, fontStyle: 'bold', color, align: 'center',
                    stroke: p.ink, strokeThickness: 8, wordWrap: { width: w - 96 }
                })
                .setOrigin(0.5)
                .setDepth(8);
        const title = label(safe.top + 116, config.meta.gameTitle, 44, p.accent, resolveFontFamily(config));
        applySlot(this, config, 'loading.title', [title]);

        const captionY = h - safe.bottom - 236;
        const band = this.add.rectangle(w / 2, captionY, w, 132, hexToNumber(p.ink), 0.62).setDepth(7);
        this.caption = label(captionY, '', 28, p.textLight, resolveBodyFontFamily(config));
        applySlot(this, config, 'loading.caption', [band, this.caption]);
        this.bar = this.add.graphics().setDepth(8);
        this.drawnSegments = -1;
        // The bar is drawn by hand and has no size of its own, so a zone marks it for the Studio
        const barZone = this.add.zone(w / 2, h - safe.bottom - 125, PROGRESS_SEGMENTS * 26, 34);
        applySlot(this, config, 'loading.progress', [this.bar, barZone]);
        this.hint = label(h - safe.bottom - 64, story.skipHint, 20, p.textLight, resolveBodyFontFamily(config)).setAlpha(0);
        applySlot(this, config, 'loading.skip', [this.hint]);
        addDecorations(this, config, 'loading');
    }

    private addGround(): void {
        const { groundKey } = GameStore.getConfig().ui.loadingStory;
        if (!this.textures.exists(groundKey)) return;
        this.add
            .image(this.hero.x, this.hero.y + this.hero.displayHeight * 0.25, groundKey)
            .setDepth(3)
            .setScale(this.hero.scale)
            .setOrigin(0.5, 0.6);
    }

    public update(_time: number, delta: number): void {
        if (this.beat < 0) return;
        const config = GameStore.getConfig();
        const story = config.ui.loadingStory;
        const calm = prefersReducedMotion();
        // Decoding files can stall a frame; never let one long frame swallow a whole beat
        const dt = Math.min(delta, 250);
        this.beatMs += dt;
        this.totalMs += dt;

        const beat = story.beats[this.beat];
        const sheet = config.assets.spritesheets[story.sheetKey];
        this.hero.setFrame(this.frameAt(story.sheetKey, sheet, beat.clip, this.beatMs));
        const back = config.assets.spritesheets[story.backdropKey];
        if (this.backdrop && back && !calm) this.backdrop.setFrame(this.frameAt(story.backdropKey, back, 'idle', this.totalMs));

        // The tumble settles as the hero gets equipped
        const last = this.beat === story.beats.length - 1;
        const wild = last || calm ? 0 : 1 - this.beat / Math.max(1, story.beats.length - 1);
        this.hero.setAngle(Math.sin(this.totalMs / 420) * 24 * wild);
        if (!calm) this.driftProps(last ? [] : story.propKeys, dt);
        this.drawProgress(config, dt);
        this.hint.setAlpha((story.skippable || this.awaitsTap()) && this.isLoaded() && !this.leaving ? 0.65 + Math.sin(this.totalMs / 260) * 0.3 : 0);

        if (this.leaving || this.beatMs < beat.ms) return;
        if (last) {
            if (!this.awaitsTap() || this.beatMs > beat.ms + TAP_WAIT_MS) this.leave();
        }
        else if (this.beat + 1 < story.beats.length - 1 || this.isLoaded()) this.nextBeat();
    }

    /** Browsers only go fullscreen on a tap, so the story ends with one where that is still to come. */
    private awaitsTap(): boolean {
        return !this.preview && this.beat === GameStore.getConfig().ui.loadingStory.beats.length - 1 && needsFullscreenTap();
    }

    private isLoaded(): boolean {
        return this.preview || this.registry.get(GAME_LOADED_KEY) === true;
    }

    private frameAt(key: string, sheet: SpritesheetAssetConfig, clip: string, ms: number): number {
        const anim = sheet.animations?.[clip];
        if (!anim) return 0;
        const count = Math.max(1, anim.end - anim.start + 1);
        const step = Math.floor((ms / 1000) * anim.frameRate);
        const frame = anim.start + (anim.repeat === 0 ? Math.min(step, count - 1) : step % count);
        return Math.min(frame, Math.max(0, this.textures.get(key).frameTotal - 2));
    }

    private nextBeat(): void {
        const config = GameStore.getConfig();
        const story = config.ui.loadingStory;
        const beat: LoadingBeatConfig = story.beats[++this.beat];
        this.beatMs = 0;
        if (beat.sfx) AudioManager.playSfx(this, beat.sfx);
        if (beat.caption) this.caption.setText(beat.caption);
        const last = this.beat === story.beats.length - 1;
        if (last) this.addGround();
        if (this.beat === 0 || prefersReducedMotion()) return;

        // A piece of gear snaps on: flash, bump and a ring of sparks
        const accent = hexToNumber(config.theme.palette.accent);
        const light = hexToNumber(config.theme.palette.textLight);
        const base = this.hero.scale;
        this.hero.setTint(0xffffff).setTintMode(TintModes.FILL);
        this.time.delayedCall(70, () => this.hero.clearTint().setTintMode(TintModes.MULTIPLY));
        this.tweens.add({ targets: this.hero, scale: { from: base * 1.16, to: base }, duration: 240, ease: 'Back.easeOut' });
        if (last) this.cameras.main.shake(180, 0.012);
        for (let i = 0; i < 14; i++) {
            const angle = (i / 14) * Math.PI * 2;
            const reach = last ? 290 : 210;
            const spark = this.add.rectangle(this.hero.x, this.hero.y - 30, 12, 12, i % 2 ? accent : light).setDepth(4);
            this.tweens.add({
                targets: spark,
                x: spark.x + Math.cos(angle) * reach,
                y: spark.y + Math.sin(angle) * reach,
                scale: 0.3, alpha: 0, duration: 460, ease: 'Cubic.easeOut',
                onComplete: () => spark.destroy()
            });
        }
    }

    /** Things from the cafe tumble past; each appears once its picture has loaded. */
    private driftProps(keys: string[], dt: number): void {
        this.nextPropMs -= dt;
        const ready = keys.filter((key) => this.textures.exists(key));
        if (this.nextPropMs <= 0 && ready.length > 0) {
            this.nextPropMs = 420;
            const side = this.propIndex % 2 ? 1 : -1;
            const reach = 170 + ((this.propIndex * 71) % 130);
            const prop = this.add.image(this.scale.width / 2 + side * reach, this.scale.height + 60, ready[this.propIndex % ready.length], 0);
            this.props.push(prop.setDepth(this.propIndex % 3 ? 3 : 6).setScale(96 / Math.max(1, prop.width)));
            this.propIndex++;
        }
        this.props = this.props.filter((prop) => {
            prop.y -= dt * (prop.depth === 6 ? 0.85 : 0.55);
            prop.angle += dt * 0.12;
            if (prop.y > -80) return true;
            prop.destroy();
            return false;
        });
    }

    private drawProgress(config: GameConfig, dt: number): void {
        const target = this.isLoaded() ? 1 : Number(this.registry.get(LOAD_PROGRESS_KEY) ?? 0);
        this.shownProgress += (target - this.shownProgress) * Math.min(1, dt / 160);
        const litCount = Math.max(0, Math.ceil(this.shownProgress * PROGRESS_SEGMENTS - 0.4));
        if (litCount === this.drawnSegments) return;
        this.drawnSegments = litCount;
        const p = config.theme.palette;
        const size = 18;
        const gap = 8;
        const x0 = Math.round((this.scale.width - PROGRESS_SEGMENTS * (size + gap) + gap) / 2);
        const y = this.scale.height - GameStore.getSafeInsets().bottom - 134;
        this.bar.clear();
        for (let i = 0; i < PROGRESS_SEGMENTS; i++) {
            const lit = i < litCount;
            this.bar.fillStyle(hexToNumber(p.ink), 0.9).fillRect(x0 + i * (size + gap) - 3, y - 3, size + 6, size + 6);
            this.bar.fillStyle(hexToNumber(lit ? p.accent : p.bgStage), 1).fillRect(x0 + i * (size + gap), y, size, size);
        }
    }

    private leave(): void {
        if (this.leaving) return;
        this.leaving = true;
        if (this.preview) {
            // In the Studio the story starts over, so its parts stay on screen while being edited
            this.time.delayedCall(700, () => this.scene.restart({ preview: true }));
            return;
        }
        const glow = hexToNumber(GameStore.getConfig().ui.layout.title.portalGlowColor);
        this.cameras.main.fade(EXIT_MS, (glow >> 16) & 255, (glow >> 8) & 255, glow & 255);
        this.time.delayedCall(EXIT_MS + 20, () => this.scene.stop());
    }
}
