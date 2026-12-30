import { isMasterConfig, isStudioSession, MASTER_CONFIG_URL, SAVED_CONFIG_STORAGE_KEY } from '../config/ConfigLoader';
import { GameStore } from '../systems/GameStore';
import type { BrewBrawlApi, StudioSceneTarget, UnitAnimState } from '../types/game';
import type { NonItEditorController } from './editor/EditorForms';
import type { PreviewPicker } from './editor/PreviewPicker';

function isRecord(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export interface ViewportMetrics {
    width: number;
    height: number;
    safeTop: number;
    safeBottom: number;
}

export interface DemoBarHandle {
    syncUi: () => void;
    getViewportMetrics: () => ViewportMetrics;
}

export function initDemoBar(
    api: BrewBrawlApi,
    onLayoutResize?: (metrics: ViewportMetrics) => void
): DemoBarHandle {
    // Typing in a Studio field must stay there: the game reads Space, Enter and arrows from the window
    for (const type of ['keydown', 'keyup']) {
        document.addEventListener(type, (ev) => {
            const target = ev.target as HTMLElement | null;
            if (target?.matches?.('input, textarea, select')) ev.stopPropagation();
        });
    }

    const bar = document.getElementById('demo-bar');
    const configTitleEl = document.getElementById('demo-config-title');
    const navRail = document.getElementById('editor-nav-rail');
    const editorPane = document.getElementById('editor-pane');
    const workbenchCenter = document.getElementById('editor-workbench-center');

    const previewPane = document.getElementById('preview-pane');
    const previewHeader = document.getElementById('preview-dock-header');
    const phoneBezel = document.getElementById('phone-bezel');
    const gameContainer = document.getElementById('game-container');
    const presetContainer = document.getElementById('demo-preset-buttons');

    const sceneJumpBar = document.getElementById('scene-jump-bar');
    const previewModeBar = document.getElementById('preview-mode-bar');
    const resultToggleBar = document.getElementById('result-toggle-bar');
    const btnSimWin = document.getElementById('btnSimWin');
    const btnSimLose = document.getElementById('btnSimLose');

    const btnToolsMenu = document.getElementById('btnToolsMenu');
    const toolsMenu = document.getElementById('studio-tools-menu');
    const btnOpenJson = document.getElementById('btnOpenJson');
    const btnOpenOutput = document.getElementById('btnOpenOutput');
    const outputBackdrop = document.getElementById('output-modal-backdrop');
    const outputTextarea = document.getElementById('output-textarea') as HTMLTextAreaElement | null;
    const outputStatusHint = document.getElementById('output-status-hint');
    const btnCloseOutput = document.getElementById('btnCloseOutputModal');
    const btnCopyOutput = document.getElementById('btnCopyOutputModal');
    const btnClearOutput = document.getElementById('btnClearOutputModal');
    const btnOutputScopeLatest = document.getElementById('btnOutputScopeLatest');
    const btnOutputScopeLog = document.getElementById('btnOutputScopeLog');
    const btnResetTop = document.getElementById('btnResetConfig');
    const btnSaveTop = document.getElementById('btnSaveConfig');
    const btnDownload = document.getElementById('btnDownloadJson');
    const btnProdToggle = document.getElementById('btnToggleProdView');
    const btnBackToDev = document.getElementById('btnBackToDev');

    const localUploadInput = document.getElementById('studio-local-upload') as HTMLInputElement | null;
    const toastEl = document.getElementById('studio-toast');

    // JSON Inspector modal elements
    const backdrop = document.getElementById('json-modal-backdrop');
    const modalHeading = document.getElementById('json-modal-heading');
    const textarea = document.getElementById('json-textarea') as HTMLTextAreaElement | null;
    const errorBar = document.getElementById('json-error-bar');
    const btnClose = document.getElementById('btnCloseJsonModal');
    const btnResetModal = document.getElementById('btnResetJsonModal');
    const btnCopyModal = document.getElementById('btnCopyJsonModal');
    const btnScopeItem = document.getElementById('btnJsonScopeItem');
    const btnScopeFull = document.getElementById('btnJsonScopeFull');

    const isMobileTouchDevice =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(max-width: 768px) and (pointer: coarse)').matches;
    const explicitDemoParam =
        typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('demo') : null;
    const isExplicitDemoEnabled = explicitDemoParam === '1' || explicitDemoParam === 'true';
    const isStudioPermitted = (showDemoBarFlag: boolean): boolean => {
        // Hard production release guardrail: never leak Studio chrome on prod builds unless ?demo=1 is explicitly set
        return isStudioSession() && showDemoBarFlag;
    };
    let prodPreviewHidden = isMobileTouchDevice && !isExplicitDemoEnabled;
    let layoutRafId: number | null = null;
    let editorController: NonItEditorController | null = null;
    let picker: PreviewPicker | null = null;
    let pickMode = true;
    let editorLoadPromise: Promise<void> | null = null;
    let isCommittingFromForm = false;
    let isApplyingFromJson = false;
    let jsonScope: 'item' | 'full' = 'item';
    let outputScope: 'latest' | 'log' = 'latest';
    const outputEventsLog: Array<{ timestamp: string; event: unknown }> = [];
    let latestShiftResult: unknown = null;
    let simVictory = true;
    let lastKnownScene: StudioSceneTarget = 'TitleScene';
    let pendingUploadKey: string | null = null;
    let pendingUploadMode: 'image' | 'spritesheet' = 'image';
    let toastTimer: number | null = null;
    let hasUnsavedChanges = false;

    const setUnsavedChanges = (dirty: boolean) => {
        hasUnsavedChanges = dirty;
        if (!btnSaveTop) return;
        btnSaveTop.classList.toggle('has-changes', dirty);
        const labelSpan = btnSaveTop.querySelector('span');
        if (labelSpan) {
            labelSpan.textContent = dirty ? 'Simpan *' : 'Simpan';
        } else {
            btnSaveTop.textContent = dirty ? 'Simpan *' : 'Simpan';
        }
    };

    const showToast = (msg: string) => {
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        if (toastTimer !== null) window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => {
            toastEl.classList.remove('show');
        }, 2100);
    };

    const getRawRoot = (): Record<string, unknown> => {
        const raw = GameStore.getRawConfig();
        if (isRecord(raw)) {
            return JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;
        }
        return JSON.parse(JSON.stringify(GameStore.getConfig())) as Record<string, unknown>;
    };

    const getEditableTarget = (rawRoot: Record<string, unknown>): Record<string, unknown> => {
        if (isMasterConfig(rawRoot)) {
            const activeKey = api.getSessionState().presetKey;
            const presets = rawRoot.presets as Record<string, unknown>;
            if (isRecord(presets[activeKey])) {
                return presets[activeKey] as Record<string, unknown>;
            }
        }
        return rawRoot;
    };

    const drawTextureToCanvas = (cv: HTMLCanvasElement, key: string, frameIndex = 0) => {
        const ctx = cv.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.imageSmoothingEnabled = false;

        const info = key ? api.getTextureFrameInfo?.(key, frameIndex) : null;
        if (info) {
            if (info.sw <= 0 || info.sh <= 0) return;
            const scale = Math.min(cv.width / info.fullWidth, cv.height / info.fullHeight);
            const dw = Math.round(info.sw * scale);
            const dh = Math.round(info.sh * scale);
            const dx = Math.floor((cv.width - info.fullWidth * scale) / 2 + info.offsetX * scale);
            const dy = Math.floor((cv.height - info.fullHeight * scale) / 2 + info.offsetY * scale);
            ctx.drawImage(info.source, info.sx, info.sy, info.sw, info.sh, dx, dy, dw, dh);
            return;
        }

        const src = key ? api.getTexturePreviewSource?.(key) : null;
        if (!src) return;

        const sw = src instanceof HTMLImageElement ? src.naturalWidth || src.width : src.width;
        const sh = src instanceof HTMLImageElement ? src.naturalHeight || src.height : src.height;
        if (sw <= 0 || sh <= 0) return;

        const scale = Math.min(cv.width / sw, cv.height / sh);
        const dw = Math.round(sw * scale);
        const dh = Math.round(sh * scale);
        const dx = Math.floor((cv.width - dw) / 2);
        const dy = Math.floor((cv.height - dh) / 2);
        ctx.drawImage(src, dx, dy, dw, dh);
    };

    const syncSceneJumpUi = (forcedScene?: StudioSceneTarget) => {
        const resolved = forcedScene ?? api.getActiveSceneKey?.() ?? lastKnownScene;
        lastKnownScene = resolved;
        const activeScene = resolved;
        sceneJumpBar?.querySelectorAll<HTMLButtonElement>('.scene-tab-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.scene === activeScene);
        });
        if (resultToggleBar) {
            resultToggleBar.style.display = activeScene === 'ResultScene' ? 'flex' : 'none';
        }
        btnSimWin?.classList.toggle('active', simVictory);
        btnSimLose?.classList.toggle('active', !simVictory);
    };

    const jumpPreviewScene = (
        targetScene: StudioSceneTarget,
        opts?: { taskId?: string; enemyId?: string; victory?: boolean }
    ) => {
        if (opts?.victory !== undefined) {
            simVictory = opts.victory;
        }
        api.jumpToScene?.(targetScene, {
            taskId: opts?.taskId,
            enemyId: opts?.enemyId,
            victory: simVictory
        });
        syncSceneJumpUi(targetScene);
    };

    const syncPickMode = () => {
        previewModeBar?.querySelectorAll<HTMLButtonElement>('[data-preview-mode]').forEach((btn) => {
            const active = (btn.dataset.previewMode === 'pick') === pickMode;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
        const studioShown = isStudioPermitted(GameStore.getConfig().meta.showDemoBar) && !prodPreviewHidden;
        picker?.setActive(pickMode && studioShown);
    };

    const commitMutation = (mutator: (draft: Record<string, unknown>) => void) => {
        const fullDraft = getRawRoot();
        const target = getEditableTarget(fullDraft);
        mutator(target);
        setUnsavedChanges(true);

        isCommittingFromForm = true;
        void api
            .loadConfig(fullDraft, api.getSessionState().presetKey)
            .catch((err) => {
                console.error('[BrewBrawl] Live editor sync error:', err);
            })
            .finally(() => {
                isCommittingFromForm = false;
            });
    };

    const ensureEditorMounted = async () => {
        if (editorController) return;
        if (!editorLoadPromise) {
            editorLoadPromise = Promise.all([
                import('./editor/EditorForms'),
                import('./editor/lucideIcons'),
                import('./editor/shellIcons'),
                import('./editor/PreviewPicker')
            ]).then(([{ NonItEditorController }, { setButtonWithIcon }, { SHELL_ICONS }, { PreviewPicker }]) => {
                // Hydrate shell controls with crisp tree-shaken Lucide icons (zero emoji)
                setButtonWithIcon(btnOpenJson, SHELL_ICONS.Code2, 'Edit Data (JSON)', 14);
                setButtonWithIcon(btnResetTop, SHELL_ICONS.RotateCcw, 'Kembalikan ke Awal', 14);
                setButtonWithIcon(btnSaveTop, SHELL_ICONS.Save, hasUnsavedChanges ? 'Simpan *' : 'Simpan', 14);
                setButtonWithIcon(btnDownload, SHELL_ICONS.Download, 'Unduh Konfigurasi', 14);
                setButtonWithIcon(btnProdToggle, SHELL_ICONS.Smartphone, 'Pratinjau HP', 14);
                setButtonWithIcon(btnBackToDev, SHELL_ICONS.ArrowLeft, 'Kembali ke Studio', 14);
                setButtonWithIcon(modalHeading, SHELL_ICONS.Code2, 'JSON INSPECTOR', 15);
                setButtonWithIcon(btnClose, SHELL_ICONS.X, 'Tutup', 14);
                setButtonWithIcon(btnCopyModal, SHELL_ICONS.Copy, 'Copy JSON', 14);
                setButtonWithIcon(btnResetModal, SHELL_ICONS.RotateCcw, 'Reset Master', 14);

                if (!navRail || !workbenchCenter) return;

                editorController = new NonItEditorController(navRail, workbenchCenter, {
                    getEditableRoot: () => getEditableTarget(getRawRoot()),
                    getNormalized: () => GameStore.getConfig(),
                    commitMutation,
                    drawTexture: drawTextureToCanvas,
                    requestImageUpload: (textureKey: string, mode: 'image' | 'spritesheet' = 'image') => {
                        pendingUploadKey = textureKey;
                        pendingUploadMode = mode;
                        localUploadInput?.click();
                    },
                    previewUnitAnim: (unit: 'hero' | 'enemy', animName: UnitAnimState) => {
                        api.previewUnitAnim?.(unit, animName);
                    },
                    onFocusCleared: () => picker?.select(null),
                    previewAudio: (audioKey: string, heat?: number) => {
                        api.previewAudioKey?.(audioKey, heat);
                        showToast(`Memutar pratinjau ${audioKey}`);
                    },
                    onSectionChanged: (_section, targetScene, sceneOpts) => {
                        if (targetScene) {
                            jumpPreviewScene(targetScene, sceneOpts);
                        } else {
                            syncSceneJumpUi();
                        }
                    }
                });
                editorController.render(false);
                if (gameContainer) {
                    const controller = editorController;
                    picker = new PreviewPicker({
                        api,
                        container: gameContainer,
                        describe: (ref) => controller.describeComponent(ref),
                        onPick: (ref) => controller.openComponent(ref)
                    });
                    syncPickMode();
                }
                syncSceneJumpUi();
            });
        }
        await editorLoadPromise;
    };

    const renderPresetButtons = () => {
        if (!presetContainer) return;
        const presets = api.getPresets();
        const activeKey = api.getSessionState().presetKey;
        presetContainer.innerHTML = '';

        if (presets.length <= 1) return;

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

    let lastMetrics: ViewportMetrics = {
        width: GameStore.getConfig().render.logicalWidth,
        height: GameStore.getConfig().render.logicalHeight,
        safeTop: 0,
        safeBottom: 0
    };

    const readCssInset = (propName: string): number => {
        if (typeof window === 'undefined') return 0;
        const raw = window.getComputedStyle(document.documentElement).getPropertyValue(propName);
        const parsed = Number.parseFloat(raw);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    };

    const syncLayout = () => {
        const cfg = GameStore.getConfig();
        const isDevMode = isStudioPermitted(cfg.meta.showDemoBar) && !prodPreviewHidden;
        const baseW = cfg.render.logicalWidth;
        const baseH = cfg.render.logicalHeight;
        const aspect = baseW / baseH;

        const vv = window.visualViewport;
        let availW = Math.floor(vv?.width ?? window.innerWidth);
        let availH = Math.floor(vv?.height ?? window.innerHeight);

        if (isDevMode && previewPane) {
            const paneRect = previewPane.getBoundingClientRect();
            const headerH = previewHeader ? previewHeader.getBoundingClientRect().height + 12 : 0;
            const resH =
                resultToggleBar && resultToggleBar.style.display !== 'none'
                    ? resultToggleBar.getBoundingClientRect().height + 12
                    : 0;
            availW = Math.max(160, Math.floor(paneRect.width - 32));
            availH = Math.max(140, Math.floor(paneRect.height - headerH - resH - 28));
            if (phoneBezel) {
                phoneBezel.style.maxHeight = `${availH + 16}px`;
            }
        } else {
            if (previewPane) {
                const paneRect = previewPane.getBoundingClientRect();
                if (paneRect.width > 0 && paneRect.height > 0) {
                    availW = Math.floor(paneRect.width);
                    availH = Math.floor(paneRect.height);
                }
            }
            if (phoneBezel) {
                phoneBezel.style.maxHeight = '';
            }
        }

        let boxW = Math.floor(availH * aspect);
        let boxH = availH;
        let logicalW = baseW;
        let logicalH = baseH;
        let safeTop = 0;
        let safeBottom = 0;

        if (!isDevMode && availH >= availW) {
            // Portrait Mobile/Android WebView/PWA: fill 100% height dynamically across 16:9..21:9 screens
            boxW = availW;
            boxH = availH;
            logicalW = baseW;
            logicalH = Math.round(Math.max(1160, Math.min(1680, baseW * (availH / Math.max(1, availW)))));
            const pxToLogical = logicalH / Math.max(1, boxH);
            safeTop = Math.round(readCssInset('--sat') * pxToLogical);
            safeBottom = Math.round(readCssInset('--sab') * pxToLogical);
        } else if (boxW > availW) {
            boxW = availW;
            boxH = Math.floor(availW / aspect);
        }

        lastMetrics = { width: logicalW, height: logicalH, safeTop, safeBottom };
        GameStore.setSafeInsets(safeTop, safeBottom);

        if (gameContainer) {
            gameContainer.style.width = `${boxW}px`;
            gameContainer.style.height = `${boxH}px`;
        }
        onLayoutResize?.(lastMetrics);
        if (layoutRafId !== null) window.cancelAnimationFrame(layoutRafId);
        layoutRafId = window.requestAnimationFrame(() => {
            layoutRafId = null;
            onLayoutResize?.(lastMetrics);
        });
    };

    const syncUi = () => {
        const cfg = GameStore.getConfig();
        const studioAllowed = isStudioPermitted(cfg.meta.showDemoBar);
        const isDevMode = studioAllowed && !prodPreviewHidden;

        if (bar) bar.style.display = isDevMode ? 'flex' : 'none';
        if (navRail) navRail.style.display = isDevMode ? 'flex' : 'none';
        if (editorPane) editorPane.style.display = isDevMode ? 'flex' : 'none';
        if (previewHeader) previewHeader.style.display = isDevMode ? 'flex' : 'none';
        document.documentElement.style.setProperty('--game-bg', cfg.render.backgroundColor);
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cfg.render.backgroundColor);
        if (btnBackToDev) {
            const allowBackToDev = !isMobileTouchDevice || isExplicitDemoEnabled;
            btnBackToDev.style.display =
                studioAllowed && prodPreviewHidden && allowBackToDev ? 'inline-flex' : 'none';
        }
        if (configTitleEl) {
            configTitleEl.textContent = `${cfg.meta.brandName} • ${cfg.meta.gameTitle}`;
        }

        document.body.classList.toggle('prod-mode', !isDevMode);
        syncPickMode();
        renderPresetButtons();

        if (isDevMode) {
            void ensureEditorMounted().then(() => {
                if (!isCommittingFromForm) {
                    editorController?.render(true);
                } else {
                    editorController?.refreshLivePreviewsOnly();
                }
                syncSceneJumpUi();
                if (backdrop?.classList.contains('open') && !isApplyingFromJson) {
                    populateJsonTextarea();
                }
            });
        }

        syncLayout();
        window.requestAnimationFrame(syncLayout);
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

    const populateJsonTextarea = () => {
        if (!textarea) return;
        btnScopeItem?.classList.toggle('active', jsonScope === 'item');
        btnScopeFull?.classList.toggle('active', jsonScope === 'full');

        const fullRaw = getRawRoot();
        if (jsonScope === 'item' && editorController) {
            const target = getEditableTarget(fullRaw);
            const scope = editorController.getJsonScope();
            textarea.value = JSON.stringify(scope.extract(target), null, 2);
        } else {
            textarea.value = JSON.stringify(fullRaw, null, 2);
        }
        showError(null);
    };

    const openModal = () => {
        if (!backdrop) return;
        populateJsonTextarea();
        backdrop.classList.add('open');
    };

    const closeModal = () => {
        if (!backdrop) return;
        backdrop.classList.remove('open');
    };

    const saveConfigToProduction = async () => {
        const raw = getRawRoot();
        const serialized = JSON.stringify(raw);
        let savedLocal = false;
        let savedDisk = false;

        try {
            localStorage.setItem(SAVED_CONFIG_STORAGE_KEY, serialized);
            savedLocal = true;
        } catch (err) {
            console.warn('[BrewBrawl] Failed to persist config to localStorage:', err);
        }

        try {
            const res = await fetch('./__dev/save-config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: serialized
            });
            if (res.ok) {
                const payload = (await res.json()) as { ok?: boolean };
                savedDisk = Boolean(payload?.ok);
            }
        } catch {
            // Static production preview has no dev-save endpoint; localStorage handles persistence.
        }

        if (savedLocal || savedDisk) {
            setUnsavedChanges(false);
            showToast(
                savedDisk
                    ? 'Tersimpan ke masterconfig.json & browser! Siap dicoba di Mode Produksi'
                    : 'Tersimpan di browser! Siap dicoba di Mode Produksi (?demo=0)'
            );
        } else {
            showToast('Gagal menyimpan konfigurasi');
        }
    };

    const closeToolsMenu = () => {
        if (!toolsMenu || !btnToolsMenu) return;
        toolsMenu.hidden = true;
        btnToolsMenu.setAttribute('aria-expanded', 'false');
    };

    btnToolsMenu?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!toolsMenu || !btnToolsMenu) return;
        const nextOpen = toolsMenu.hidden;
        toolsMenu.hidden = !nextOpen;
        btnToolsMenu.setAttribute('aria-expanded', String(nextOpen));
    });
    document.addEventListener('click', (e) => {
        if (!toolsMenu || toolsMenu.hidden) return;
        const target = e.target as Node | null;
        if (target && (toolsMenu.contains(target) || btnToolsMenu?.contains(target))) return;
        closeToolsMenu();
    });
    toolsMenu?.querySelectorAll('button').forEach((item) => {
        item.addEventListener('click', () => closeToolsMenu());
    });

    const resetToMasterFile = async () => {
        const confirmed = window.confirm(
            'Kembalikan semua pengaturan ke versi awal?\nPerubahan yang belum diunduh akan hilang.'
        );
        if (!confirmed) return;
        try {
            try {
                localStorage.removeItem(SAVED_CONFIG_STORAGE_KEY);
            } catch {
                // Ignore storage restriction
            }
            const res = await fetch(`${MASTER_CONFIG_URL}?_t=${Date.now()}`, {
                cache: 'no-store'
            });
            const json = (await res.json()) as unknown;
            await api.loadConfig(json, api.getSessionState().presetKey);
            setUnsavedChanges(false);
            if (backdrop?.classList.contains('open')) {
                populateJsonTextarea();
            }
            showError(null);
            showToast('Konfigurasi dikembalikan ke masterconfig.json');
        } catch (err) {
            showError(err instanceof Error ? err.message : String(err));
        }
    };

    // Scene Jump & Result outcome listeners
    sceneJumpBar?.querySelectorAll<HTMLButtonElement>('.scene-tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.scene as StudioSceneTarget | undefined;
            if (target) jumpPreviewScene(target);
        });
    });

    previewModeBar?.querySelectorAll<HTMLButtonElement>('[data-preview-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
            pickMode = btn.dataset.previewMode === 'pick';
            syncPickMode();
        });
    });

    btnSimWin?.addEventListener('click', () => jumpPreviewScene('ResultScene', { victory: true }));
    btnSimLose?.addEventListener('click', () => jumpPreviewScene('ResultScene', { victory: false }));

    btnOpenJson?.addEventListener('click', openModal);
    btnClose?.addEventListener('click', closeModal);
    backdrop?.addEventListener('click', (ev) => {
        if (ev.target === backdrop) closeModal();
    });

    btnScopeItem?.addEventListener('click', () => {
        jsonScope = 'item';
        populateJsonTextarea();
    });
    btnScopeFull?.addEventListener('click', () => {
        jsonScope = 'full';
        populateJsonTextarea();
    });

    textarea?.addEventListener('input', () => {
        if (!textarea) return;
        try {
            const parsedSlice = JSON.parse(textarea.value) as unknown;
            let nextRoot: unknown = parsedSlice;
            if (jsonScope === 'item' && editorController) {
                const fullDraft = getRawRoot();
                const target = getEditableTarget(fullDraft);
                const merged = editorController.getJsonScope().merge(target, parsedSlice);
                if (isMasterConfig(fullDraft)) {
                    const presets = fullDraft.presets as Record<string, unknown>;
                    presets[api.getSessionState().presetKey] = merged;
                    nextRoot = fullDraft;
                } else {
                    nextRoot = merged;
                }
            }
            showError(null);
            setUnsavedChanges(true);
            isApplyingFromJson = true;
            void api
                .loadConfig(nextRoot, api.getSessionState().presetKey)
                .catch((err) => {
                    showError(`Config Error: ${err instanceof Error ? err.message : String(err)}`);
                })
                .finally(() => {
                    isApplyingFromJson = false;
                });
        } catch (err) {
            showError(`Menunggu JSON valid: ${err instanceof Error ? err.message : String(err)}`);
        }
    });

    btnCopyModal?.addEventListener('click', () => {
        if (!textarea) return;
        const copyPromise = navigator.clipboard?.writeText(textarea.value);
        if (copyPromise) {
            void copyPromise
                .then(() => showToast('JSON disalin ke clipboard'))
                .catch(() => showToast('Gagal menyalin otomatis'));
        } else {
            showToast('Clipboard tidak tersedia');
        }
    });

    btnResetModal?.addEventListener('click', () => void resetToMasterFile());
    btnResetTop?.addEventListener('click', () => void resetToMasterFile());
    btnSaveTop?.addEventListener('click', () => void saveConfigToProduction());

    btnDownload?.addEventListener('click', () => {
        const raw = getRawRoot();
        const blob = new Blob([JSON.stringify(raw, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'masterconfig.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('masterconfig.json berhasil diunduh');
    });

    localUploadInput?.addEventListener('change', () => {
        const file = localUploadInput.files?.[0];
        if (!file || !pendingUploadKey) return;

        const allowedMime = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
        if (!allowedMime.has(file.type) || file.size > 2.5 * 1024 * 1024) {
            showToast('Gunakan gambar PNG/JPG/WebP/GIF maks 2.5 MB');
            localUploadInput.value = '';
            pendingUploadKey = null;
            pendingUploadMode = 'image';
            return;
        }

        const targetKey = pendingUploadKey;
        const mode = pendingUploadMode;
        pendingUploadKey = null;
        pendingUploadMode = 'image';

        const reader = new FileReader();
        reader.onload = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            if (!dataUrl) return;

            if (mode === 'spritesheet') {
                const probeImg = new Image();
                probeImg.onload = () => {
                    const fh = Math.max(16, probeImg.naturalHeight || 64);
                    const fw = probeImg.naturalWidth >= fh * 2 ? fh : Math.max(16, probeImg.naturalWidth || 64);
                    const framesCount = Math.max(1, Math.floor((probeImg.naturalWidth || fw) / fw));
                    commitMutation((draft) => {
                        if (!isRecord(draft.assets)) draft.assets = {};
                        const assets = draft.assets as Record<string, unknown>;
                        if (!isRecord(assets.spritesheets)) assets.spritesheets = {};
                        const sheets = assets.spritesheets as Record<string, unknown>;
                        const prevSheet = isRecord(sheets[targetKey]) ? (sheets[targetKey] as Record<string, unknown>) : {};
                        const defaultAnims =
                            framesCount >= 10
                                ? {
                                      idle: { start: 0, end: 2, frameRate: 5, repeat: -1 },
                                      attack: { start: 3, end: 5, frameRate: 12, repeat: 0 },
                                      hit: { start: 6, end: 7, frameRate: 10, repeat: 0 },
                                      dead: { start: 8, end: 9, frameRate: 6, repeat: 0 }
                                  }
                                : {
                                      idle: { start: 0, end: Math.max(0, framesCount - 1), frameRate: 5, repeat: -1 }
                                  };
                        sheets[targetKey] = {
                            url: dataUrl,
                            frameWidth: fw,
                            frameHeight: fh,
                            animations: isRecord(prevSheet.animations) ? prevSheet.animations : defaultAnims
                        };
                    });
                    showToast(`Spritesheet terpasang untuk ${targetKey} (${framesCount} frame)`);
                };
                probeImg.src = dataUrl;
            } else {
                commitMutation((draft) => {
                    if (!isRecord(draft.assets)) draft.assets = {};
                    const assets = draft.assets as Record<string, unknown>;
                    if (!isRecord(assets.images)) assets.images = {};
                    (assets.images as Record<string, string>)[targetKey] = dataUrl;
                    if (isRecord(assets.spritesheets)) {
                        delete (assets.spritesheets as Record<string, unknown>)[targetKey];
                    }
                });
                showToast(`Gambar statis terpasang untuk ${targetKey}`);
            }
        };
        reader.readAsDataURL(file);
        localUploadInput.value = '';
    });

    btnProdToggle?.addEventListener('click', () => {
        prodPreviewHidden = true;
        syncUi();
    });

    btnBackToDev?.addEventListener('click', () => {
        prodPreviewHidden = false;
        syncUi();
    });

    const renderOutputModal = () => {
        if (!outputTextarea) return;
        btnOutputScopeLatest?.classList.toggle('active', outputScope === 'latest');
        btnOutputScopeLog?.classList.toggle('active', outputScope === 'log');
        if (outputScope === 'latest') {
            outputTextarea.value = latestShiftResult
                ? JSON.stringify(latestShiftResult, null, 2)
                : '// Belum ada hasil selesai (shift:completed).\n// Selesaikan 1 pertarungan atau buka tab "Log Event".';
        } else {
            outputTextarea.value =
                outputEventsLog.length > 0
                    ? JSON.stringify(outputEventsLog, null, 2)
                    : '// Belum ada event telemetri terekam.';
        }
        if (outputStatusHint) {
            outputStatusHint.textContent = `${outputEventsLog.length} event terekam • hook: window.BrewBrawl.onOutput / brew-brawl:output`;
        }
    };

    btnOpenOutput?.addEventListener('click', () => {
        renderOutputModal();
        outputBackdrop?.classList.add('open');
    });
    btnCloseOutput?.addEventListener('click', () => outputBackdrop?.classList.remove('open'));
    outputBackdrop?.addEventListener('click', (e) => {
        if (e.target === outputBackdrop) outputBackdrop.classList.remove('open');
    });
    btnOutputScopeLatest?.addEventListener('click', () => {
        outputScope = 'latest';
        renderOutputModal();
    });
    btnOutputScopeLog?.addEventListener('click', () => {
        outputScope = 'log';
        renderOutputModal();
    });
    btnClearOutput?.addEventListener('click', () => {
        outputEventsLog.length = 0;
        latestShiftResult = null;
        if (btnOpenOutput) btnOpenOutput.textContent = 'Output Telemetri IT';
        renderOutputModal();
        showToast('Log output dibersihkan');
    });
    btnCopyOutput?.addEventListener('click', () => {
        if (!outputTextarea) return;
        const copyPromise = navigator.clipboard?.writeText(outputTextarea.value);
        if (copyPromise) {
            void copyPromise
                .then(() => showToast('Output JSON disalin ke clipboard'))
                .catch(() => showToast('Gagal menyalin otomatis'));
        } else {
            showToast('Clipboard tidak tersedia');
        }
    });

    api.onOutput((ev) => {
        if (isStudioPermitted(GameStore.getConfig().meta.showDemoBar)) {
            outputEventsLog.push({ timestamp: new Date().toISOString(), event: ev });
            if (outputEventsLog.length > 100) {
                outputEventsLog.shift();
            }
            if (ev.type === 'shift:completed') {
                latestShiftResult = ev.payload;
            }
            if (btnOpenOutput) {
                btnOpenOutput.textContent = `Output Telemetri IT (${outputEventsLog.length})`;
            }
            if (outputBackdrop?.classList.contains('open')) {
                renderOutputModal();
            }
        }

        if (ev.type === 'game:ready' || ev.type === 'config:swapped') {
            editorController?.refreshAllCanvases();
            syncSceneJumpUi();
        } else if (ev.type === 'shift:started') {
            syncSceneJumpUi('BattleScene');
        } else if (ev.type === 'shift:completed') {
            syncSceneJumpUi('ResultScene');
        }
    });

    // Phones report one change several times in a row: measure once per frame
    let layoutRequested = false;
    const requestLayout = () => {
        if (layoutRequested) return;
        layoutRequested = true;
        window.requestAnimationFrame(() => {
            layoutRequested = false;
            syncLayout();
        });
    };
    window.addEventListener('resize', requestLayout);
    window.addEventListener('orientationchange', () => {
        window.setTimeout(syncLayout, 120);
    });
    window.visualViewport?.addEventListener('resize', requestLayout);
    syncUi();
    window.requestAnimationFrame(syncLayout);
    return {
        syncUi,
        getViewportMetrics: () => lastMetrics
    };
}
