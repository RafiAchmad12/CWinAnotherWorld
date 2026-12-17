import { Scene } from 'phaser';
import { probeAvailableAssets } from '../config/AssetProbe';
import { AudioManager } from '../systems/AudioManager';
import { GameStore } from '../systems/GameStore';

async function loadFontFace(fontFamily: string, url: string, weight: string): Promise<void> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1400);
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
        this.cameras.main.setBackgroundColor(config.render.backgroundColor);

        this.input.once('pointerdown', () => {
            AudioManager.unlock();
        });

        void Promise.all([
            tryLoadCustomFont(config.theme.typography.fontFamily, config.theme.typography.fontUrl),
            tryLoadCustomFont(
                config.theme.typography.bodyFontFamily,
                config.theme.typography.bodyFontUrl
            ),
            probeAvailableAssets(config)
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
