import { AUTO, Game, Scale, Types } from 'phaser';
import { rebuildProceduralFallbacksInPlace } from './graphics/ProceduralAssetGenerator';
import { BattleScene } from './scenes/BattleScene';
import { BootScene } from './scenes/BootScene';
import { OrderBoardScene } from './scenes/OrderBoardScene';
import { PreloadScene } from './scenes/PreloadScene';
import { ResultScene } from './scenes/ResultScene';
import { TitleScene } from './scenes/TitleScene';
import { AudioManager } from './systems/AudioManager';
import { GameStore } from './systems/GameStore';
import type { GameConfig } from './types/config';

export class BrewBrawlGameController {
    private game: Game;
    private pendingLiveSyncTimer: number | null = null;

    constructor(parent: string) {
        const config = GameStore.getConfig();
        const phaserConfig: Types.Core.GameConfig = {
            type: AUTO,
            width: config.render.logicalWidth,
            height: config.render.logicalHeight,
            parent,
            backgroundColor: config.render.backgroundColor,
            pixelArt: config.render.pixelArt,
            smoothPixelArt: config.render.smoothPixelArt,
            roundPixels: config.render.roundPixels,
            scale: {
                mode: Scale.FIT,
                autoCenter: Scale.CENTER_BOTH
            },
            scene: [BootScene, PreloadScene, TitleScene, OrderBoardScene, BattleScene, ResultScene]
        };

        this.game = new Game(phaserConfig);
    }

    public restartWithActiveConfig(): void {
        AudioManager.stopBgm(true);
        const activeScenes = this.game.scene.getScenes(true);
        for (const scene of activeScenes) {
            this.game.scene.stop(scene.scene.key);
        }
        const cfg = GameStore.getConfig();
        document.title = `${cfg.meta.gameTitle} — ${cfg.meta.brandName}`;
        this.game.scene.start('BootScene');
    }

    public applyLiveConfigUpdate(prevConfig: GameConfig, nextConfig: GameConfig): void {
        if (this.pendingLiveSyncTimer !== null && typeof window !== 'undefined') {
            window.clearTimeout(this.pendingLiveSyncTimer);
            this.pendingLiveSyncTimer = null;
        }

        document.title = `${nextConfig.meta.gameTitle} — ${nextConfig.meta.brandName}`;

        const activeScenes = this.game.scene.getScenes(true);
        const playable = activeScenes.find((s) =>
            ['BattleScene', 'OrderBoardScene', 'ResultScene', 'TitleScene'].includes(s.scene.key)
        );

        if (!playable) {
            this.restartWithActiveConfig();
            return;
        }

        if (playable instanceof BattleScene && playable.isBusyAnimating()) {
            this.pendingLiveSyncTimer = window.setTimeout(() => {
                this.applyLiveConfigUpdate(prevConfig, GameStore.getConfig());
            }, 90);
            return;
        }

        const returnScene = playable.scene.key;
        let returnData: unknown = undefined;
        if (playable instanceof BattleScene) {
            const engine = playable.getBattleEngine();
            engine.syncConfig(nextConfig);
            returnData = {
                taskId: engine.getState().task.id,
                preservedEngine: engine
            };
        }

        const assetUrlsChanged =
            JSON.stringify(prevConfig.assets.images) !== JSON.stringify(nextConfig.assets.images) ||
            JSON.stringify(prevConfig.assets.spritesheets) !==
                JSON.stringify(nextConfig.assets.spritesheets) ||
            JSON.stringify(prevConfig.assets.audio) !== JSON.stringify(nextConfig.assets.audio) ||
            prevConfig.theme.typography.fontUrl !== nextConfig.theme.typography.fontUrl;

        if (assetUrlsChanged) {
            AudioManager.stopBgm(true);
            for (const scene of activeScenes) {
                this.game.scene.stop(scene.scene.key);
            }
            this.game.scene.start('BootScene', { returnScene, returnData });
            return;
        }

        const paletteOrFallbackChanged =
            JSON.stringify(prevConfig.theme.palette) !== JSON.stringify(nextConfig.theme.palette) ||
            JSON.stringify(prevConfig.assets.pixelFallbacks) !==
                JSON.stringify(nextConfig.assets.pixelFallbacks) ||
            prevConfig.render.pixelArt !== nextConfig.render.pixelArt;

        const requiredKeys = [
            nextConfig.hero.spriteKey,
            ...nextConfig.enemies.map((e) => e.spriteKey),
            ...nextConfig.cards.map((c) => c.iconKey),
            ...nextConfig.tasks.map((t) => t.menuIconKey),
            ...Object.values(nextConfig.ui.icons)
        ];
        const hasMissingTexture = requiredKeys.some((k) => k && !playable.textures.exists(k));

        if (paletteOrFallbackChanged || hasMissingTexture) {
            rebuildProceduralFallbacksInPlace(playable, nextConfig);
        }

        if (
            prevConfig.audioSettings.bgmEnabled !== nextConfig.audioSettings.bgmEnabled ||
            prevConfig.audioSettings.synthFallbackPreset !==
                nextConfig.audioSettings.synthFallbackPreset
        ) {
            AudioManager.stopBgm(false);
        }

        playable.scene.restart(returnData as Record<string, unknown> | undefined);
    }

    public getTexturePreviewSource(key: string): HTMLImageElement | HTMLCanvasElement | null {
        if (!key || !this.game.textures.exists(key)) return null;
        const src = this.game.textures.get(key).getSourceImage();
        if (src instanceof HTMLImageElement || src instanceof HTMLCanvasElement) {
            return src;
        }
        return null;
    }

    public getPhaserGame(): Game {
        return this.game;
    }
}
