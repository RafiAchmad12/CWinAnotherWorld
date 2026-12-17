import { GameObjects, Scene, Textures } from 'phaser';
import type { AvailableAssetsResult } from '../config/AssetProbe';
import { hexToNumber } from '../config/ConfigLoader';
import {
    clearGeneratedFallbackTextures,
    ensureProceduralFallbacks
} from '../graphics/ProceduralAssetGenerator';
import { fadeInScene, resolveFontFamily } from '../graphics/ThemedUI';
import { emitGameOutput } from '../systems/EventBus';
import { GameStore } from '../systems/GameStore';

const LOADED_IMAGE_URLS_KEY = '__loadedImageUrls';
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
        const p = config.theme.palette;
        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;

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

        // Framed pixel-art loading card plaque
        const barW = 440;
        const barH = 30;
        const barX = w / 2 - barW / 2;
        const barY = h / 2 + 12;
        const font = resolveFontFamily(config);

        const box = this.add.graphics();
        box.fillStyle(hexToNumber(p.ink), 1);
        box.fillRect(barX - 28, barY - 120, barW + 56, 200);
        box.fillStyle(hexToNumber(p.panelBg), 1);
        box.fillRect(barX - 22, barY - 114, barW + 44, 188);
        box.fillStyle(hexToNumber(p.ink), 1);
        box.fillRect(barX - 4, barY - 4, barW + 8, barH + 8);
        box.fillStyle(hexToNumber(p.bgStage), 1);
        box.fillRect(barX, barY, barW, barH);

        const fill: GameObjects.Graphics = this.add.graphics();
        const titleTxt = this.add
            .text(w / 2, barY - 72, config.meta.gameTitle, {
                fontFamily: font,
                fontSize: '34px',
                fontStyle: 'bold',
                color: p.primaryDark
            })
            .setOrigin(0.5);
        const brandTxt = this.add
            .text(w / 2, barY - 34, config.meta.brandName.trim(), {
                fontFamily: font,
                fontSize: '15px',
                fontStyle: 'bold',
                color: p.textMuted
            })
            .setOrigin(0.5);
        const pctTxt = this.add
            .text(w / 2, barY + 46, '0%', {
                fontFamily: font,
                fontSize: '15px',
                fontStyle: 'bold',
                color: p.textPrimary
            })
            .setOrigin(0.5);

        const onLoadProgress = (progress: number) => {
            fill.clear();
            fill.fillStyle(hexToNumber(p.primary), 1);
            fill.fillRect(barX + 2, barY + 2, Math.max(8, (barW - 4) * progress), barH - 4);
            pctTxt.setText(`${Math.round(progress * 100)}%`);
        };

        const onFileComplete = (key: string, type: string) => {
            if (type === 'image') {
                this.loadedImageKeys.add(key);
            } else if (type === 'spritesheet') {
                this.loadedSheetKeys.add(key);
            }
        };

        const onLoadError = () => {
            // Missing external PNG/WAV files are expected when using procedural fallback mode
        };

        this.load.on('progress', onLoadProgress);
        this.load.on('filecomplete', onFileComplete);
        this.load.on('loaderror', onLoadError);

        // Queue images (only those verified as real assets, avoiding SPA HTML decode errors)
        const available = this.availableAssets;
        const sheets = config.assets.spritesheets;
        const removeUnitAnims = (unitKey: string) => {
            for (const animKey of ['idle', 'attack', 'hit', 'dead', 'ko']) {
                const fullKey = `${unitKey}:${animKey}`;
                if (this.anims.exists(fullKey)) {
                    this.anims.remove(fullKey);
                }
            }
        };

        for (const [key, url] of Object.entries(config.assets.images)) {
            if (!url || sheets[key]) continue;
            if (available && !available.images.has(key)) continue;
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
                    // Was previously a spritesheet; replace with static image
                    this.textures.remove(key);
                    removeUnitAnims(key);
                    this.load.image(key, url);
                } else {
                    this.loadedImageKeys.add(key);
                }
            }
        }

        // Queue optional spritesheets
        for (const [key, sheet] of Object.entries(sheets)) {
            if (!sheet.url) continue;
            if (available && !available.spritesheets.has(key)) continue;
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
                if (!firstFrame || firstFrame.width !== sheet.frameWidth || firstFrame.height !== sheet.frameHeight) {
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
            pctTxt.destroy();
            brandTxt.destroy();
            titleTxt.destroy();
            fill.destroy();
            box.destroy();
        });
    }

    public create(): void {
        const config = GameStore.getConfig();

        const loadedCombined = new Set<string>([
            ...this.loadedImageKeys,
            ...this.loadedSheetKeys
        ]);
        ensureProceduralFallbacks(this, config, loadedCombined);

        // Slice master card texture board into discrete portrait card frames if loaded
        const cardSheet = config.ui.components.cardSheet;
        if (cardSheet.enabled) {
            this.sliceGridFrames(
                cardSheet.textureKey,
                cardSheet.cellWidth,
                cardSheet.cellHeight,
                cardSheet.cols,
                cardSheet.rows,
                config.render.pixelArt
            );
        }

        // Slice & register animated blue Isekai portal frames if loaded
        const titleCfg = config.ui.layout.title;
        if (titleCfg.portalSheetKey) {
            const portalFrames = this.sliceGridFrames(
                titleCfg.portalSheetKey,
                titleCfg.portalFrameWidth,
                titleCfg.portalFrameHeight,
                titleCfg.portalFrameCount,
                1,
                config.render.pixelArt
            );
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

        // Register optional spritesheet animations when loaded
        for (const [key, sheet] of Object.entries(config.assets.spritesheets)) {
            if (!this.loadedSheetKeys.has(key)) continue;
            if (config.render.pixelArt && this.textures.exists(key)) {
                this.textures.get(key).setFilter(Textures.FilterMode.NEAREST);
            }
            if (!sheet.animations) continue;
            const tex = this.textures.get(key);
            const maxFrameIdx = Math.max(0, tex.frameTotal - 2);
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

        emitGameOutput({
            type: 'game:ready',
            payload: {
                configId: config.meta.configId,
                version: config.meta.version,
                taskCount: config.tasks.length
            }
        });

        this.scene.start(this.returnScene || 'TitleScene', this.returnData);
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
