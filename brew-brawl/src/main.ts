import {
    fetchConfigBundleFromUrl,
    isMasterConfig,
    isStudioSession,
    MASTER_CONFIG_URL,
    resolveConfigBundle,
    resolveQueryParams,
    SAVED_CONFIG_STORAGE_KEY
} from './game/config/ConfigLoader';
import { BrewBrawlGameController } from './game/main';
import { initAppShell, registerServiceWorker } from './game/systems/AppShell';
import { emitGameOutput, subscribeGameOutput } from './game/systems/EventBus';
import { GameStore } from './game/systems/GameStore';
import { initDemoBar } from './game/ui/DemoBar';
import type { BrewBrawlApi } from './game/types/game';

declare global {
    interface Window {
        BrewBrawl?: BrewBrawlApi;
    }
}

const isShippedSound = (url: unknown): boolean => typeof url === 'string' && url.startsWith('./assets/audio/');

function mergeMissingAssetKeys(savedRaw: unknown, baseRaw: unknown): unknown {
    if (!savedRaw || typeof savedRaw !== 'object' || Array.isArray(savedRaw)) return savedRaw;
    if (!baseRaw || typeof baseRaw !== 'object' || Array.isArray(baseRaw)) return savedRaw;

    const saved = savedRaw as Record<string, unknown>;
    const base = baseRaw as Record<string, unknown>;

    if (saved.assets && typeof saved.assets === 'object' && base.assets && typeof base.assets === 'object') {
        const sAssets = saved.assets as Record<string, unknown>;
        const bAssets = base.assets as Record<string, unknown>;
        for (const bucket of ['images', 'spritesheets', 'audio', 'music'] as const) {
            const bMap = bAssets[bucket];
            if (bMap && typeof bMap === 'object' && !Array.isArray(bMap)) {
                if (!sAssets[bucket] || typeof sAssets[bucket] !== 'object' || Array.isArray(sAssets[bucket])) {
                    sAssets[bucket] = {};
                }
                const sMap = sAssets[bucket] as Record<string, unknown>;
                for (const [k, v] of Object.entries(bMap as Record<string, unknown>)) {
                    if (!(k in sMap) || (bucket === 'audio' && isShippedSound(sMap[k]))) {
                        // Sounds from the shipped folder may have moved; uploads and links of one's own stay
                        sMap[k] = v;
                    } else if (bucket === 'spritesheets') {
                        // Same file as the shipped config: its frame layout describes the art on disk, a saved copy may be stale
                        const own = sMap[k] as { url?: unknown } | null;
                        if (own && own.url === (v as { url?: unknown } | null)?.url) sMap[k] = v;
                    }
                }
            }
        }
    }

    // Drafts saved before the loading story existed get the shipped one
    const sUi = saved.ui as Record<string, unknown> | undefined;
    const bUi = base.ui as Record<string, unknown> | undefined;
    if (sUi && bUi?.loadingStory && !('loadingStory' in sUi)) sUi.loadingStory = bUi.loadingStory;

    if (saved.presets && typeof saved.presets === 'object' && base.presets && typeof base.presets === 'object') {
        const sPresets = saved.presets as Record<string, unknown>;
        const bPresets = base.presets as Record<string, unknown>;
        for (const [pKey, pVal] of Object.entries(sPresets)) {
            if (pKey in bPresets) {
                mergeMissingAssetKeys(pVal, bPresets[pKey]);
            }
        }
    }
    return saved;
}

async function bootstrap(): Promise<void> {
    const query = resolveQueryParams();
    let initialBundle;
    let activeConfigUrl = query.configUrl;
    let isLiveEditedOverride = false;

    let baseBundle = null;
    try {
        baseBundle = await fetchConfigBundleFromUrl(
            activeConfigUrl,
            query.presetKey,
            query.demoOverride
        );
    } catch (err) {
        console.warn('[BrewBrawl] Config load failed, falling back to masterconfig.json:', err);
        activeConfigUrl = MASTER_CONFIG_URL;
        baseBundle = await fetchConfigBundleFromUrl(
            MASTER_CONFIG_URL,
            query.presetKey,
            query.demoOverride
        );
    }

    const allowSavedDraftOverride = import.meta.env.DEV || isStudioSession();
    if (allowSavedDraftOverride && activeConfigUrl === MASTER_CONFIG_URL && typeof localStorage !== 'undefined') {
        try {
            const savedRawText = localStorage.getItem(SAVED_CONFIG_STORAGE_KEY);
            if (savedRawText) {
                const parsed = mergeMissingAssetKeys(
                    JSON.parse(savedRawText) as unknown,
                    baseBundle.rawSource
                );
                initialBundle = resolveConfigBundle(parsed, query.presetKey, query.demoOverride);
                isLiveEditedOverride = true;
            }
        } catch (err) {
            console.warn('[BrewBrawl] Saved browser config invalid, ignoring:', err);
        }
    }

    if (!initialBundle) {
        initialBundle = baseBundle;
    }

    GameStore.initBundle(initialBundle);
    document.title = `${initialBundle.activeConfig.meta.gameTitle} — ${initialBundle.activeConfig.meta.brandName}`;

    let controller: BrewBrawlGameController | null = null;
    let syncDemoBar = () => {};

    const api: BrewBrawlApi = {
        getActiveConfig() {
            return GameStore.getConfig();
        },
        getPresets() {
            return GameStore.getPresets();
        },
        getSessionState() {
            return GameStore.getSession();
        },
        async switchPreset(presetKey: string) {
            const rawSource = GameStore.getRawConfig();
            const bundle =
                isLiveEditedOverride && isMasterConfig(rawSource)
                    ? resolveConfigBundle(rawSource, presetKey, query.demoOverride)
                    : await fetchConfigBundleFromUrl(activeConfigUrl, presetKey, query.demoOverride);

            GameStore.applyBundle(bundle, true);
            controller?.restartWithActiveConfig();
            syncDemoBar();
            emitGameOutput({
                type: 'config:swapped',
                payload: {
                    configId: bundle.activeConfig.meta.configId,
                    presetKey: bundle.activePresetKey,
                    taskCount: bundle.activeConfig.tasks.length
                }
            });
        },
        async loadConfig(rawConfig: unknown, label = 'custom') {
            isLiveEditedOverride = true;
            const prevConfig = GameStore.getConfig();
            const bundle = resolveConfigBundle(rawConfig, label, query.demoOverride);
            GameStore.applyBundle(bundle, false);
            controller?.applyLiveConfigUpdate(prevConfig, bundle.activeConfig);
            syncDemoBar();
            emitGameOutput({
                type: 'config:swapped',
                payload: {
                    configId: bundle.activeConfig.meta.configId,
                    presetKey: bundle.activePresetKey,
                    taskCount: bundle.activeConfig.tasks.length
                }
            });
        },
        getActiveSceneKey() {
            return controller?.getActiveSceneKey() ?? null;
        },
        onOutput(listener) {
            return subscribeGameOutput(listener);
        }
    };

    // Tools that skip scenes or fake results exist only while the Studio is open, never for players
    const studioTools: Partial<BrewBrawlApi> = {
        getTexturePreviewSource(key: string) {
            return controller?.getTexturePreviewSource(key) ?? null;
        },
        getTextureFrameInfo(key: string, frameIndex?: number) {
            return controller?.getTextureFrameInfo(key, frameIndex) ?? null;
        },
        previewUnitAnim(unit, animName) {
            controller?.previewUnitAnim(unit, animName);
        },
        jumpToScene(sceneKey, opts) {
            controller?.jumpToScene(sceneKey, opts);
        },
        previewAudioKey(audioKey: string, heat?: number) {
            controller?.previewAudioKey(audioKey, heat);
        },
        getPickBoxes() {
            return controller?.getPickBoxes() ?? [];
        }
    };
    if (isStudioSession()) Object.assign(api, studioTools);

    window.BrewBrawl = api;
    const stopWaiting = subscribeGameOutput((ev) => {
        if (ev.type !== 'game:ready') return;
        stopWaiting();
        registerServiceWorker();
    });
    const demoHandle = initDemoBar(api, (metrics) => {
        controller?.updateViewport(metrics.width, metrics.height, metrics.safeTop, metrics.safeBottom);
    });
    syncDemoBar = demoHandle.syncUi;
    const initMetrics = demoHandle.getViewportMetrics();
    controller = new BrewBrawlGameController('game-container', initMetrics.width, initMetrics.height);
    controller.getPhaserGame().events.once('ready', () => {
        document.getElementById('boot-splash')?.remove();
        syncDemoBar();
    });
}

// Bound right away: the browser may offer the install before the config has arrived
initAppShell();
document.addEventListener('DOMContentLoaded', () => {
    bootstrap().catch((err) => {
        console.error('[BrewBrawl] Start failed:', err);
        const splash = document.getElementById('boot-splash');
        splash?.classList.add('failed');
        splash?.addEventListener('click', () => window.location.reload());
        // The connection often comes back by itself
        window.addEventListener('online', () => window.location.reload(), { once: true });
    });
});
