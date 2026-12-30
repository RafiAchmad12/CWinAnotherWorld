import type { CardDef, EnemyDef, EnemyIntent, GameConfig, LevelWave, PresetDescriptor, TaskDef } from './config';

export interface CardInstance {
    uid: string;
    def: CardDef;
}

export interface ActiveWaveState {
    waveIndex: number;
    totalWaves: number;
    waveConfig: LevelWave;
    enemyDef: EnemyDef;
    enemyHp: number;
    enemyMaxHp: number;
    enemyShield: number;
    intentIndex: number;
    currentIntent: EnemyIntent;
}

export interface BattleState {
    task: TaskDef;
    turn: number;
    heroHp: number;
    heroMaxHp: number;
    heroShield: number;
    energy: number;
    maxEnergy: number;
    nextAttackMultiplier: number;
    totalDamageDealt: number;
    totalDamageBlocked: number;
    cardsPlayed: number;
    startedAtMs: number;
    hand: CardInstance[];
    drawPile: CardInstance[];
    discardPile: CardInstance[];
    wave: ActiveWaveState;
    status: 'PLAYER_TURN' | 'ENEMY_TURN' | 'WAVE_TRANSITION' | 'VICTORY' | 'DEFEAT';
}

/** An unfinished fight at the start of a player decision, small enough to write after every move. */
export interface BattleSnapshot {
    taskId: string;
    turn: number;
    heroHp: number;
    heroShield: number;
    energy: number;
    nextAttackMultiplier: number;
    totalDamageDealt: number;
    totalDamageBlocked: number;
    cardsPlayed: number;
    elapsedMs: number;
    hand: string[];
    drawPile: string[];
    discardPile: string[];
    waveIndex: number;
    enemyHp: number;
    enemyShield: number;
    intentIndex: number;
}

export interface SessionState {
    presetKey: string;
    completedTaskIds: string[];
    soundEnabled: boolean;
    lastResult?: ShiftCompletedPayload;
}

export interface CardPlayOutcome {
    card: CardInstance;
    damageDealt: number;
    hpDamageDealt: number;
    wasCrit: boolean;
    blockedByEnemyShield: number;
    shieldGained: number;
    healedAmount: number;
    multiplierApplied: number | null;
    waveCleared: boolean;
    victory: boolean;
}

export interface EnemyTurnOutcome {
    wasDefending: boolean;
    hpDamageTaken: number;
    defeat: boolean;
}

export interface NextTurnOutcome {
    enemyShieldGained: number;
}

export interface ShiftCompletedPayload {
    configId: string;
    taskId: string;
    menuName: string;
    enemyNames: string[];
    victory: boolean;
    wavesCleared: number;
    totalWaves: number;
    turns: number;
    heroHpRemaining: number;
    heroMaxHp: number;
    heroHpRatio: number;
    totalDamageDealt: number;
    totalDamageBlocked: number;
    cardsPlayed: number;
    durationMs: number;
    score: number;
    rankTitle: string;
    rankComment: string;
    receiptNote: string;
    completedTaskIds: string[];
    completedTaskCount: number;
    totalTasks: number;
    allTasksCompleted: boolean;
    endedAt: string;
}

export type GameOutputEvent =
    | { type: 'game:ready'; payload: { configId: string; version: string; taskCount: number } }
    | { type: 'config:swapped'; payload: { configId: string; presetKey: string; taskCount: number } }
    | { type: 'shift:started'; payload: { configId: string; taskId: string; menuName: string; waveCount: number } }
    | {
          type: 'turn:ended';
          payload: {
              configId: string;
              taskId: string;
              turn: number;
              waveIndex: number;
              heroHp: number;
              heroMaxHp: number;
              enemyHp: number;
              enemyMaxHp: number;
          };
      }
    | { type: 'shift:completed'; payload: ShiftCompletedPayload }
    | {
          type: 'host:action';
          payload: { configId: string; actionId: string; source: 'title' | 'result'; taskId?: string };
      };

export type GameOutputListener = (event: GameOutputEvent) => void;

export type StudioSceneTarget = 'LoadingStoryScene' | 'TitleScene' | 'OrderBoardScene' | 'BattleScene' | 'ResultScene';

export type UnitAnimState = 'idle' | 'attack' | 'hit' | 'dead' | 'guard' | 'cast' | 'cheer' | 'heavy' | 'walk';

export interface TextureFrameSourceInfo {
    source: HTMLImageElement | HTMLCanvasElement;
    sx: number;
    sy: number;
    sw: number;
    sh: number;
    /** Full size of the frame, and where the picture sits in it. */
    fullWidth: number;
    fullHeight: number;
    offsetX: number;
    offsetY: number;
    frameCount: number;
}

/** Where a component is on the preview, in fractions of the screen. */
export interface PickBox {
    ref: string;
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface BrewBrawlApi {
    getActiveConfig(): GameConfig;
    getPresets(): PresetDescriptor[];
    getSessionState(): SessionState;
    switchPreset(presetKey: string): Promise<void>;
    loadConfig(rawConfig: unknown, label?: string): Promise<void>;
    getTexturePreviewSource?(key: string): HTMLImageElement | HTMLCanvasElement | null;
    getTextureFrameInfo?(key: string, frameIndex?: number): TextureFrameSourceInfo | null;
    previewUnitAnim?(unit: 'hero' | 'enemy', animName: UnitAnimState): void;
    jumpToScene?(
        sceneKey: StudioSceneTarget,
        opts?: { taskId?: string; enemyId?: string; victory?: boolean }
    ): void;
    getActiveSceneKey?(): StudioSceneTarget | null;
    /** `heat` (0 to 1) sets how fierce a layered tune sounds. */
    previewAudioKey?(audioKey: string, heat?: number): void;
    getPickBoxes?(): PickBox[];
    onOutput(listener: GameOutputListener): () => void;
}
