import { isStudioSession } from '../config/ConfigLoader';
import type { GameConfig, PresetDescriptor, ResolvedConfigBundle, TaskDef } from '../types/config';
import type { BattleSnapshot, SessionState, ShiftCompletedPayload } from '../types/game';
import { BattleEngine } from './BattleEngine';

/** An unfinished fight older than this is dropped; the order it belonged to is long served. */
const BATTLE_MAX_AGE_MS = 6 * 60 * 60 * 1000;

type BestResults = Record<string, { score: number; rankTitle: string }>;
interface SavedProgress {
    done: string[];
    best: BestResults;
    sound?: boolean;
}

class GameStoreImpl {
    private config!: GameConfig;
    private rawSource: unknown = null;
    private presets: PresetDescriptor[] = [];
    private bestTaskResults: BestResults = {};
    private lastWasRecord = false;
    private knownRules: { config: GameConfig; task: TaskDef; hash: string } | null = null;
    private safeInsets: { top: number; bottom: number } = { top: 0, bottom: 0 };
    private session: SessionState = {
        presetKey: 'cafe',
        completedTaskIds: [],
        soundEnabled: true
    };

    public initBundle(bundle: ResolvedConfigBundle): void {
        this.config = bundle.activeConfig;
        this.rawSource = bundle.rawSource;
        this.presets = [...bundle.presets];
        this.bestTaskResults = {};
        this.lastWasRecord = false;
        this.session = {
            presetKey: bundle.activePresetKey,
            completedTaskIds: [],
            soundEnabled: bundle.activeConfig.audioSettings.enabledByDefault
        };
        this.restoreProgress();
        window.removeEventListener('storage', this.onOtherTab);
        window.addEventListener('storage', this.onOtherTab);
    }

    /** Another tab of the same game made progress. */
    private onOtherTab = (ev: StorageEvent): void => {
        if (ev.key === this.storageKey() && ev.newValue) this.restoreProgress();
    };

    /** The Studio keeps its own records, so trying things out never touches what a player has saved. */
    private storageKey(kind: 'progress' | 'battle' = 'progress'): string {
        return `brew-brawl:${isStudioSession() ? 'studio:' : ''}${kind}:${this.config.meta.configId}`;
    }

    /** Whatever is stored, with damaged entries left out. Storage may be blocked in a WebView: then nothing. */
    private readProgress(): SavedProgress {
        const saved: SavedProgress = { done: [], best: {} };
        try {
            const data = JSON.parse(window.localStorage.getItem(this.storageKey()) ?? '{}') as Record<string, unknown> | null;
            if (Array.isArray(data?.done)) saved.done = data.done.filter((id): id is string => typeof id === 'string');
            if (data?.best && typeof data.best === 'object') {
                for (const [id, raw] of Object.entries(data.best as Record<string, { score?: unknown; rankTitle?: unknown } | null>)) {
                    if (typeof raw?.score === 'number' && Number.isFinite(raw.score)) {
                        saved.best[id] = { score: raw.score, rankTitle: String(raw.rankTitle ?? '') };
                    }
                }
            }
            if (typeof data?.sound === 'boolean') saved.sound = data.sound;
        } catch {
            // Unreadable progress simply starts fresh
        }
        return saved;
    }

    private restoreProgress(): void {
        if (!this.config.meta.saveProgress) return;
        const saved = this.readProgress();
        const known = (id: string) => this.config.tasks.some((t) => t.id === id);
        this.session.completedTaskIds = [...new Set([...this.session.completedTaskIds, ...saved.done.filter(known)])];
        for (const [id, entry] of Object.entries(saved.best)) {
            if (known(id) && entry.score >= (this.bestTaskResults[id]?.score ?? -Infinity)) this.bestTaskResults[id] = entry;
        }
        if (saved.sound !== undefined) this.session.soundEnabled = saved.sound;
    }

    /** Adds to what is stored instead of replacing it: another tab, or a level missing from this config, keeps its record. */
    private persistProgress(): void {
        if (!this.config.meta.saveProgress) return;
        const { done, best } = this.readProgress();
        for (const [id, entry] of Object.entries(this.bestTaskResults)) {
            if (entry.score >= (best[id]?.score ?? -Infinity)) best[id] = entry;
        }
        this.write(this.storageKey(), {
            done: [...new Set([...done, ...this.session.completedTaskIds])],
            best,
            sound: this.session.soundEnabled
        });
    }

    private write(key: string, value: unknown): void {
        try {
            window.localStorage.setItem(key, JSON.stringify(value));
        } catch {
            // Private mode or full storage: keep playing from memory
        }
    }

    /** Changes whenever the fight would play differently, so a save never continues under other rules. */
    private battleRules(task: TaskDef): string {
        // Asked for after every card, while the answer only changes with the config or the level
        const known = this.knownRules;
        if (known && known.config === this.config && known.task === task) return known.hash;
        const { hero, cards, enemies, rules } = this.config;
        const text = JSON.stringify([hero, cards, enemies, rules, task]);
        let hash = 0;
        for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
        this.knownRules = { config: this.config, task, hash: hash.toString(36) };
        return this.knownRules.hash;
    }

    /** Called whenever the player is to move. The Studio does not save: it must open where the editor left off. */
    public saveBattle(engine: BattleEngine): void {
        if (!this.config.meta.saveProgress || isStudioSession()) return;
        const snap = engine.toSnapshot();
        if (snap) this.write(this.storageKey('battle'), { at: Date.now(), rules: this.battleRules(engine.getState().task), snap });
    }

    public clearBattle(): void {
        try {
            window.localStorage.removeItem(this.storageKey('battle'));
        } catch {
            // Nothing could have been saved either
        }
    }

    public loadBattle(): BattleEngine | null {
        if (!this.config.meta.saveProgress || isStudioSession()) return null;
        try {
            const raw = window.localStorage.getItem(this.storageKey('battle'));
            if (!raw) return null;
            const saved = JSON.parse(raw) as { at: number; rules: string; snap: BattleSnapshot };
            const task = this.getTaskById(saved.snap.taskId);
            if (task && saved.rules === this.battleRules(task) && Date.now() - saved.at < BATTLE_MAX_AGE_MS) {
                return BattleEngine.fromSnapshot(this.config, task, saved.snap);
            }
        } catch {
            // Damaged save: dropped below
        }
        this.clearBattle();
        return null;
    }

    public hasSavedBattle(): boolean {
        return this.loadBattle() !== null;
    }

    /** True when the last victory beat an earlier score on the same task. */
    public isLastResultRecord(): boolean {
        return this.lastWasRecord;
    }

    public applyBundle(bundle: ResolvedConfigBundle, resetProgress = true): void {
        this.config = bundle.activeConfig;
        this.rawSource = bundle.rawSource;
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

    public isTaskCompleted(taskId: string): boolean {
        return this.session.completedTaskIds.includes(taskId);
    }

    public markTaskCompleted(taskId: string): void {
        if (!this.session.completedTaskIds.includes(taskId)) {
            this.session.completedTaskIds.push(taskId);
            this.persistProgress();
        }
    }

    /** `record` is false for made-up results that only show what the receipt looks like. */
    public setLastResult(result: ShiftCompletedPayload, record = true): void {
        this.session.lastResult = result;
        this.lastWasRecord = false;
        if (record) this.clearBattle();
        if (record && result.victory) {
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
