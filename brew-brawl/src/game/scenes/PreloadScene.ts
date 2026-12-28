import { GameObjects, Scene, Textures } from 'phaser';
import type { AvailableAssetsResult } from '../config/AssetProbe';
import { hexToNumber } from '../config/ConfigLoader';
import { darkenHex, lightenHex, mixHex } from '../graphics/PixelSpriteLibrary';
import {
    clearGeneratedFallbackTextures,
    ensureProceduralFallbacks
} from '../graphics/ProceduralAssetGenerator';
import { fadeInScene, resolveFontFamily } from '../graphics/ThemedUI';
import { emitGameOutput } from '../systems/EventBus';
import { GameStore } from '../systems/GameStore';
import type { GameConfig } from '../types/config';
import { GAME_LOADED_KEY, LOAD_PROGRESS_KEY, LOADED_IMAGE_URLS_KEY } from './LoadingStoryScene';

const LOADED_AUDIO_URLS_KEY = '__loadedAudioUrls';

interface PreloadInitData {
    availableAssets?: AvailableAssetsResult;
    returnScene?: string;
    returnData?: object;
}

export class PreloadScene extends Scene {
    private loadedImageKeys = new Set<string>();
    private loadedSheetKeys = new Set<string>();
    private availableAssets?: AvailableAssetsResult;
    private returnScene?: string;
    private returnData?: object;

    constructor() {
        super('PreloadScene');
    }

    public init(data?: PreloadInitData): void {
        this.availableAssets = data?.availableAssets;
        this.returnScene = data?.returnScene;
        this.returnData = data?.returnData;
    }

    public preload(): void {
        const config = GameStore.getConfig();

        this.cameras.main.setBackgroundColor(config.render.backgroundColor);
        fadeInScene(this, config, 160);
        clearGeneratedFallbackTextures(this);

        const prevImageUrls =
            (this.registry.get(LOADED_IMAGE_URLS_KEY) as Record<string, string> | undefined) ?? {};
        const prevAudioUrls =
            (this.registry.get(LOADED_AUDIO_URLS_KEY) as Record<string, string> | undefined) ?? {};
        const nextImageUrls: Record<string, string> = {};
        const nextAudioUrls: Record<string, string> = {};

        this.loadedImageKeys = new Set<string>();
        this.loadedSheetKeys = new Set<string>();

        // The story covers the screen on a fresh start; otherwise show a plain progress plaque
        const drawProgress = this.scene.isActive('LoadingStoryScene') ? () => {} : this.drawPlaque(config);

        const available = this.availableAssets;
        const sheets = config.assets.spritesheets;
        const retriedStaticKeys = new Set<string>();

        const removeUnitAnims = (unitKey: string) => {
            const names = new Set(['idle', 'attack', 'hit', 'dead', 'ko', 'guard', 'cast', 'cheer', 'wave', 'play']);
            const sheetAnimNames = Object.keys(sheets[unitKey]?.animations ?? {});
            for (const n of sheetAnimNames) names.add(n);
            for (const animKey of names) {
                const fullKey = `${unitKey}:${animKey}`;
                if (this.anims.exists(fullKey)) {
                    this.anims.remove(fullKey);
                }
            }
        };

        const queueStaticImage = (key: string, url: string) => {
            nextImageUrls[key] = url;
            if (prevImageUrls[key] && prevImageUrls[key] !== url && this.textures.exists(key)) {
                this.textures.remove(key);
                removeUnitAnims(key);
            }
            if (!this.textures.exists(key)) {
                this.load.image(key, url);
            } else {
                const tex = this.textures.get(key);
                if (tex.frameTotal > 2) {
                    this.textures.remove(key);
                    removeUnitAnims(key);
                    this.load.image(key, url);
                } else {
                    this.loadedImageKeys.add(key);
                }
            }
        };

        const onLoadProgress = (progress: number) => {
            this.registry.set(LOAD_PROGRESS_KEY, progress);
            drawProgress(progress);
        };

        const onFileComplete = (key: string, type: string) => {
            if (type === 'image') {
                this.loadedImageKeys.add(key);
            } else if (type === 'spritesheet') {
                this.loadedSheetKeys.add(key);
            }
        };

        const onLoadError = (file: { key?: string; type?: string }) => {
            // If a spritesheet fails at load time, fall back to its static image if available
            const key = file?.key;
            if (
                file?.type === 'spritesheet' &&
                key &&
                !retriedStaticKeys.has(key)
            ) {
                const staticUrl = config.assets.images[key];
                const staticAllowed =
                    !available || available.staticForSheets.has(key) || available.spritesheets.has(key);
                if (staticUrl && staticAllowed) {
                    retriedStaticKeys.add(key);
                    removeUnitAnims(key);
                    if (this.textures.exists(key)) {
                        this.textures.remove(key);
                    }
                    nextImageUrls[key] = staticUrl;
                    this.load.image(key, staticUrl);
                }
            }
        };

        this.load.on('progress', onLoadProgress);
        this.load.on('filecomplete', onFileComplete);
        this.load.on('loaderror', onLoadError);

        // Queue standard images (non-spritesheet keys)
        for (const [key, url] of Object.entries(config.assets.images)) {
            if (!url || sheets[key]) continue;
            if (available && !available.images.has(key)) continue;
            queueStaticImage(key, url);
        }

        // Queue spritesheets, falling back cleanly to static image when sheet is unavailable
        for (const [key, sheet] of Object.entries(sheets)) {
            const sheetAvailable = Boolean(sheet.url) && (!available || available.spritesheets.has(key));
            if (sheetAvailable) {
                nextImageUrls[key] = sheet.url;
                if (prevImageUrls[key] !== sheet.url && this.textures.exists(key)) {
                    this.textures.remove(key);
                    removeUnitAnims(key);
                }
                if (!this.textures.exists(key)) {
                    this.load.spritesheet(key, sheet.url, {
                        frameWidth: sheet.frameWidth,
                        frameHeight: sheet.frameHeight
                    });
                } else {
                    const tex = this.textures.get(key);
                    const firstFrame = tex.get(0);
                    if (
                        !firstFrame ||
                        firstFrame.width !== sheet.frameWidth ||
                        firstFrame.height !== sheet.frameHeight
                    ) {
                        this.textures.remove(key);
                        removeUnitAnims(key);
                        this.load.spritesheet(key, sheet.url, {
                            frameWidth: sheet.frameWidth,
                            frameHeight: sheet.frameHeight
                        });
                    } else {
                        this.loadedSheetKeys.add(key);
                    }
                }
            } else {
                const staticUrl = config.assets.images[key];
                const staticAvailable =
                    Boolean(staticUrl) && (!available || available.staticForSheets.has(key));
                if (staticUrl && staticAvailable) {
                    queueStaticImage(key, staticUrl);
                }
            }
        }

        // Queue audio (only real audio files verified by preflight check)
        for (const [key, url] of Object.entries(config.assets.audio)) {
            if (!url) continue;
            if (available && !available.audio.has(key)) continue;
            nextAudioUrls[key] = url;
            if (prevAudioUrls[key] && prevAudioUrls[key] !== url && this.cache.audio.exists(key)) {
                this.cache.audio.remove(key);
            }
            if (!this.cache.audio.exists(key)) {
                this.load.audio(key, url);
            }
        }

        // Remove stale external assets that were cleared or removed from config so fallbacks regenerate cleanly
        for (const prevKey of Object.keys(prevImageUrls)) {
            if (!nextImageUrls[prevKey] && this.textures.exists(prevKey)) {
                this.textures.remove(prevKey);
                removeUnitAnims(prevKey);
            }
        }
        for (const prevAudioKey of Object.keys(prevAudioUrls)) {
            if (!nextAudioUrls[prevAudioKey] && this.cache.audio.exists(prevAudioKey)) {
                this.cache.audio.remove(prevAudioKey);
            }
        }

        this.registry.set(LOADED_IMAGE_URLS_KEY, nextImageUrls);
        this.registry.set(LOADED_AUDIO_URLS_KEY, nextAudioUrls);

        this.events.once('shutdown', () => {
            this.load.off('progress', onLoadProgress);
            this.load.off('filecomplete', onFileComplete);
            this.load.off('loaderror', onLoadError);
        });
    }

    /** Beveled plaque with a segmented bar; returns the function that updates it. */
    private drawPlaque(config: GameConfig): (progress: number) => void {
        const p = config.theme.palette;
        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;

        // 16-bit beveled loading card plaque with segmented bar & rising steam/sparkle dots
        const barW = 432;
        const barH = 32;
        const barX = Math.round(w / 2 - barW / 2);
        const barY = Math.round(h / 2 + 18);
        const plaqueW = barW + 76;
        const plaqueH = 228;
        const plaqueX = Math.round(w / 2 - plaqueW / 2);
        const plaqueY = barY - 134;
        const font = resolveFontFamily(config);

        const box = this.add.graphics();
        // Drop shadow
        box.fillStyle(hexToNumber(p.ink), 0.45);
        box.fillRect(plaqueX + 8, plaqueY + 10, plaqueW, plaqueH);
        // Chamfered ink outer border
        box.fillStyle(hexToNumber(p.ink), 1);
        box.fillRect(plaqueX + 4, plaqueY, plaqueW - 8, plaqueH);
        box.fillRect(plaqueX, plaqueY + 4, plaqueW, plaqueH - 8);
        // Accent rim bevel
        box.fillStyle(hexToNumber(p.accent), 1);
        box.fillRect(plaqueX + 4, plaqueY + 4, plaqueW - 8, plaqueH - 8);
        box.fillStyle(hexToNumber(lightenHex(p.accent, 0.32)), 1);
        box.fillRect(plaqueX + 4, plaqueY + 4, plaqueW - 8, 4);
        box.fillStyle(hexToNumber(darkenHex(p.accent, 0.28)), 1);
        box.fillRect(plaqueX + 4, plaqueY + plaqueH - 8, plaqueW - 8, 4);
        // Inner ink divider + warm beveled panel body
        box.fillStyle(hexToNumber(p.ink), 1);
        box.fillRect(plaqueX + 10, plaqueY + 10, plaqueW - 20, plaqueH - 20);
        box.fillStyle(hexToNumber(p.panelBg), 1);
        box.fillRect(plaqueX + 14, plaqueY + 14, plaqueW - 28, plaqueH - 28);
        // Top gloss strip & bottom subtle lip inside plaque
        box.fillStyle(hexToNumber(lightenHex(p.panelBg, 0.35)), 1);
        box.fillRect(plaqueX + 14, plaqueY + 14, plaqueW - 28, 8);
        box.fillStyle(hexToNumber(mixHex(p.panelBg, p.secondary, 0.5)), 1);
        box.fillRect(plaqueX + 14, plaqueY + plaqueH - 22, plaqueW - 28, 8);
        // 4 corner pixel rivets
        const rivetColor = hexToNumber(p.primaryDark);
        const rivetHi = hexToNumber(p.accent);
        const rivetPts: Array<[number, number]> = [
            [plaqueX + 20, plaqueY + 20],
            [plaqueX + plaqueW - 28, plaqueY + 20],
            [plaqueX + 20, plaqueY + plaqueH - 28],
            [plaqueX + plaqueW - 28, plaqueY + plaqueH - 28]
        ];
        for (const [rx, ry] of rivetPts) {
            box.fillStyle(rivetColor, 1);
            box.fillRect(rx, ry, 8, 8);
            box.fillStyle(rivetHi, 1);
            box.fillRect(rx, ry, 4, 4);
        }

        // Recessed progress bar trough
        box.fillStyle(hexToNumber(p.ink), 1);
        box.fillRect(barX - 4, barY - 4, barW + 8, barH + 8);
        box.fillStyle(hexToNumber(p.bgStage), 1);
        box.fillRect(barX, barY, barW, barH);
        box.fillStyle(hexToNumber(darkenHex(p.bgStage, 0.3)), 1);
        box.fillRect(barX, barY, barW, 4);

        const fill: GameObjects.Graphics = this.add.graphics();
        this.add
            .text(w / 2, barY - 82, config.meta.gameTitle, {
                fontFamily: font,
                fontSize: '34px',
                fontStyle: 'bold',
                color: p.primaryDark,
                stroke: p.secondary,
                strokeThickness: 2
            })
            .setOrigin(0.5);
        this.add
            .text(w / 2, barY - 42, config.meta.brandName.trim(), {
                fontFamily: font,
                fontSize: '15px',
                fontStyle: 'bold',
                color: p.textMuted
            })
            .setOrigin(0.5);
        const pctTxt = this.add
            .text(w / 2, barY + 54, '0%', {
                fontFamily: font,
                fontSize: '16px',
                fontStyle: 'bold',
                color: p.textPrimary
            })
            .setOrigin(0.5);

        // Animated pixel steam/sparkle dots rising cleanly above the plaque
        const dotColors = [hexToNumber(p.accent), hexToNumber(p.textLight), hexToNumber(p.primary)];
        for (let i = 0; i < 6; i++) {
            const dx = plaqueX + 54 + i * Math.round((plaqueW - 108) / 5);
            const dy = plaqueY - 12 - (i % 2) * 14;
            const sz = i % 2 === 0 ? 8 : 6;
            const dot = this.add
                .rectangle(dx, dy, sz, sz, dotColors[i % dotColors.length])
                .setStrokeStyle(2, hexToNumber(p.ink));
            this.tweens.add({
                targets: dot,
                y: dy - 26,
                alpha: 0.15,
                scale: 0.65,
                duration: 950 + (i % 3) * 240,
                delay: i * 150,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
        }

        const primaryNum = hexToNumber(p.primary);
        const primaryShineNum = hexToNumber(lightenHex(p.primary, 0.34));
        const primaryShadowNum = hexToNumber(darkenHex(p.primary, 0.25));
        const segCount = 16;
        const segGap = 4;
        const innerPad = 4;
        const usableW = barW - innerPad * 2;
        const segW = Math.floor((usableW - segGap * (segCount - 1)) / segCount);

        const drawSegmentedBar = (progress: number) => {
            fill.clear();
            const clamped = Math.max(0, Math.min(1, progress));
            const litSegs = clamped <= 0 ? 0 : Math.max(1, Math.round(clamped * segCount));
            for (let i = 0; i < litSegs; i++) {
                const sx = barX + innerPad + i * (segW + segGap);
                const sy = barY + 4;
                const sh = barH - 8;
                fill.fillStyle(primaryNum, 1);
                fill.fillRect(sx, sy, segW, sh);
                fill.fillStyle(primaryShineNum, 1);
                fill.fillRect(sx, sy, segW, 5);
                fill.fillStyle(primaryShadowNum, 1);
                fill.fillRect(sx, sy + sh - 4, segW, 4);
            }
            pctTxt.setText(`${Math.round(clamped * 100)}%`);
        };
        drawSegmentedBar(0);
        return drawSegmentedBar;
    }

    public create(): void {
        const config = GameStore.getConfig();

        const loadedCombined = new Set<string>([
            ...this.loadedImageKeys,
            ...this.loadedSheetKeys
        ]);
        ensureProceduralFallbacks(this, config, loadedCombined);

        // Slice master card texture board into discrete portrait card frames if externally loaded
        const cardSheet = config.ui.components.cardSheet;
        if (cardSheet.enabled && this.loadedImageKeys.has(cardSheet.textureKey)) {
            this.sliceGridFrames(
                cardSheet.textureKey,
                cardSheet.cellWidth,
                cardSheet.cellHeight,
                cardSheet.cols,
                cardSheet.rows,
                config.render.pixelArt
            );
        }

        // Slice (if external) & register animated portal spin (works for both external & procedural portals)
        const titleCfg = config.ui.layout.title;
        if (titleCfg.portalSheetKey && this.textures.exists(titleCfg.portalSheetKey)) {
            let portalFrames = 0;
            if (this.loadedImageKeys.has(titleCfg.portalSheetKey)) {
                // The sheet may be one strip or a grid; columns follow from the image width
                const portalSrc = this.textures.get(titleCfg.portalSheetKey).getSourceImage();
                const portalCols = Math.max(
                    1,
                    Math.min(
                        titleCfg.portalFrameCount,
                        Math.floor((portalSrc?.width ?? 0) / titleCfg.portalFrameWidth)
                    )
                );
                portalFrames = Math.min(
                    titleCfg.portalFrameCount,
                    this.sliceGridFrames(
                        titleCfg.portalSheetKey,
                        titleCfg.portalFrameWidth,
                        titleCfg.portalFrameHeight,
                        portalCols,
                        Math.ceil(titleCfg.portalFrameCount / portalCols),
                        config.render.pixelArt
                    )
                );
            } else {
                const tex = this.textures.get(titleCfg.portalSheetKey);
                for (let i = 0; i < titleCfg.portalFrameCount; i++) {
                    if (tex.has(String(i))) portalFrames++;
                }
            }
            if (portalFrames > 1) {
                const spinKey = `${titleCfg.portalSheetKey}:spin`;
                if (this.anims.exists(spinKey)) {
                    this.anims.remove(spinKey);
                }
                this.anims.create({
                    key: spinKey,
                    frames: Array.from({ length: portalFrames }, (_, i) => ({
                        key: titleCfg.portalSheetKey,
                        frame: String(i)
                    })),
                    frameRate: 10,
                    repeat: -1
                });
            }
        }

        // Register optional spritesheet animations when loaded & verified multi-frame
        for (const [key, sheet] of Object.entries(config.assets.spritesheets)) {
            if (!this.loadedSheetKeys.has(key) || !this.textures.exists(key)) continue;
            const tex = this.textures.get(key);
            if (config.render.pixelArt) {
                tex.setFilter(Textures.FilterMode.NEAREST);
            }
            if (!sheet.animations) continue;

            // Auto-detect single static image misconfigured as spritesheet (width < frameWidth * 2)
            const srcImg = tex.getSourceImage() as { width?: number; height?: number } | null;
            const srcW = srcImg?.width ?? 0;
            const maxFrameIdx = Math.max(0, tex.frameTotal - 2);
            if (srcW < sheet.frameWidth * 2 || maxFrameIdx < 1) {
                for (const animName of Object.keys(sheet.animations)) {
                    const fullKey = `${key}:${animName}`;
                    if (this.anims.exists(fullKey)) {
                        this.anims.remove(fullKey);
                    }
                }
                continue;
            }

            for (const [animName, anim] of Object.entries(sheet.animations)) {
                const fullKey = `${key}:${animName}`;
                if (this.anims.exists(fullKey)) {
                    this.anims.remove(fullKey);
                }
                const safeStart = Math.min(Math.max(0, anim.start), maxFrameIdx);
                const safeEnd = Math.min(Math.max(safeStart, anim.end), maxFrameIdx);
                this.anims.create({
                    key: fullKey,
                    frames: this.anims.generateFrameNumbers(key, {
                        start: safeStart,
                        end: safeEnd
                    }),
                    frameRate: anim.frameRate,
                    repeat: anim.repeat
                });
            }
        }

        const begin = () => {
            emitGameOutput({
                type: 'game:ready',
                payload: {
                    configId: config.meta.configId,
                    version: config.meta.version,
                    taskCount: config.tasks.length
                }
            });

            this.scene.start(this.returnScene || 'TitleScene', this.returnData);
        };
        this.registry.set(GAME_LOADED_KEY, true);
        if (this.scene.isActive('LoadingStoryScene')) this.scene.get('LoadingStoryScene').events.once('shutdown', begin);
        else begin();
    }

    private sliceGridFrames(
        textureKey: string,
        cellW: number,
        cellH: number,
        cols: number,
        rows: number,
        pixelArt: boolean
    ): number {
        if (!this.loadedImageKeys.has(textureKey) || !this.textures.exists(textureKey)) {
            return 0;
        }
        const tex = this.textures.get(textureKey);
        const srcImg = tex.getSourceImage();
        const srcW = srcImg ? srcImg.width : 0;
        const srcH = srcImg ? srcImg.height : 0;
        if (pixelArt) {
            tex.setFilter(Textures.FilterMode.NEAREST);
        }

        let sliced = 0;
        const total = cols * rows;
        for (let idx = 0; idx < total; idx++) {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const fx = col * cellW;
            const fy = row * cellH;
            if (fx + cellW <= srcW && fy + cellH <= srcH) {
                const frameName = String(idx);
                if (!tex.has(frameName)) {
                    tex.add(frameName, 0, fx, fy, cellW, cellH);
                }
                sliced++;
            }
        }
        return sliced;
    }
}
