import { AUTO, Game, Scale, Scenes, Types } from 'phaser';
import { rebuildProceduralFallbacksInPlace } from './graphics/ProceduralAssetGenerator';
import { collectPickBoxes } from './graphics/StudioPick';
import { BattleScene } from './scenes/BattleScene';
import { BootScene } from './scenes/BootScene';
import { GAME_LOADED_KEY, LoadingStoryScene } from './scenes/LoadingStoryScene';
import { OrderBoardScene } from './scenes/OrderBoardScene';
import { PreloadScene } from './scenes/PreloadScene';
import { ResultScene } from './scenes/ResultScene';
import { TitleScene } from './scenes/TitleScene';
import { AudioManager } from './systems/AudioManager';
import { subscribeGameOutput } from './systems/EventBus';
import { guardFrames, guardTouches } from './systems/GameHealth';
import { GameStore } from './systems/GameStore';
import type { GameConfig } from './types/config';
import type { PickBox, ShiftCompletedPayload, StudioSceneTarget, TextureFrameSourceInfo, UnitAnimState } from './types/game';

/** A file that takes longer than this on a weak connection gives way to its drawn stand-in. */
const FILE_TIMEOUT_MS = 12000;
/** Errors closer together than this mean the last way back did not help. */
const RECOVERY_WINDOW_MS = 10000;

export class BrewBrawlGameController {
    private game: Game;
    private pendingLiveSyncTimer: number | null = null;
    private pendingResizeTimer: number | null = null;
    /** Screen size and insets each scene was last laid out for. */
    private readonly builtFor = new Map<string, string>();
    private pendingJump: {
        sceneKey: StudioSceneTarget;
        opts?: { taskId?: string; enemyId?: string; victory?: boolean };
    } | null = null;

    private lastRecovery: { at: number; scene: string } | null = null;

    private clearPendingLiveSync(): void {
        if (this.pendingLiveSyncTimer !== null && typeof window !== 'undefined') {
            window.clearTimeout(this.pendingLiveSyncTimer);
            this.pendingLiveSyncTimer = null;
        }
    }

    constructor(parent: string, initialWidth?: number, initialHeight?: number) {
        const config = GameStore.getConfig();
        const phaserConfig: Types.Core.GameConfig = {
            type: AUTO,
            width: initialWidth ?? config.render.logicalWidth,
            height: initialHeight ?? config.render.logicalHeight,
            parent,
            backgroundColor: config.render.backgroundColor,
            pixelArt: config.render.pixelArt,
            smoothPixelArt: config.render.smoothPixelArt,
            roundPixels: config.render.roundPixels,
            fps: {
                target: 60,
                smoothStep: true
            },
            render: {
                antialias: !config.render.pixelArt,
                // Phaser picks the sampler from an interpolated varying. On rotated quads some GPUs round
                // it to the wrong unit, which tears holes in card text; one texture per batch avoids it.
                maxTextures: 1,
                powerPreference: 'high-performance'
            },
            scale: {
                mode: Scale.FIT,
                autoCenter: Scale.CENTER_BOTH
            },
            loader: { timeout: FILE_TIMEOUT_MS, maxRetries: 1 },
            // AudioManager plays everything; Phaser would open a second audio device for nothing
            audio: { noAudio: true },
            callbacks: {
                postBoot: (game) => {
                    guardFrames(game, () => this.recover());
                    guardTouches(game);
                }
            },
            scene: [BootScene, PreloadScene, TitleScene, OrderBoardScene, BattleScene, ResultScene, LoadingStoryScene]
        };

        this.game = new Game(phaserConfig);
        this.game.events.once('ready', () => {
            for (const scene of this.game.scene.scenes) {
                scene.events.on('create', () => this.builtFor.set(scene.scene.key, this.viewportSignature()));
            }
        });
        subscribeGameOutput((ev) => {
            if (ev.type === 'game:ready' && this.pendingJump) {
                const next = this.pendingJump;
                this.pendingJump = null;
                window.requestAnimationFrame(() => this.jumpToScene(next.sceneKey, next.opts));
            }
        });
    }

    /** After an error in the loop: a fight goes back to its last saved turn, anything else to the title. */
    private recover(): void {
        const now = performance.now();
        const again = this.lastRecovery !== null && now - this.lastRecovery.at < RECOVERY_WINDOW_MS;
        // The title itself keeps failing: restarting it over and over would only make things worse
        if (again && this.lastRecovery?.scene === 'TitleScene') return;
        const started = this.game.scene.scenes.filter(({ sys }) => {
            const { status } = sys.settings;
            return status >= Scenes.START && status <= Scenes.SLEEPING;
        });
        const resume = !again && started.some((s) => s.scene.key === 'BattleScene') && GameStore.hasSavedBattle();
        const scene = resume ? 'BattleScene' : 'TitleScene';
        this.lastRecovery = { at: now, scene };
        this.clearPendingLiveSync();
        for (const s of started) this.game.scene.stop(s.scene.key);
        this.game.registry.set(GAME_LOADED_KEY, true);
        this.game.scene.start(scene, resume ? { resume: true } : undefined);
    }

    /** A scene that is still fetching files does not count as active, so ask the loader's own flag as well. */
    private isLoaded(): boolean {
        return this.game.registry.get(GAME_LOADED_KEY) === true && !this.game.scene.isActive('PreloadScene');
    }

    /** Clears the flag right away: a scene jump may arrive before the boot scene has had its first frame. */
    private startLoading(data?: { returnScene: string; returnData?: unknown }): void {
        this.game.registry.set(GAME_LOADED_KEY, false);
        this.game.scene.start('BootScene', data);
    }

    public restartWithActiveConfig(): void {
        this.clearPendingLiveSync();
        AudioManager.stopBgm(true);
        const activeScenes = this.game.scene.getScenes(true);
        for (const scene of activeScenes) {
            this.game.scene.stop(scene.scene.key);
        }
        this.game.scene.stop('PreloadScene');
        const cfg = GameStore.getConfig();
        document.title = `${cfg.meta.gameTitle} — ${cfg.meta.brandName}`;
        this.startLoading();
    }

    public applyLiveConfigUpdate(prevConfig: GameConfig, nextConfig: GameConfig): void {
        this.clearPendingLiveSync();

        document.title = `${nextConfig.meta.gameTitle} — ${nextConfig.meta.brandName}`;

        const activeScenes = this.game.scene.getScenes(true);
        const playable = activeScenes.find(
            (s) =>
                ['BattleScene', 'OrderBoardScene', 'ResultScene', 'TitleScene'].includes(s.scene.key) ||
                (s.scene.key === 'LoadingStoryScene' && this.isLoaded())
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

        if (playable instanceof LoadingStoryScene) {
            returnData = { preview: true };
        }

        if (playable instanceof OrderBoardScene) {
            returnData = { focusTaskId: playable.focusTaskId };
        }

        const assetUrlsChanged =
            JSON.stringify(prevConfig.assets.images) !== JSON.stringify(nextConfig.assets.images) ||
            JSON.stringify(prevConfig.assets.spritesheets) !==
                JSON.stringify(nextConfig.assets.spritesheets) ||
            JSON.stringify(prevConfig.assets.audio) !== JSON.stringify(nextConfig.assets.audio) ||
            JSON.stringify(prevConfig.ui.components.cardSheet) !==
                JSON.stringify(nextConfig.ui.components.cardSheet) ||
            prevConfig.ui.layout.title.portalSheetKey !== nextConfig.ui.layout.title.portalSheetKey ||
            prevConfig.ui.layout.title.portalFrameWidth !== nextConfig.ui.layout.title.portalFrameWidth ||
            prevConfig.ui.layout.title.portalFrameHeight !== nextConfig.ui.layout.title.portalFrameHeight ||
            prevConfig.ui.layout.title.portalFrameCount !== nextConfig.ui.layout.title.portalFrameCount ||
            prevConfig.theme.typography.fontUrl !== nextConfig.theme.typography.fontUrl ||
            prevConfig.theme.typography.bodyFontUrl !== nextConfig.theme.typography.bodyFontUrl;

        if (assetUrlsChanged) {
            AudioManager.stopBgm(true);
            for (const scene of activeScenes) {
                this.game.scene.stop(scene.scene.key);
            }
            this.startLoading({ returnScene, returnData });
            return;
        }

        const paletteOrFallbackChanged =
            JSON.stringify(prevConfig.theme.palette) !== JSON.stringify(nextConfig.theme.palette) ||
            JSON.stringify(prevConfig.assets.pixelFallbacks) !==
                JSON.stringify(nextConfig.assets.pixelFallbacks) ||
            prevConfig.render.pixelArt !== nextConfig.render.pixelArt;

        const comps = nextConfig.ui.components;
        const requiredKeys = [
            nextConfig.hero.spriteKey,
            ...(nextConfig.hero.portraitKey ? [nextConfig.hero.portraitKey] : []),
            ...(nextConfig.ui.layout.title.mascot.spriteKeyOverride
                ? [nextConfig.ui.layout.title.mascot.spriteKeyOverride]
                : []),
            ...(nextConfig.ui.layout.title.portalSheetKey
                ? [nextConfig.ui.layout.title.portalSheetKey]
                : []),
            comps.primaryButton.textureKey,
            comps.secondaryButton.textureKey,
            comps.endTurnButton.textureKey,
            comps.hudButton.textureKey,
            comps.panel.textureKey,
            comps.cardFrame.textureKey,
            comps.receiptPaper.textureKey,
            ...nextConfig.enemies.map((e) => e.spriteKey),
            ...nextConfig.enemies.flatMap((e) => e.intentLoop.map((i) => i.iconKey)),
            ...nextConfig.cards.map((c) => c.iconKey),
            ...nextConfig.tasks.map((t) => t.menuIconKey),
            ...nextConfig.tasks.map((t) => t.stageOverride?.bgKey ?? ''),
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

    public getActiveSceneKey(): StudioSceneTarget | null {
        const active = this.game.scene.getScenes(true);
        const match = active.find((s) =>
            ['LoadingStoryScene', 'TitleScene', 'OrderBoardScene', 'BattleScene', 'ResultScene'].includes(s.scene.key)
        );
        return (match?.scene.key as StudioSceneTarget | undefined) ?? null;
    }

    public jumpToScene(
        sceneKey: StudioSceneTarget,
        opts?: { taskId?: string; enemyId?: string; victory?: boolean }
    ): void {
        this.clearPendingLiveSync();
        const active = this.game.scene.getScenes(true);
        if (!this.isLoaded()) {
            this.pendingJump = { sceneKey, opts };
            // Someone is waiting for a certain screen: no story first
            this.game.scene.stop('LoadingStoryScene');
            return;
        }
        this.pendingJump = null;

        const cfg = GameStore.getConfig();
        const task =
            (opts?.taskId ? GameStore.getTaskById(opts.taskId) : undefined) ?? cfg.tasks[0];

        if (sceneKey === 'ResultScene') {
            const victory = opts?.victory ?? true;
            const turns = victory ? Math.min(3, cfg.receiptRanks[0]?.maxTurns ?? 3) : 6;
            const heroMaxHp = Math.max(1, cfg.hero.maxHp + task.modifiers.heroMaxHpDelta);
            const rank = victory
                ? cfg.receiptRanks.find((r) => turns <= r.maxTurns) ??
                  cfg.receiptRanks[cfg.receiptRanks.length - 1]
                : cfg.defeatRank;
            const enemyNames = task.waves.map(
                (w) => (cfg.enemies.find((e) => e.id === w.enemyId) ?? cfg.enemies[0]).name
            );
            const completedIds = GameStore.getSession().completedTaskIds;
            const previewHpRemaining = victory ? Math.max(1, heroMaxHp - 6) : 0;
            const previewResult: ShiftCompletedPayload = {
                configId: cfg.meta.configId,
                taskId: task.id,
                menuName: task.menuName,
                enemyNames,
                victory,
                wavesCleared: victory ? task.waves.length : 0,
                totalWaves: task.waves.length,
                turns,
                heroHpRemaining: previewHpRemaining,
                heroMaxHp,
                heroHpRatio: Number((previewHpRemaining / heroMaxHp).toFixed(4)),
                totalDamageDealt: victory ? 28 : 14,
                totalDamageBlocked: victory ? 12 : 6,
                cardsPlayed: victory ? 8 : 5,
                durationMs: 24500,
                score: victory ? task.rewardPoints + 190 : 0,
                rankTitle: rank.title,
                rankComment: rank.comment,
                receiptNote: task.receiptNote,
                completedTaskIds: completedIds,
                completedTaskCount: completedIds.length,
                totalTasks: cfg.tasks.length,
                allTasksCompleted: false,
                endedAt: new Date().toISOString()
            };
            GameStore.setLastResult(previewResult, false);
        }

        const currentPlayable = this.getActiveSceneKey();
        if (
            currentPlayable === sceneKey &&
            sceneKey !== 'ResultScene' &&
            !opts?.taskId &&
            !opts?.enemyId
        ) {
            return;
        }

        for (const scene of active) {
            this.game.scene.stop(scene.scene.key);
        }
        if (sceneKey === 'LoadingStoryScene') {
            this.game.scene.start(sceneKey, { preview: true });
        } else if (sceneKey === 'BattleScene') {
            this.game.scene.start('BattleScene', {
                taskId: task.id,
                enemyId: opts?.enemyId
            });
        } else {
            this.game.scene.start(sceneKey, { focusTaskId: opts?.taskId });
        }
    }

    /** Tagged components of the screen being previewed; pressing none of them means the backdrop. */
    public getPickBoxes(): PickBox[] {
        const key = this.getActiveSceneKey();
        return key ? collectPickBoxes(this.game.scene.getScene(key)) : [];
    }

    public previewAudioKey(audioKey: string, heat?: number): void {
        const active = this.game.scene.getScenes(true)[0];
        if (!active) return;
        AudioManager.unlock();
        if (GameStore.getConfig().assets.music[audioKey] || audioKey.startsWith('bgm_')) {
            if (heat !== undefined) AudioManager.setMusicHeat(heat);
            AudioManager.startBgm(active, audioKey, GameStore.getConfig());
        } else {
            AudioManager.playSfx(active, audioKey);
        }
    }

    public previewUnitAnim(unit: 'hero' | 'enemy', animName: UnitAnimState): void {
        const battle = this.game.scene.getScene('BattleScene');
        if (battle instanceof BattleScene && battle.scene.isActive()) {
            battle.previewUnitAnim(unit, animName);
        }
    }

    public getTextureFrameInfo(key: string, frameIndex = 0): TextureFrameSourceInfo | null {
        if (!key || !this.game.textures.exists(key)) return null;
        const tex = this.game.textures.get(key);
        const src = tex.getSourceImage();
        if (!(src instanceof HTMLImageElement || src instanceof HTMLCanvasElement)) {
            return null;
        }
        const totalFrames = Math.max(1, tex.frameTotal - 1); // exclude __BASE
        if (tex.has('0')) {
            const safeIdx = Math.max(0, Math.min(totalFrames - 1, frameIndex));
            const frame = tex.get(safeIdx);
            return {
                source: src,
                sx: frame.cutX,
                sy: frame.cutY,
                sw: frame.cutWidth,
                sh: frame.cutHeight,
                frameCount: totalFrames
            };
        }
        const sw = src instanceof HTMLImageElement ? src.naturalWidth || src.width : src.width;
        const sh = src instanceof HTMLImageElement ? src.naturalHeight || src.height : src.height;
        return { source: src, sx: 0, sy: 0, sw, sh, frameCount: 1 };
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

    public updateViewport(width: number, height: number, safeTop: number, safeBottom: number): void {
        GameStore.setSafeInsets(safeTop, safeBottom);
        const { width: curW, height: curH } = this.game.scale;
        if (Math.abs(curW - width) >= 2 || Math.abs(curH - height) >= 2) {
            this.game.scale.setGameSize(width, height);
        }
        this.game.scale.refresh();
        this.scheduleRelayout(90);
    }

    private viewportSignature(): string {
        const { width, height } = this.game.scale;
        const safe = GameStore.getSafeInsets();
        return [width, height, safe.top, safe.bottom].join('|');
    }

    private scheduleRelayout(delayMs: number): void {
        if (this.pendingResizeTimer !== null) window.clearTimeout(this.pendingResizeTimer);
        this.pendingResizeTimer = window.setTimeout(() => {
            this.pendingResizeTimer = null;
            this.relayoutActiveScene();
        }, delayMs);
    }

    /**
     * Rebuilds the visible scene when it was laid out for another screen size. The tap that enters
     * fullscreen may also have started something, so a busy scene finishes that first.
     */
    private relayoutActiveScene(): void {
        const key = this.getActiveSceneKey();
        if (!key || !this.builtFor.has(key) || this.builtFor.get(key) === this.viewportSignature()) return;
        const scene = this.game.scene.getScene(key);

        if (scene instanceof LoadingStoryScene) {
            scene.relayout();
            this.builtFor.set(key, this.viewportSignature());
            return;
        }
        const busy =
            (scene instanceof BattleScene && (scene.isBusyAnimating() || scene.isModalOpen())) ||
            ((scene instanceof TitleScene || scene instanceof OrderBoardScene) && scene.isBusy());
        if (busy) {
            this.scheduleRelayout(150);
            return;
        }
        if (scene instanceof BattleScene) {
            const engine = scene.getBattleEngine();
            scene.scene.restart({ taskId: engine.getState().task.id, preservedEngine: engine });
        } else if (scene instanceof OrderBoardScene) {
            scene.scene.restart({ focusTaskId: scene.focusTaskId });
        } else {
            scene.scene.restart();
        }
    }
}
