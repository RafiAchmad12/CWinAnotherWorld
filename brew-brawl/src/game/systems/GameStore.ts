import type { GameConfig, PresetDescriptor, ResolvedConfigBundle, TaskDef } from '../types/config';
import type { SessionState, ShiftCompletedPayload } from '../types/game';

class GameStoreImpl {
    private config!: GameConfig;
    private rawSource: unknown = null;
    private isMaster = false;
    private presets: PresetDescriptor[] = [];
    private bestTaskResults: Record<string, { score: number; rankTitle: string }> = {};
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
        this.session = {
            presetKey: bundle.activePresetKey,
            completedTaskIds: [],
            soundEnabled: bundle.activeConfig.audioSettings.enabledByDefault
        };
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
        return this.session.soundEnabled;
    }

    public setSoundEnabled(enabled: boolean): void {
        this.session.soundEnabled = enabled;
    }

    public isTaskCompleted(taskId: string): boolean {
        return this.session.completedTaskIds.includes(taskId);
    }

    public markTaskCompleted(taskId: string): void {
        if (!this.session.completedTaskIds.includes(taskId)) {
            this.session.completedTaskIds.push(taskId);
        }
    }

    public setLastResult(result: ShiftCompletedPayload): void {
        this.session.lastResult = result;
        if (result.victory) {
            const prev = this.bestTaskResults[result.taskId];
            if (!prev || result.score >= prev.score) {
                this.bestTaskResults[result.taskId] = {
                    score: result.score,
                    rankTitle: result.rankTitle
                };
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
