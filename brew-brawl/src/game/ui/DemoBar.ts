import { MASTER_CONFIG_URL } from '../config/ConfigLoader';
import { GameStore } from '../systems/GameStore';
import type { BrewBrawlApi } from '../types/game';

export function initDemoBar(api: BrewBrawlApi, onLayoutResize?: () => void): () => void {
    const bar = document.getElementById('demo-bar');
    const gameContainer = document.getElementById('game-container');
    const presetContainer = document.getElementById('demo-preset-buttons');
    const btnJson = document.getElementById('btnOpenJson');
    const btnProdToggle = document.getElementById('btnToggleProdView');

    const backdrop = document.getElementById('json-modal-backdrop');
    const textarea = document.getElementById('json-textarea') as HTMLTextAreaElement | null;
    const errorBar = document.getElementById('json-error-bar');
    const btnClose = document.getElementById('btnCloseJsonModal');
    const btnReset = document.getElementById('btnResetJsonModal');
    const btnApply = document.getElementById('btnApplyJsonModal');

    let prodPreviewHidden = false;

    const renderPresetButtons = () => {
        if (!presetContainer) return;
        const presets = api.getPresets();
        const activeKey = api.getSessionState().presetKey;
        presetContainer.innerHTML = '';

        if (presets.length <= 1) {
            return;
        }

        for (const preset of presets) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `demo-btn${preset.key === activeKey ? ' active' : ''}`;
            btn.dataset.presetKey = preset.key;
            btn.textContent = preset.label;
            btn.addEventListener('click', () => {
                void api.switchPreset(preset.key).then(syncUi);
            });
            presetContainer.appendChild(btn);
        }
    };

    const syncLayout = () => {
        const cfg = GameStore.getConfig();
        const showBar = cfg.meta.showDemoBar && !prodPreviewHidden;
        const aspect = cfg.render.logicalWidth / cfg.render.logicalHeight;

        const barHeight = showBar && bar ? Math.max(bar.getBoundingClientRect().height, 38) : 0;
        const availW = window.innerWidth;
        const availH = Math.max(160, window.innerHeight - barHeight);

        let boxW = Math.floor(availH * aspect);
        let boxH = availH;
        if (boxW > availW) {
            boxW = availW;
            boxH = Math.floor(availW / aspect);
        }

        if (gameContainer) {
            gameContainer.style.width = `${boxW}px`;
            gameContainer.style.height = `${boxH}px`;
        }
        if (bar && showBar) {
            bar.style.width = `${boxW}px`;
        }
        onLayoutResize?.();
        window.requestAnimationFrame(() => onLayoutResize?.());
    };

    const syncUi = () => {
        const cfg = GameStore.getConfig();
        const showBar = cfg.meta.showDemoBar && !prodPreviewHidden;

        if (bar) {
            bar.style.display = showBar ? 'flex' : 'none';
        }
        document.body.classList.toggle('prod-mode', !showBar);
        renderPresetButtons();
        syncLayout();
    };

    const showError = (msg: string | null) => {
        if (!errorBar) return;
        if (msg) {
            errorBar.textContent = msg;
            errorBar.classList.add('show');
        } else {
            errorBar.textContent = '';
            errorBar.classList.remove('show');
        }
    };

    const openModal = () => {
        if (!backdrop || !textarea) return;
        const raw = GameStore.getRawConfig() ?? GameStore.getConfig();
        textarea.value = JSON.stringify(raw, null, 2);
        showError(null);
        backdrop.classList.add('open');
    };

    const closeModal = () => {
        if (!backdrop) return;
        backdrop.classList.remove('open');
    };

    btnJson?.addEventListener('click', openModal);
    btnClose?.addEventListener('click', closeModal);

    btnProdToggle?.addEventListener('click', () => {
        prodPreviewHidden = true;
        syncUi();
    });

    btnReset?.addEventListener('click', async () => {
        if (!textarea) return;
        try {
            const res = await fetch(`${MASTER_CONFIG_URL}?_t=${Date.now()}`, {
                cache: 'no-store'
            });
            const json = await res.json();
            textarea.value = JSON.stringify(json, null, 2);
            showError(null);
        } catch (err) {
            showError(err instanceof Error ? err.message : String(err));
        }
    });

    btnApply?.addEventListener('click', async () => {
        if (!textarea) return;
        try {
            const parsed = JSON.parse(textarea.value) as unknown;
            await api.loadConfig(parsed, api.getSessionState().presetKey);
            showError(null);
            closeModal();
            syncUi();
        } catch (err) {
            showError(`Config Error: ${err instanceof Error ? err.message : String(err)}`);
        }
    });

    window.addEventListener('resize', syncLayout);
    syncUi();
    window.requestAnimationFrame(syncLayout);
    return syncUi;
}
