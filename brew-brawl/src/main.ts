import {
    fetchConfigBundleFromUrl,
    isMasterConfig,
    MASTER_CONFIG_URL,
    resolveConfigBundle,
    resolveQueryParams,
    SAVED_CONFIG_STORAGE_KEY
} from './game/config/ConfigLoader';
import { BrewBrawlGameController } from './game/main';
import { emitGameOutput, subscribeGameOutput } from './game/systems/EventBus';
import { GameStore } from './game/systems/GameStore';
import { initDemoBar } from './game/ui/DemoBar';
import type { BrewBrawlApi } from './game/types/game';

declare global {
    interface Window {
        BrewBrawl?: BrewBrawlApi;
    }
}

async function bootstrap(): Promise<void> {
    const query = resolveQueryParams();
    let initialBundle;
    let activeConfigUrl = query.configUrl;
    let isLiveEditedOverride = false;

    if (activeConfigUrl === MASTER_CONFIG_URL && typeof localStorage !== 'undefined') {
        try {
            const savedRawText = localStorage.getItem(SAVED_CONFIG_STORAGE_KEY);
            if (savedRawText) {
                const parsed = JSON.parse(savedRawText) as unknown;
                initialBundle = resolveConfigBundle(parsed, query.presetKey, query.demoOverride);
                isLiveEditedOverride = true;
            }
        } catch (err) {
            console.warn('[BrewBrawl] Saved browser config invalid, ignoring:', err);
        }
    }

    if (!initialBundle) {
        try {
            initialBundle = await fetchConfigBundleFromUrl(
                activeConfigUrl,
                query.presetKey,
                query.demoOverride
            );
        } catch (err) {
            console.warn('[BrewBrawl] Config load failed, falling back to masterconfig.json:', err);
            activeConfigUrl = MASTER_CONFIG_URL;
            initialBundle = await fetchConfigBundleFromUrl(
                MASTER_CONFIG_URL,
                query.presetKey,
                query.demoOverride
            );
        }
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
        getActiveSceneKey() {
            return controller?.getActiveSceneKey() ?? null;
        },
        previewAudioKey(audioKey: string) {
            controller?.previewAudioKey(audioKey);
        },
        onOutput(listener) {
            return subscribeGameOutput(listener);
        }
    };

    window.BrewBrawl = api;
    syncDemoBar = initDemoBar(api, () => {
        controller?.getPhaserGame().scale.refresh();
    });
    controller = new BrewBrawlGameController('game-container');
    controller.getPhaserGame().events.once('ready', () => {
        syncDemoBar();
    });
}

document.addEventListener('DOMContentLoaded', () => {
    void bootstrap();
});
