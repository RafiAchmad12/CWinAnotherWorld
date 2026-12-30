import { formatCopy } from '../config/ConfigLoader';
import type { CardDef, EnemyDef, EnemyIntent, GameConfig, LevelWave, TaskDef } from '../types/config';
import type {
    ActiveWaveState,
    BattleSnapshot,
    BattleState,
    CardInstance,
    CardPlayOutcome,
    EnemyTurnOutcome,
    NextTurnOutcome,
    ShiftCompletedPayload
} from '../types/game';

function shuffleArray<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

let uidCounter = 0;
function nextCardUid(cardId: string): string {
    uidCounter += 1;
    return `${cardId}_${uidCounter}`;
}

export class BattleEngine {
    private config: GameConfig;
    private readonly cardMap = new Map<string, CardDef>();
    private readonly enemyMap = new Map<string, EnemyDef>();
    private state: BattleState;

    constructor(config: GameConfig, task: TaskDef) {
        this.config = config;
        for (const c of config.cards) {
            this.cardMap.set(c.id, c);
        }
        for (const e of config.enemies) {
            this.enemyMap.set(e.id, e);
        }

        const heroMaxHp = Math.max(1, config.hero.maxHp + task.modifiers.heroMaxHpDelta);
        const maxEnergy = Math.max(1, config.rules.maxEnergyPerTurn + task.modifiers.energyPerTurnDelta);
        const drawPile = this.buildStartingDeck();
        const wave = this.createWaveState(task, 0);

        this.state = {
            task,
            turn: 1,
            heroHp: heroMaxHp,
            heroMaxHp,
            heroShield: 0,
            energy: maxEnergy,
            maxEnergy,
            nextAttackMultiplier: 1,
            totalDamageDealt: 0,
            totalDamageBlocked: 0,
            cardsPlayed: 0,
            startedAtMs: Date.now(),
            hand: [],
            drawPile,
            discardPile: [],
            wave,
            status: 'PLAYER_TURN'
        };

        this.drawCards(config.rules.handSize);
    }

    public getState(): BattleState {
        return this.state;
    }

    /** Null while something is being resolved: only a waiting player can be resumed. */
    public toSnapshot(): BattleSnapshot | null {
        const s = this.state;
        if (s.status !== 'PLAYER_TURN') return null;
        const ids = (pile: CardInstance[]) => pile.map((card) => card.def.id);
        return {
            taskId: s.task.id,
            turn: s.turn,
            heroHp: s.heroHp,
            heroShield: s.heroShield,
            energy: s.energy,
            nextAttackMultiplier: s.nextAttackMultiplier,
            totalDamageDealt: s.totalDamageDealt,
            totalDamageBlocked: s.totalDamageBlocked,
            cardsPlayed: s.cardsPlayed,
            elapsedMs: Date.now() - s.startedAtMs,
            hand: ids(s.hand),
            drawPile: ids(s.drawPile),
            discardPile: ids(s.discardPile),
            waveIndex: s.wave.waveIndex,
            enemyHp: s.wave.enemyHp,
            enemyShield: s.wave.enemyShield,
            intentIndex: s.wave.intentIndex
        };
    }

    /** Continues a fight saved under the same rules; the caller checks that they did not change. */
    public static fromSnapshot(config: GameConfig, task: TaskDef, snap: BattleSnapshot): BattleEngine {
        const engine = new BattleEngine(config, task);
        const cards = (ids: string[]) =>
            ids.map((id) => {
                const def = engine.cardMap.get(id);
                if (!def) throw new Error(`Saved card "${id}" no longer exists`);
                return { uid: nextCardUid(id), def };
            });
        const wave = engine.createWaveState(task, snap.waveIndex);
        engine.state = {
            ...engine.state,
            turn: snap.turn,
            heroHp: snap.heroHp,
            heroShield: snap.heroShield,
            energy: snap.energy,
            nextAttackMultiplier: snap.nextAttackMultiplier,
            totalDamageDealt: snap.totalDamageDealt,
            totalDamageBlocked: snap.totalDamageBlocked,
            cardsPlayed: snap.cardsPlayed,
            startedAtMs: Date.now() - snap.elapsedMs,
            hand: cards(snap.hand),
            drawPile: cards(snap.drawPile),
            discardPile: cards(snap.discardPile),
            wave: {
                ...wave,
                enemyHp: snap.enemyHp,
                enemyShield: snap.enemyShield,
                intentIndex: snap.intentIndex,
                currentIntent: engine.buildScaledIntent(wave.enemyDef, snap.intentIndex, wave.waveConfig)
            }
        };
        return engine;
    }

    public getAllWaveEnemyNames(): string[] {
        return this.state.task.waves.map((w) => this.resolveEnemyDef(w.enemyId).name);
    }

    /**
     * Synchronizes live-edited GameConfig values into an ongoing battle without losing turn/progress.
     */
    public syncConfig(newConfig: GameConfig): void {
        this.config = newConfig;
        this.cardMap.clear();
        for (const c of newConfig.cards) {
            this.cardMap.set(c.id, c);
        }
        this.enemyMap.clear();
        for (const e of newConfig.enemies) {
            this.enemyMap.set(e.id, e);
        }

        const isStudioEnemyPreview =
            this.state.task.id.startsWith('__studio_preview__') &&
            newConfig.enemies.some((e) => e.id === this.state.wave.enemyDef.id);
        const task = isStudioEnemyPreview
            ? this.state.task
            : (newConfig.tasks.find((t) => t.id === this.state.task.id) ?? newConfig.tasks[0]);
        this.state.task = task;

        const prevHeroMaxHp = this.state.heroMaxHp;
        const nextHeroMaxHp = Math.max(1, newConfig.hero.maxHp + task.modifiers.heroMaxHpDelta);
        this.state.heroMaxHp = nextHeroMaxHp;
        this.state.heroHp =
            this.state.heroHp >= prevHeroMaxHp
                ? nextHeroMaxHp
                : Math.max(1, Math.min(nextHeroMaxHp, this.state.heroHp));

        const prevMaxEnergy = this.state.maxEnergy;
        const nextMaxEnergy = Math.max(1, newConfig.rules.maxEnergyPerTurn + task.modifiers.energyPerTurnDelta);
        this.state.maxEnergy = nextMaxEnergy;
        this.state.energy = Math.max(
            0,
            Math.min(nextMaxEnergy, this.state.energy + (nextMaxEnergy - prevMaxEnergy))
        );

        const refreshPile = (pile: CardInstance[]): CardInstance[] =>
            pile
                .map((inst) => {
                    const updated = this.cardMap.get(inst.def.id);
                    return updated ? { ...inst, def: updated } : null;
                })
                .filter((inst): inst is CardInstance => inst !== null);

        this.state.hand = refreshPile(this.state.hand);
        this.state.drawPile = refreshPile(this.state.drawPile);
        this.state.discardPile = refreshPile(this.state.discardPile);

        // Inject newly added deck cards so adding a skill/card live is testable right away
        const currentCounts = new Map<string, number>();
        for (const inst of [...this.state.hand, ...this.state.drawPile, ...this.state.discardPile]) {
            currentCounts.set(inst.def.id, (currentCounts.get(inst.def.id) ?? 0) + 1);
        }
        const desiredCounts = new Map<string, number>();
        for (const cardId of newConfig.hero.startingDeck) {
            desiredCounts.set(cardId, (desiredCounts.get(cardId) ?? 0) + 1);
        }
        for (const [cardId, desiredCount] of desiredCounts.entries()) {
            const existing = currentCounts.get(cardId) ?? 0;
            const def = this.cardMap.get(cardId);
            if (!def || desiredCount <= existing) continue;
            const isBrandNewCardId = existing === 0;
            for (let i = 0; i < desiredCount - existing; i++) {
                const inst: CardInstance = { uid: nextCardUid(def.id), def };
                if (this.state.hand.length < newConfig.rules.maxHandSize) {
                    this.state.hand.push(inst);
                } else if (isBrandNewCardId && i === 0 && this.state.hand.length > 0) {
                    const swapped = this.state.hand.pop();
                    if (swapped) this.state.drawPile.push(swapped);
                    this.state.hand.push(inst);
                } else {
                    this.state.drawPile.push(inst);
                }
            }
        }

        const waveIdx = Math.min(this.state.wave.waveIndex, Math.max(0, task.waves.length - 1));
        const waveConfig = task.waves[waveIdx] ?? task.waves[0];
        const enemyDef = this.resolveEnemyDef(waveConfig.enemyId);
        const prevEnemyMaxHp = this.state.wave.enemyMaxHp;
        const nextEnemyMaxHp = Math.max(1, Math.round(enemyDef.maxHp * waveConfig.hpMultiplier));
        const nextEnemyHp =
            this.state.wave.enemyHp >= prevEnemyMaxHp
                ? nextEnemyMaxHp
                : Math.max(1, Math.min(nextEnemyMaxHp, this.state.wave.enemyHp));
        const intentIdx = this.state.wave.intentIndex % Math.max(1, enemyDef.intentLoop.length);

        this.state.wave = {
            ...this.state.wave,
            waveIndex: waveIdx,
            totalWaves: task.waves.length,
            waveConfig,
            enemyDef,
            enemyMaxHp: nextEnemyMaxHp,
            enemyHp: nextEnemyHp,
            intentIndex: intentIdx,
            currentIntent: this.buildScaledIntent(enemyDef, intentIdx, waveConfig)
        };
    }

    private resolveEnemyDef(enemyId: string): EnemyDef {
        return this.enemyMap.get(enemyId) ?? this.config.enemies[0];
    }

    private buildStartingDeck(): CardInstance[] {
        const instances: CardInstance[] = [];
        for (const cardId of this.config.hero.startingDeck) {
            const def = this.cardMap.get(cardId);
            if (def) {
                instances.push({ uid: nextCardUid(def.id), def });
            }
        }
        if (instances.length === 0) {
            for (const def of this.config.cards) {
                instances.push({ uid: nextCardUid(def.id), def });
            }
        }
        return shuffleArray(instances);
    }

    private createWaveState(task: TaskDef, waveIndex: number): ActiveWaveState {
        const waveConfig: LevelWave = task.waves[waveIndex] ?? task.waves[0];
        const enemyDef = this.resolveEnemyDef(waveConfig.enemyId);
        const enemyMaxHp = Math.max(1, Math.round(enemyDef.maxHp * waveConfig.hpMultiplier));
        const intentIndex = 0;
        const currentIntent = this.buildScaledIntent(enemyDef, intentIndex, waveConfig);
        const initialShield = currentIntent.type === 'BLOCK' ? Math.max(0, currentIntent.value) : 0;

        return {
            waveIndex,
            totalWaves: task.waves.length,
            waveConfig,
            enemyDef,
            enemyHp: enemyMaxHp,
            enemyMaxHp,
            enemyShield: initialShield,
            intentIndex,
            currentIntent
        };
    }

    private buildScaledIntent(enemyDef: EnemyDef, index: number, wave: LevelWave): EnemyIntent {
        const raw = enemyDef.intentLoop[index % enemyDef.intentLoop.length];
        const scaledValue =
            raw.type === 'ATTACK' || raw.type === 'HEAVY_ATTACK'
                ? Math.max(0, raw.value + wave.damageBonus)
                : raw.value;
        return {
            ...raw,
            value: scaledValue
        };
    }

    private drawCards(count: number): void {
        const cap = this.config.rules.maxHandSize;

        for (let i = 0; i < count; i++) {
            if (this.state.hand.length >= cap) {
                break;
            }
            if (this.state.drawPile.length === 0) {
                if (this.state.discardPile.length === 0) {
                    break;
                }
                this.state.drawPile = shuffleArray(this.state.discardPile);
                this.state.discardPile = [];
            }
            const next = this.state.drawPile.pop();
            if (next) {
                this.state.hand.push(next);
            }
        }
    }

    public canPlayCard(handIndex: number): boolean {
        if (this.state.status !== 'PLAYER_TURN') return false;
        const card = this.state.hand[handIndex];
        if (!card) return false;
        return this.state.energy >= card.def.cost;
    }

    /** Whether the player can still do something other than end the turn. */
    public hasPlayableCard(): boolean {
        return this.state.hand.some((c) => this.state.energy >= c.def.cost);
    }

    /** What an attack would do to the enemy now, by the same steps as playCard. */
    public previewAttack(card: CardDef): { blocked: number; hpLoss: number } {
        let mult = this.state.nextAttackMultiplier;
        let shield = this.state.wave.enemyShield;
        let blocked = 0;
        let hpLoss = 0;
        for (const effect of card.effects) {
            if (effect.type === 'BUFF_NEXT_ATTACK_MULTIPLIER') mult = Math.max(1, effect.value);
            if (effect.type !== 'DAMAGE') continue;
            const total = Math.max(0, effect.value * mult);
            mult = 1;
            const absorbed = Math.min(shield, total);
            shield -= absorbed;
            blocked += absorbed;
            hpLoss += total - absorbed;
        }
        return { blocked, hpLoss };
    }

    public getCardPreviewLabel(card: CardDef): string {
        if (this.state.nextAttackMultiplier <= 1) {
            return card.shortLabel;
        }
        const dmgEffect = card.effects.find((eff) => eff.type === 'DAMAGE');
        if (!dmgEffect) {
            return card.shortLabel;
        }
        const boosted = dmgEffect.value * this.state.nextAttackMultiplier;
        const val = dmgEffect.value > 0 ? boosted : dmgEffect.value;
        return formatCopy(this.config.ui.copy.cardBoostedDamageFormat, { value: val });
    }

    public playCard(handIndex: number): CardPlayOutcome | null {
        if (!this.canPlayCard(handIndex)) {
            return null;
        }

        const [card] = this.state.hand.splice(handIndex, 1);
        this.state.energy -= card.def.cost;
        this.state.cardsPlayed += 1;
        this.state.discardPile.push(card);

        let damageDealt = 0;
        let hpDamageDealt = 0;
        let wasCrit = false;
        let blockedByEnemyShield = 0;
        let shieldGained = 0;
        let healedAmount = 0;
        let multiplierApplied: number | null = null;

        for (const effect of card.def.effects) {
            switch (effect.type) {
                case 'DAMAGE': {
                    const mult = this.state.nextAttackMultiplier;
                    if (mult > 1) {
                        wasCrit = true;
                    }
                    const totalDmg = Math.max(0, effect.value * mult);
                    this.state.nextAttackMultiplier = 1;

                    const absorbed = Math.min(this.state.wave.enemyShield, totalDmg);
                    this.state.wave.enemyShield -= absorbed;
                    const hpLoss = totalDmg - absorbed;
                    this.state.wave.enemyHp = Math.max(0, this.state.wave.enemyHp - hpLoss);

                    damageDealt += totalDmg;
                    hpDamageDealt += hpLoss;
                    blockedByEnemyShield += absorbed;
                    this.state.totalDamageDealt += hpLoss;
                    break;
                }
                case 'BLOCK': {
                    const gain = Math.max(0, effect.value);
                    this.state.heroShield += gain;
                    shieldGained += gain;
                    break;
                }
                case 'HEAL': {
                    const prevHp = this.state.heroHp;
                    this.state.heroHp = Math.min(this.state.heroMaxHp, prevHp + Math.max(0, effect.value));
                    healedAmount += this.state.heroHp - prevHp;
                    break;
                }
                case 'BUFF_NEXT_ATTACK_MULTIPLIER': {
                    const multVal = Math.max(1, effect.value);
                    this.state.nextAttackMultiplier = multVal;
                    multiplierApplied = multVal;
                    break;
                }
                case 'DRAW': {
                    this.drawCards(Math.max(0, effect.value));
                    break;
                }
            }
        }

        let waveCleared = false;
        let victory = false;

        if (this.state.wave.enemyHp <= 0) {
            const hasMoreWaves = this.state.wave.waveIndex + 1 < this.state.wave.totalWaves;
            if (hasMoreWaves) {
                waveCleared = true;
                this.state.status = 'WAVE_TRANSITION';
            } else {
                victory = true;
                this.state.status = 'VICTORY';
            }
        }

        return {
            card,
            damageDealt,
            hpDamageDealt,
            wasCrit,
            blockedByEnemyShield,
            shieldGained,
            healedAmount,
            multiplierApplied,
            waveCleared,
            victory
        };
    }

    public advanceToNextWave(): number {
        const nextIndex = this.state.wave.waveIndex + 1;
        const nextWave = this.createWaveState(this.state.task, nextIndex);
        this.state.wave = nextWave;

        let healedBetweenWaves = 0;
        if (nextWave.waveConfig.healHeroPercent > 0) {
            const prevHp = this.state.heroHp;
            const healAmount = Math.round((this.state.heroMaxHp * nextWave.waveConfig.healHeroPercent) / 100);
            this.state.heroHp = Math.min(this.state.heroMaxHp, prevHp + healAmount);
            healedBetweenWaves = this.state.heroHp - prevHp;
        }

        if (this.config.rules.discardRemainingHandOnEndTurn) {
            while (this.state.hand.length > 0) {
                const discarded = this.state.hand.pop();
                if (discarded) this.state.discardPile.push(discarded);
            }
        }

        if (this.config.rules.resetBlockEachTurn) {
            this.state.heroShield = 0;
        }

        this.state.turn += 1;
        this.state.energy = this.state.maxEnergy;
        this.drawCards(this.config.rules.handSize);
        this.state.status = 'PLAYER_TURN';

        return healedBetweenWaves;
    }

    public beginEnemyTurn(): void {
        if (this.state.status !== 'PLAYER_TURN') return;
        this.state.status = 'ENEMY_TURN';

        if (this.config.rules.discardRemainingHandOnEndTurn) {
            while (this.state.hand.length > 0) {
                const discarded = this.state.hand.pop();
                if (discarded) this.state.discardPile.push(discarded);
            }
        }
    }

    public resolveEnemyTurn(): EnemyTurnOutcome {
        const intent = this.state.wave.currentIntent;

        // BLOCK intent was raised proactively at the start of the enemy's guard turn;
        // on End Turn the enemy holds its guard without attacking.
        if (intent.type === 'BLOCK') {
            return {
                wasDefending: true,
                hpDamageTaken: 0,
                defeat: false
            };
        }

        const rawDmg = intent.value;
        const blocked = Math.min(this.state.heroShield, rawDmg);
        this.state.heroShield -= blocked;
        this.state.totalDamageBlocked += blocked;
        const hpLoss = rawDmg - blocked;
        this.state.heroHp = Math.max(0, this.state.heroHp - hpLoss);

        const defeat = this.state.heroHp <= 0;
        if (defeat) {
            this.state.status = 'DEFEAT';
        }

        return {
            wasDefending: false,
            hpDamageTaken: hpLoss,
            defeat
        };
    }

    public startNextPlayerTurn(): NextTurnOutcome {
        if (this.state.status === 'VICTORY' || this.state.status === 'DEFEAT') {
            return { enemyShieldGained: 0 };
        }

        this.state.turn += 1;

        if (this.config.rules.resetBlockEachTurn) {
            this.state.heroShield = 0;
        }
        if (this.config.rules.resetEnemyBlockEachTurn) {
            this.state.wave.enemyShield = 0;
        }

        const enemyDef = this.state.wave.enemyDef;
        const loopLen = enemyDef.intentLoop.length;
        const nextIntentIdx =
            enemyDef.intentPattern === 'RANDOM' && loopLen > 1
                ? Math.floor(Math.random() * loopLen)
                : (this.state.wave.intentIndex + 1) % loopLen;

        this.state.wave.intentIndex = nextIntentIdx;
        const nextIntent = this.buildScaledIntent(
            enemyDef,
            nextIntentIdx,
            this.state.wave.waveConfig
        );
        this.state.wave.currentIntent = nextIntent;

        let enemyShieldGained = 0;
        if (nextIntent.type === 'BLOCK') {
            enemyShieldGained = Math.max(0, nextIntent.value);
            this.state.wave.enemyShield += enemyShieldGained;
        }

        this.state.energy = this.state.maxEnergy;
        this.drawCards(this.config.rules.handSize);
        this.state.status = 'PLAYER_TURN';

        return { enemyShieldGained };
    }

    public buildShiftResult(completedTaskIds: string[]): ShiftCompletedPayload {
        const victory = this.state.status === 'VICTORY';
        const scoring = this.config.rules.scoring;
        const base = scoring.useTaskRewardAsBase
            ? this.state.task.rewardPoints
            : scoring.fallbackBaseScore;

        const score = victory
            ? Math.max(
                  scoring.minScore,
                  base +
                      this.state.heroHp * scoring.hpBonusPerPoint +
                      this.state.totalDamageBlocked * scoring.blockBonusPerPoint -
                      this.state.turn * scoring.turnPenaltyPerTurn
              )
            : 0;

        const rank = victory
            ? this.config.receiptRanks.find((r) => this.state.turn <= r.maxTurns) ??
              this.config.receiptRanks[this.config.receiptRanks.length - 1]
            : this.config.defeatRank;

        const wavesCleared = victory
            ? this.state.wave.totalWaves
            : this.state.wave.waveIndex;

        const allTasksCompleted = this.config.tasks.every((t) => completedTaskIds.includes(t.id));
        const endedAtMs = Date.now();
        const durationMs = Math.max(0, endedAtMs - this.state.startedAtMs);
        const heroHpRatio =
            this.state.heroMaxHp > 0
                ? Number((this.state.heroHp / this.state.heroMaxHp).toFixed(4))
                : 0;

        return {
            configId: this.config.meta.configId,
            taskId: this.state.task.id,
            menuName: this.state.task.menuName,
            enemyNames: this.getAllWaveEnemyNames(),
            victory,
            wavesCleared,
            totalWaves: this.state.wave.totalWaves,
            turns: this.state.turn,
            heroHpRemaining: this.state.heroHp,
            heroMaxHp: this.state.heroMaxHp,
            heroHpRatio,
            totalDamageDealt: this.state.totalDamageDealt,
            totalDamageBlocked: this.state.totalDamageBlocked,
            cardsPlayed: this.state.cardsPlayed,
            durationMs,
            score,
            rankTitle: rank.title,
            rankComment: rank.comment,
            receiptNote: this.state.task.receiptNote,
            completedTaskIds: [...completedTaskIds],
            completedTaskCount: completedTaskIds.length,
            totalTasks: this.config.tasks.length,
            allTasksCompleted,
            endedAt: new Date(endedAtMs).toISOString()
        };
    }
}
