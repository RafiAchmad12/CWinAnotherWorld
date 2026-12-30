import type { GameConfig, TaskDef } from '../types/config';
import type { ShiftCompletedPayload } from '../types/game';

/** A made-up outcome, so the Studio can show the receipt without playing a fight. */
export function previewResult(
    cfg: GameConfig,
    task: TaskDef,
    completedIds: string[],
    victory: boolean
): ShiftCompletedPayload {
    const turns = victory ? Math.min(3, cfg.receiptRanks[0]?.maxTurns ?? 3) : 6;
    const heroMaxHp = Math.max(1, cfg.hero.maxHp + task.modifiers.heroMaxHpDelta);
    const rank = victory
        ? cfg.receiptRanks.find((r) => turns <= r.maxTurns) ??
          cfg.receiptRanks[cfg.receiptRanks.length - 1]
        : cfg.defeatRank;
    const enemyNames = task.waves.map(
        (w) => (cfg.enemies.find((e) => e.id === w.enemyId) ?? cfg.enemies[0]).name
    );
    const previewHpRemaining = victory ? Math.max(1, heroMaxHp - 6) : 0;
    return {
        configId: cfg.meta.configId,
        taskId: task.id,
        menuName: task.menuName,
        enemyNames,
        victory,
        wavesCleared: victory ? task.waves.length : 0,
        totalWaves: task.waves.length,
        turns,
        heroHpRemaining: previewHpRemaining,
        heroMaxHp,
        heroHpRatio: Number((previewHpRemaining / heroMaxHp).toFixed(4)),
        totalDamageDealt: victory ? 28 : 14,
        totalDamageBlocked: victory ? 12 : 6,
        cardsPlayed: victory ? 8 : 5,
        durationMs: 24500,
        score: victory ? task.rewardPoints + 190 : 0,
        rankTitle: rank.title,
        rankComment: rank.comment,
        receiptNote: task.receiptNote,
        completedTaskIds: completedIds,
        completedTaskCount: completedIds.length,
        totalTasks: cfg.tasks.length,
        allTasksCompleted: false,
        endedAt: new Date().toISOString()
    };
}
