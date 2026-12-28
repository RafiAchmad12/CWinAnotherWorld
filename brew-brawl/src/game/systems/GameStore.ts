import type { GameConfig, PresetDescriptor, ResolvedConfigBundle, TaskDef } from '../types/config';
import type { SessionState, ShiftCompletedPayload } from '../types/game';

class GameStoreImpl {
    private config!: GameConfig;
    private rawSource: unknown = null;
    private isMaster = false;
    private presets: PresetDescriptor[] = [];
    private bestTaskResults: Record<string, { score: number; rankTitle: string }> = {};
    private lastWasRecord = false;
    private safeInsets: { top: number; bottom: number } = { top: 0, bottom: 0 };
    private session: SessionState = {
        presetKey: 'cafe',
        completedTaskIds: [],
        soundEnabled: true
    };

    public initBundle(bundle: ResolvedConfigBundle): void {
        this.config = bundle.activeConfig;
        this.rawSource = bundle.rawSource;
        this.isMaster = bundle.isMaster;
        this.presets = [...bundle.presets];
        this.bestTaskResults = {};
        this.lastWasRecord = false;
        this.session = {
            presetKey: bundle.activePresetKey,
            completedTaskIds: [],
            soundEnabled: bundle.activeConfig.audioSettings.enabledByDefault
        };
        this.restoreProgress();
    }

    private storageKey(): string {
        return `brew-brawl:progress:${this.config.meta.configId}`;
    }

    /** Records and sound choice live on this device only. Storage may be blocked in a WebView, so failures are ignored. */
    private restoreProgress(): void {
        if (!this.config.meta.saveProgress) return;
        try {
            const raw = window.localStorage.getItem(this.storageKey());
            if (!raw) return;
            const data = JSON.parse(raw) as { done?: unknown; best?: unknown; sound?: unknown };
            const ids = new Set(this.config.tasks.map((t) => t.id));
            if (Array.isArray(data.done)) {
                this.session.completedTaskIds = data.done.filter((id): id is string => typeof id === 'string' && ids.has(id));
            }
            if (data.best && typeof data.best === 'object') {
                for (const [id, entry] of Object.entries(data.best as Record<string, { score?: unknown; rankTitle?: unknown }>)) {
                    if (ids.has(id) && typeof entry?.score === 'number' && Number.isFinite(entry.score)) {
                        this.bestTaskResults[id] = { score: entry.score, rankTitle: String(entry.rankTitle ?? '') };
                    }
                }
            }
            if (typeof data.sound === 'boolean') this.session.soundEnabled = data.sound;
        } catch {
            // Unreadable progress simply starts fresh
        }
    }

    private persistProgress(): void {
        if (!this.config.meta.saveProgress) return;
        try {
            window.localStorage.setItem(
                this.storageKey(),
                JSON.stringify({
                    done: this.session.completedTaskIds,
                    best: this.bestTaskResults,
                    sound: this.session.soundEnabled
                })
            );
        } catch {
            // Private mode or full storage: keep playing from memory
        }
    }

    /** True when the last victory beat an earlier score on the same task. */
    public isLastResultRecord(): boolean {
        return this.lastWasRecord;
    }

    public applyBundle(bundle: ResolvedConfigBundle, resetProgress = true): void {
        this.config = bundle.activeConfig;
        this.rawSource = bundle.rawSource;
        this.isMaster = bundle.isMaster;
        this.presets = [...bundle.presets];
        if (resetProgress) {
            this.session.completedTaskIds = [];
            this.session.lastResult = undefined;
            this.bestTaskResults = {};
            this.lastWasRecord = false;
            this.restoreProgress();
        }
        this.session.presetKey = bundle.activePresetKey;
    }

    public getConfig(): GameConfig {
        return this.config;
    }

    public getRawConfig(): unknown {
        return this.rawSource;
    }

    public isUsingMasterConfig(): boolean {
        return this.isMaster;
    }

    public getPresets(): PresetDescriptor[] {
        return [...this.presets];
    }

    public setSafeInsets(top: number, bottom: number): void {
        this.safeInsets = {
            top: Math.max(0, Math.round(top)),
            bottom: Math.max(0, Math.round(bottom))
        };
    }

    public getSafeInsets(): { top: number; bottom: number } {
        return this.safeInsets;
    }

    public getSession(): SessionState {
        return {
            ...this.session,
            completedTaskIds: [...this.session.completedTaskIds]
        };
    }

    public isSoundEnabled(): boolean {
        return this.session.soundEnabled;
    }

    public toggleSound(): boolean {
        this.session.soundEnabled = !this.session.soundEnabled;
        this.persistProgress();
        return this.session.soundEnabled;
    }

    public setSoundEnabled(enabled: boolean): void {
        this.session.soundEnabled = enabled;
        this.persistProgress();
    }

    public isTaskCompleted(taskId: string): boolean {
        return this.session.completedTaskIds.includes(taskId);
    }

    public markTaskCompleted(taskId: string): void {
        if (!this.session.completedTaskIds.includes(taskId)) {
            this.session.completedTaskIds.push(taskId);
            this.persistProgress();
        }
    }

    public setLastResult(result: ShiftCompletedPayload): void {
        this.session.lastResult = result;
        this.lastWasRecord = false;
        if (result.victory) {
            const prev = this.bestTaskResults[result.taskId];
            this.lastWasRecord = Boolean(prev && result.score > prev.score);
            if (!prev || result.score >= prev.score) {
                this.bestTaskResults[result.taskId] = {
                    score: result.score,
                    rankTitle: result.rankTitle
                };
                this.persistProgress();
            }
        }
    }

    public getBestTaskResult(taskId: string): { score: number; rankTitle: string } | undefined {
        return this.bestTaskResults[taskId];
    }

    public isTaskUnlocked(task: TaskDef, index: number): boolean {
        const rule = task.unlockRule;
        if (!rule || rule.type === 'NONE') {
            return true;
        }

        if (rule.type === 'PREVIOUS_TASK') {
            if (index <= 0) return true;
            const prevTask = this.config.tasks[index - 1];
            return prevTask ? this.isTaskCompleted(prevTask.id) : true;
        }

        if (rule.type === 'TASKS_COMPLETED') {
            if (rule.requiredTaskIds && rule.requiredTaskIds.length > 0) {
                return rule.requiredTaskIds.every((id) => this.isTaskCompleted(id));
            }
            if (typeof rule.minCompletedCount === 'number') {
                return this.session.completedTaskIds.length >= rule.minCompletedCount;
            }
        }

        return true;
    }

    public getTaskById(taskId: string): TaskDef | undefined {
        return this.config.tasks.find((t) => t.id === taskId);
    }
}

export const GameStore = new GameStoreImpl();
