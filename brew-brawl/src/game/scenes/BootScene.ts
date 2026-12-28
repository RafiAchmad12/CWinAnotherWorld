import { Scene } from 'phaser';
import { probeAvailableAssets } from '../config/AssetProbe';
import { AudioManager } from '../systems/AudioManager';
import { GameStore } from '../systems/GameStore';
import { canTellLoadingStory, GAME_LOADED_KEY, LOAD_PROGRESS_KEY } from './LoadingStoryScene';

async function loadFontFace(fontFamily: string, url: string, weight: string): Promise<void> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return;

        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html')) return;

        const buffer = await res.arrayBuffer();
        const face = new FontFace(fontFamily, buffer, { weight });
        const loaded = await face.load();
        document.fonts.add(loaded);
    } finally {
        window.clearTimeout(timer);
    }
}

async function tryLoadCustomFont(fontFamily: string, fontUrl: string): Promise<void> {
    if (!fontUrl || typeof FontFace === 'undefined' || typeof document === 'undefined') {
        return;
    }

    try {
        await loadFontFace(fontFamily, fontUrl, '400');
        if (fontUrl.includes('-Regular.ttf')) {
            const boldUrl = fontUrl.replace('-Regular.ttf', '-Bold.ttf');
            await loadFontFace(fontFamily, boldUrl, '700').catch(() => {});
        }
    } catch {
        // Gracefully fall back to typography.fallbackFont when offline or font file absent
    }
}

export interface BootSceneInitData {
    returnScene?: string;
    returnData?: object;
}

export class BootScene extends Scene {
    private returnScene?: string;
    private returnData?: object;

    constructor() {
        super('BootScene');
    }

    public init(data?: BootSceneInitData): void {
        this.returnScene = data?.returnScene;
        this.returnData = data?.returnData;
    }

    public create(): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;
        const font = config.theme.typography.fallbackFont || 'sans-serif';

        this.cameras.main.setBackgroundColor(config.render.backgroundColor);

        // Render immediate shell so mobile WebView never shows a blank screen while probing
        this.add
            .text(w / 2, h / 2 - 28, config.meta.gameTitle, {
                fontFamily: font,
                fontSize: '42px',
                fontStyle: 'bold',
                color: p.accent,
                stroke: p.ink,
                strokeThickness: 8,
                align: 'center',
                wordWrap: { width: w - 80 }
            })
            .setOrigin(0.5);

        if (config.meta.brandName.trim()) {
            this.add
                .text(w / 2, h / 2 + 28, config.meta.brandName.trim(), {
                    fontFamily: font,
                    fontSize: '18px',
                    fontStyle: 'bold',
                    color: p.textLight,
                    align: 'center',
                    wordWrap: { width: w - 80 }
                })
                .setOrigin(0.5);
        }

        this.input.once('pointerdown', () => {
            AudioManager.unlock();
        });

        // The story belongs to a fresh start; asset reloads from the Studio skip it
        const story = !this.returnScene && canTellLoadingStory(config) ? this.scene.get('LoadingStoryScene') : null;
        this.registry.set(GAME_LOADED_KEY, false);
        this.registry.set(LOAD_PROGRESS_KEY, 0);
        const storyReady = new Promise<void>((resolve) => {
            if (!story) return resolve();
            story.events.once('create', () => resolve());
            story.events.once('shutdown', () => resolve());
            this.scene.launch('LoadingStoryScene');
        });

        void Promise.all([
            tryLoadCustomFont(config.theme.typography.fontFamily, config.theme.typography.fontUrl),
            tryLoadCustomFont(
                config.theme.typography.bodyFontFamily,
                config.theme.typography.bodyFontUrl
            ),
            probeAvailableAssets(config),
            storyReady
        ]).then(([, , availableAssets]) => {
            if (!this.scene.isActive()) return;
            this.scene.start('PreloadScene', {
                availableAssets,
                returnScene: this.returnScene,
                returnData: this.returnData
            });
        });
    }
}
