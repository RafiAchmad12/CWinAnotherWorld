import { GameObjects, Scene, TintModes } from 'phaser';
import { formatCopy, hexToNumber } from '../config/ConfigLoader';
import {
    createEntityDisplay,
    createNineSliceButton,
    createPanel,
    playEntityAnim,
    resolveFontFamily,
    ThemedButtonHandle
} from '../graphics/ThemedUI';
import { AudioManager } from '../systems/AudioManager';
import { BattleEngine } from '../systems/BattleEngine';
import { emitGameOutput } from '../systems/EventBus';
import { GameStore } from '../systems/GameStore';
import type { CardCategory, TaskDef } from '../types/config';
import type { CardInstance } from '../types/game';

interface BattleSceneInitData {
    taskId?: string;
    enemyId?: string;
    preservedEngine?: BattleEngine;
}

export class BattleScene extends Scene {
    private engine!: BattleEngine;
    private isAnimating = false;

    // Zone bounds
    private stageTopY = 0;
    private stageHeight = 0;
    private stripTopY = 0;
    private handTopY = 0;
    private handHeight = 0;

    // HUD & Status UI
    private targetPillText!: GameObjects.Text;
    private turnPillText!: GameObjects.Text;
    private soundBtn!: ThemedButtonHandle;
    private energyOrbSprites: GameObjects.Image[] = [];
    private energyText!: GameObjects.Text;
    private buffPillContainer!: GameObjects.Container;
    private buffPillText!: GameObjects.Text;
    private endTurnBtn!: ThemedButtonHandle;
    private endTurnPulseTween?: Phaser.Tweens.Tween;
    private helperText?: GameObjects.Text;

    // Combatant UI
    private heroContainer!: GameObjects.Container;
    private heroSprite!: GameObjects.Sprite;
    private heroBaseX = 185;
    private heroBaseY = 0;
    private heroHpFill!: GameObjects.Rectangle;
    private heroHpText!: GameObjects.Text;
    private heroShieldBadge!: GameObjects.Container;
    private heroShieldText!: GameObjects.Text;

    private enemyContainer!: GameObjects.Container;
    private enemySprite!: GameObjects.Sprite;
    private enemyBaseX = 535;
    private enemyBaseY = 0;
    private enemyNameText!: GameObjects.Text;
    private enemyHpFill!: GameObjects.Rectangle;
    private enemyHpText!: GameObjects.Text;
    private enemyShieldBadge!: GameObjects.Container;
    private enemyShieldText!: GameObjects.Text;

    // Intent & Tooltip
    private intentContainer!: GameObjects.Container;
    private intentBg!: GameObjects.Rectangle;
    private intentIcon!: GameObjects.Image;
    private intentValueText!: GameObjects.Text;
    private intentPulseTween?: Phaser.Tweens.Tween;
    private intentTooltipContainer!: GameObjects.Container;
    private intentTooltipText!: GameObjects.Text;
    private tooltipHideTimer?: Phaser.Time.TimerEvent;

    // Hand
    private handContainer!: GameObjects.Container;
    private fxLayer!: GameObjects.Container;

    constructor() {
        super('BattleScene');
    }

    public getBattleEngine(): BattleEngine {
        return this.engine;
    }

    public isBusyAnimating(): boolean {
        return this.isAnimating;
    }

    public previewUnitAnim(unit: 'hero' | 'enemy', animName: 'idle' | 'attack' | 'hit' | 'dead'): void {
        const config = GameStore.getConfig();
        if (unit === 'hero') {
            playEntityAnim(this, this.heroSprite, config.hero.spriteKey, animName);
        } else {
            const enemyKey = this.engine.getState().wave.enemyDef.spriteKey;
            playEntityAnim(this, this.enemySprite, enemyKey, animName);
        }
    }

    public create(data?: BattleSceneInitData): void {
        const config = GameStore.getConfig();
        const isLiveSyncRestore = Boolean(data?.preservedEngine);
        if (data?.preservedEngine) {
            this.engine = data.preservedEngine;
            this.engine.syncConfig(config);
        } else {
            const task = this.resolveTask(data?.taskId, data?.enemyId);
            this.engine = new BattleEngine(config, task);
        }
        const task = this.engine.getState().task;
        this.isAnimating = false;

        const w = config.render.logicalWidth;
        const h = config.render.logicalHeight;
        const layout = config.ui.layout.battle;

        const hudH = Math.round(h * layout.hudHeightRatio);
        this.stageTopY = hudH;
        this.stageHeight = Math.round(h * layout.stageHeightRatio);
        this.stripTopY = this.stageTopY + this.stageHeight;
        const stripH = Math.round(h * layout.stripHeightRatio);
        this.handTopY = this.stripTopY + stripH;
        this.handHeight = h - this.handTopY;

        this.cameras.main.setBackgroundColor(config.render.backgroundColor);

        const bgmKey = task.stageOverride?.bgmKey ?? 'bgm_battle';
        AudioManager.startBgm(this, bgmKey, config);

        if (!isLiveSyncRestore) {
            emitGameOutput({
                type: 'shift:started',
                payload: {
                    configId: config.meta.configId,
                    taskId: task.id,
                    menuName: task.menuName,
                    waveCount: task.waves.length
                }
            });
        }

        this.buildTopHud(w, hudH);
        this.buildStage(w, task);
        this.buildActionStrip(w, stripH);
        this.buildHandZone(w);

        this.fxLayer = this.add.container(0, 0).setDepth(30);

        this.refreshAllUI();
        if (!isLiveSyncRestore) {
            this.showTurnBanner(config.ui.copy.turnBannerPlayer, config.theme.palette.accent);
        }
    }

    private resolveTask(taskId?: string, enemyId?: string): TaskDef {
        const config = GameStore.getConfig();
        if (enemyId) {
            const matchingTask = config.tasks.find((t) => t.waves[0]?.enemyId === enemyId);
            if (matchingTask) return matchingTask;

            const enemy = config.enemies.find((e) => e.id === enemyId);
            if (enemy) {
                const base = config.tasks[0];
                return {
                    ...base,
                    id: `__studio_preview__${enemy.id}`,
                    menuName: enemy.name,
                    enemyId: enemy.id,
                    waves: [{ enemyId: enemy.id, hpMultiplier: 1, damageBonus: 0, healHeroPercent: 0 }]
                };
            }
        }
        if (taskId) {
            const match = GameStore.getTaskById(taskId);
            if (match) return match;
        }
        return config.tasks[0];
    }

    private buildTopHud(w: number, hudH: number): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const cy = hudH / 2;

        this.add.rectangle(w / 2, cy, w, hudH, hexToNumber(p.bgStage)).setDepth(10);
        this.add.rectangle(w / 2, hudH - 2, w, 4, hexToNumber(p.ink)).setDepth(11);

        // Back button
        const backBtn = createNineSliceButton({
            scene: this,
            x: 54,
            y: cy,
            width: 68,
            height: 68,
            component: config.ui.components.hudButton,
            label: '',
            fontFamily: font,
            iconKey: config.ui.icons.back,
            iconSize: 28,
            onClick: () => {
                if (this.isAnimating) return;
                AudioManager.playSfx(this, 'sfx_ui_tap');
                if (config.ui.layout.orderBoard.enableOrderBoard) {
                    this.scene.start('OrderBoardScene');
                } else {
                    this.scene.start('TitleScene');
                }
            }
        });
        if (backBtn.icon) backBtn.icon.setX(0);
        backBtn.container.setDepth(12);

        // Target Pill
        this.add
            .rectangle(292, cy, 370, 68, hexToNumber(p.panelBg))
            .setStrokeStyle(4, hexToNumber(p.ink))
            .setDepth(11);
        this.targetPillText = this.add
            .text(292, cy, '', {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.textPrimary,
                align: 'center',
                wordWrap: { width: 346 }
            })
            .setOrigin(0.5)
            .setDepth(12);

        // Turn Counter Pill
        this.add
            .rectangle(546, cy, 118, 68, hexToNumber(p.accent))
            .setStrokeStyle(4, hexToNumber(p.ink))
            .setDepth(11);
        this.turnPillText = this.add
            .text(546, cy, '', {
                fontFamily: font,
                fontSize: '17px',
                fontStyle: 'bold',
                color: p.ink,
                align: 'center'
            })
            .setOrigin(0.5)
            .setDepth(12);

        // Sound Toggle
        const soundKey = () =>
            GameStore.isSoundEnabled() ? config.ui.icons.soundOn : config.ui.icons.soundOff;
        this.soundBtn = createNineSliceButton({
            scene: this,
            x: w - 54,
            y: cy,
            width: 68,
            height: 68,
            component: config.ui.components.hudButton,
            label: '',
            fontFamily: font,
            iconKey: soundKey(),
            iconSize: 28,
            onClick: () => {
                AudioManager.unlock();
                GameStore.toggleSound();
                AudioManager.syncSoundState(this, config);
                AudioManager.playSfx(this, 'sfx_ui_tap');
                if (this.soundBtn.icon) {
                    this.soundBtn.icon.setTexture(soundKey());
                }
            }
        });
        if (this.soundBtn.icon) this.soundBtn.icon.setX(0);
        this.soundBtn.container.setDepth(12);
    }

    private buildStage(w: number, task: TaskDef): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const stageCenterY = this.stageTopY + this.stageHeight / 2;

        const bgKey = task.stageOverride?.bgKey ?? 'bg_battle';
        const hasOverrideColors = Boolean(
            task.stageOverride?.bgStageTop ||
                task.stageOverride?.bgStageBottom ||
                task.stageOverride?.bgFloor
        );

        if (!hasOverrideColors && this.textures.exists(bgKey)) {
            this.add
                .image(w / 2, stageCenterY, bgKey)
                .setDisplaySize(w, this.stageHeight)
                .setDepth(1);
        } else {
            const top = hexToNumber(task.stageOverride?.bgStageTop ?? p.bgStageTop);
            const bot = hexToNumber(task.stageOverride?.bgStageBottom ?? p.bgStageBottom);
            const floor = hexToNumber(task.stageOverride?.bgFloor ?? p.bgFloor);
            const floorY = this.stageTopY + Math.round(this.stageHeight * 0.72);
            const g = this.add.graphics().setDepth(1);
            g.fillGradientStyle(top, top, bot, bot, 1);
            g.fillRect(0, this.stageTopY, w, this.stageHeight);
            g.fillStyle(floor, 1);
            g.fillRect(0, floorY, w, this.stageTopY + this.stageHeight - floorY);
            g.fillStyle(hexToNumber(p.ink), 1);
            g.fillRect(0, floorY, w, 6);
        }

        // Bottom stage border
        this.add.rectangle(w / 2, this.stripTopY - 2, w, 4, hexToNumber(p.ink)).setDepth(5);

        // Combatant positions
        const unitBottomY = this.stageTopY + this.stageHeight - (config.ui.layout.battle.showHelperStrip ? 148 : 88);
        this.heroBaseY = unitBottomY - 62;
        this.enemyBaseY = unitBottomY - 62;

        // Hero Unit
        this.heroContainer = this.add.container(this.heroBaseX, this.heroBaseY).setDepth(6);
        const heroScale = config.ui.layout.battle.heroScale;
        this.heroSprite = createEntityDisplay(
            this,
            0,
            0,
            config.hero.spriteKey,
            156 * heroScale,
            156 * heroScale
        );
        this.heroContainer.add(this.heroSprite);

        this.tweens.add({
            targets: this.heroSprite,
            y: -6,
            duration: 500,
            yoyo: true,
            repeat: -1,
            ease: 'Stepped',
            easeParams: [2]
        });

        // Hero Shield Badge
        this.heroShieldBadge = this.add.container(64, 42).setDepth(8).setVisible(false);
        const hShieldBg = this.add
            .rectangle(0, 0, 84, 34, hexToNumber(p.shieldBar))
            .setStrokeStyle(3, hexToNumber(p.ink));
        const hShieldIcon = this.add.image(-22, 0, config.ui.icons.shield).setDisplaySize(22, 22);
        this.heroShieldText = this.add
            .text(12, 0, '0', {
                fontFamily: font,
                fontSize: '15px',
                fontStyle: 'bold',
                color: p.textLight
            })
            .setOrigin(0.5);
        this.heroShieldBadge.add([hShieldBg, hShieldIcon, this.heroShieldText]);
        this.heroContainer.add(this.heroShieldBadge);

        // Hero Name + HP Bar (Larger 38px bar + 18px legible readout)
        const heroBarY = unitBottomY + 42;
        this.add
            .text(this.heroBaseX, heroBarY - 32, config.hero.name, {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 5
            })
            .setOrigin(0.5)
            .setDepth(6);

        this.add
            .rectangle(this.heroBaseX, heroBarY, 240, 38, hexToNumber(p.bgDark))
            .setStrokeStyle(4, hexToNumber(p.ink))
            .setDepth(6);
        this.heroHpFill = this.add
            .rectangle(this.heroBaseX - 116, heroBarY, 232, 30, hexToNumber(p.hpBarHero))
            .setOrigin(0, 0.5)
            .setDepth(7);
        this.heroHpText = this.add
            .text(this.heroBaseX, heroBarY, '', {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 4
            })
            .setOrigin(0.5)
            .setDepth(8);

        // Enemy Unit
        this.enemyContainer = this.add.container(this.enemyBaseX, this.enemyBaseY).setDepth(6);
        const enemyScale = config.ui.layout.battle.enemyScale;
        this.enemySprite = createEntityDisplay(
            this,
            0,
            0,
            this.engine.getState().wave.enemyDef.spriteKey,
            156 * enemyScale,
            156 * enemyScale
        );
        this.enemyContainer.add(this.enemySprite);

        this.tweens.add({
            targets: this.enemySprite,
            y: -6,
            duration: 540,
            yoyo: true,
            repeat: -1,
            ease: 'Stepped',
            easeParams: [2]
        });

        // Enemy Shield Badge
        this.enemyShieldBadge = this.add.container(-64, 42).setDepth(8).setVisible(false);
        const eShieldBg = this.add
            .rectangle(0, 0, 84, 34, hexToNumber(p.shieldBar))
            .setStrokeStyle(3, hexToNumber(p.ink));
        const eShieldIcon = this.add.image(-22, 0, config.ui.icons.shield).setDisplaySize(22, 22);
        this.enemyShieldText = this.add
            .text(12, 0, '0', {
                fontFamily: font,
                fontSize: '15px',
                fontStyle: 'bold',
                color: p.textLight
            })
            .setOrigin(0.5);
        this.enemyShieldBadge.add([eShieldBg, eShieldIcon, this.enemyShieldText]);
        this.enemyContainer.add(this.enemyShieldBadge);

        // Enemy Intent Pill (Tappable for tooltip)
        this.intentContainer = this.add.container(this.enemyBaseX, this.enemyBaseY - 118).setDepth(12);
        this.intentBg = this.add
            .rectangle(0, 0, 118, 44, hexToNumber(p.danger))
            .setStrokeStyle(4, hexToNumber(p.ink));
        this.intentIcon = this.add.image(-26, 0, config.ui.icons.intentAttack).setDisplaySize(26, 26);
        this.intentValueText = this.add
            .text(18, 0, '6', {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 3
            })
            .setOrigin(0.5);
        this.intentContainer.add([this.intentBg, this.intentIcon, this.intentValueText]);
        this.intentContainer.setSize(118, 44);
        this.intentContainer.setInteractive({ useHandCursor: true });
        this.intentContainer.on('pointerup', () => {
            AudioManager.playSfx(this, 'sfx_ui_tap');
            this.showIntentTooltip();
        });

        // Intent Tooltip
        this.intentTooltipContainer = this.add
            .container(this.enemyBaseX - 30, this.enemyBaseY - 178)
            .setDepth(25)
            .setVisible(false);
        const ttBg = this.add
            .rectangle(0, 0, 320, 62, hexToNumber(p.ink), 0.94)
            .setStrokeStyle(3, hexToNumber(p.accent));
        this.intentTooltipText = this.add
            .text(0, 0, '', {
                fontFamily: font,
                fontSize: '13px',
                fontStyle: 'bold',
                color: p.textLight,
                align: 'center',
                wordWrap: { width: 298 }
            })
            .setOrigin(0.5);
        this.intentTooltipContainer.add([ttBg, this.intentTooltipText]);

        // Enemy Name + HP Bar (Larger 38px bar + 18px legible readout)
        this.enemyNameText = this.add
            .text(this.enemyBaseX, heroBarY - 32, '', {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 5
            })
            .setOrigin(0.5)
            .setDepth(6);

        this.add
            .rectangle(this.enemyBaseX, heroBarY, 240, 38, hexToNumber(p.bgDark))
            .setStrokeStyle(4, hexToNumber(p.ink))
            .setDepth(6);
        this.enemyHpFill = this.add
            .rectangle(this.enemyBaseX - 116, heroBarY, 232, 30, hexToNumber(p.hpBarEnemy))
            .setOrigin(0, 0.5)
            .setDepth(7);
        this.enemyHpText = this.add
            .text(this.enemyBaseX, heroBarY, '', {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 4
            })
            .setOrigin(0.5)
            .setDepth(8);

        // Optional Helper Prompt Strip (High-contrast espresso + gold border + 16px text)
        if (config.ui.layout.battle.showHelperStrip) {
            const stripY = this.stripTopY - 34;
            this.add
                .rectangle(w / 2, stripY, w - 32, 48, hexToNumber(p.ink), 0.94)
                .setStrokeStyle(3, hexToNumber(p.accent))
                .setDepth(7);
            this.helperText = this.add
                .text(w / 2, stripY, config.ui.copy.helperDefault, {
                    fontFamily: font,
                    fontSize: '16px',
                    fontStyle: 'bold',
                    color: p.textLight,
                    align: 'center',
                    wordWrap: { width: w - 58 }
                })
                .setOrigin(0.5)
                .setDepth(8);
        }
    }

    private buildActionStrip(w: number, stripH: number): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const cy = this.stripTopY + stripH / 2;

        this.add.rectangle(w / 2, cy, w, stripH, hexToNumber(p.panelBg)).setDepth(5);
        this.add.rectangle(w / 2, this.handTopY - 2, w, 4, hexToNumber(p.ink)).setDepth(6);

        // Energy Orbs + Readout (Read-only HUD indicator, clearly distinct from buttons)
        this.energyOrbSprites = [];
        const maxOrbs = Math.max(1, this.engine.getState().maxEnergy);
        for (let i = 0; i < maxOrbs; i++) {
            const orb = this.add
                .image(44 + i * 38, cy - 16, config.ui.icons.energy)
                .setDisplaySize(32, 32)
                .setDepth(8);
            this.energyOrbSprites.push(orb);
        }
        this.energyText = this.add
            .text(28, cy + 20, '', {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.textPrimary,
                align: 'left'
            })
            .setOrigin(0, 0.5)
            .setDepth(8);

        // Multiplier Buff Badge
        this.buffPillContainer = this.add.container(320, cy).setDepth(8).setVisible(false);
        const buffBg = this.add
            .rectangle(0, 0, 140, 56, hexToNumber(p.cardBuff))
            .setStrokeStyle(4, hexToNumber(p.ink));
        const buffIcon = this.add.image(-42, 0, config.ui.icons.buff).setDisplaySize(26, 26);
        this.buffPillText = this.add
            .text(14, 0, '', {
                fontFamily: font,
                fontSize: '16px',
                fontStyle: 'bold',
                color: p.ink
            })
            .setOrigin(0.5);
        this.buffPillContainer.add([buffBg, buffIcon, this.buffPillText]);

        // End Turn Button (Right thumb zone — sole tactile Balatro button on strip)
        this.endTurnBtn = createNineSliceButton({
            scene: this,
            x: w - 150,
            y: cy,
            width: 264,
            height: 78,
            component: config.ui.components.endTurnButton,
            label: config.ui.copy.endTurnButton,
            fontFamily: font,
            fontSize: 19,
            onClick: () => {
                this.handleEndTurn();
            }
        });
        this.endTurnBtn.container.setDepth(8);
    }

    private buildHandZone(w: number): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const cy = this.handTopY + this.handHeight / 2;

        this.add.rectangle(w / 2, cy, w, this.handHeight, hexToNumber(p.secondary)).setDepth(1);
        this.handContainer = this.add.container(0, 0).setDepth(6);
    }

    private refreshAllUI(): void {
        const config = GameStore.getConfig();
        const state = this.engine.getState();
        const p = config.theme.palette;

        // Target & Wave Pill
        const targetStr = formatCopy(config.ui.copy.battleTargetFormat, {
            menuName: state.task.menuName
        });
        const waveStr =
            state.wave.totalWaves > 1
                ? ` • ${formatCopy(config.ui.copy.waveFormat, {
                      wave: state.wave.waveIndex + 1,
                      totalWaves: state.wave.totalWaves
                  })}`
                : '';
        this.targetPillText.setText(`${targetStr}${waveStr}`);

        // Turn Counter
        this.turnPillText.setText(formatCopy(config.ui.copy.turnFormat, { turn: state.turn }));

        // Hero Bars & Shield
        const heroPct = Math.max(0, Math.min(1, state.heroHp / state.heroMaxHp));
        this.heroHpFill.setDisplaySize(Math.max(0, 232 * heroPct), 30);
        this.heroHpText.setText(`${state.heroHp}/${state.heroMaxHp}`);
        this.heroShieldBadge.setVisible(state.heroShield > 0);
        this.heroShieldText.setText(String(state.heroShield));

        // Enemy Sprite, Name, Bars & Shield
        const enemyDef = state.wave.enemyDef;
        if (this.enemySprite.texture.key !== enemyDef.spriteKey) {
            this.enemySprite.setTexture(enemyDef.spriteKey);
            const enemyScale = config.ui.layout.battle.enemyScale;
            this.enemySprite.setDisplaySize(156 * enemyScale, 156 * enemyScale);
            playEntityAnim(this, this.enemySprite, enemyDef.spriteKey, 'idle');
        }
        this.enemyNameText.setText(enemyDef.name);
        const enemyPct = Math.max(0, Math.min(1, state.wave.enemyHp / state.wave.enemyMaxHp));
        this.enemyHpFill.setDisplaySize(Math.max(0, 232 * enemyPct), 30);
        this.enemyHpText.setText(`${state.wave.enemyHp}/${state.wave.enemyMaxHp}`);
        this.enemyShieldBadge.setVisible(state.wave.enemyShield > 0);
        this.enemyShieldText.setText(String(state.wave.enemyShield));

        // Enemy Intent
        const intent = state.wave.currentIntent;
        const intentColor =
            intent.type === 'BLOCK'
                ? p.shieldBar
                : intent.type === 'HEAVY_ATTACK'
                  ? p.primaryDark
                  : p.danger;
        this.intentBg.setFillStyle(hexToNumber(intentColor));
        this.intentIcon.setTexture(intent.iconKey);
        this.intentValueText.setText(String(intent.value));

        if (this.intentPulseTween) {
            this.intentPulseTween.stop();
            this.intentPulseTween = undefined;
            this.intentContainer.setScale(1);
        }
        if (intent.type === 'HEAVY_ATTACK') {
            this.intentPulseTween = this.tweens.add({
                targets: this.intentContainer,
                scale: 1.08,
                duration: 420,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
        }

        // Energy Orbs & Buff
        const energyVal = formatCopy(config.ui.copy.energyValueFormat, {
            energy: state.energy,
            maxEnergy: state.maxEnergy
        });
        this.energyText.setText(`${config.ui.copy.energyLabel}: ${energyVal}`);
        this.energyOrbSprites.forEach((orb, idx) => {
            const active = idx < state.energy;
            orb.setAlpha(active ? 1 : 0.28);
            orb.setScale(active ? 1 : 0.82);
        });

        if (state.nextAttackMultiplier > 1) {
            this.buffPillContainer.setVisible(true);
            this.buffPillText.setText(
                formatCopy(config.ui.copy.buffActiveBadge, {
                    multiplier: state.nextAttackMultiplier
                })
            );
        } else {
            this.buffPillContainer.setVisible(false);
        }

        // End Turn Ready Pulse
        const hasPlayableCard = state.hand.some((c) => state.energy >= c.def.cost);
        const shouldPulse = !this.isAnimating && state.status === 'PLAYER_TURN' && !hasPlayableCard;
        this.endTurnBtn.setEnabled(!this.isAnimating && state.status === 'PLAYER_TURN');
        if (this.endTurnPulseTween) {
            this.endTurnPulseTween.stop();
            this.endTurnPulseTween = undefined;
            this.endTurnBtn.container.setScale(1);
        }
        if (shouldPulse) {
            const readyColor = config.ui.components.endTurnButton.readyBgTint ?? p.success;
            this.endTurnBtn.setTintColor(readyColor);
            this.endTurnPulseTween = this.tweens.add({
                targets: this.endTurnBtn.container,
                scale: 1.05,
                duration: 450,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
        } else {
            this.endTurnBtn.clearTintColor();
        }

        // Helper Prompt
        if (this.helperText && !this.isAnimating) {
            if (!hasPlayableCard) {
                this.helperText.setText(config.ui.copy.helperNoEnergy);
            } else if (intent.type === 'BLOCK') {
                this.helperText.setText(
                    formatCopy(config.ui.copy.helperEnemyDefend, { enemyName: enemyDef.name })
                );
            } else {
                this.helperText.setText(
                    formatCopy(config.ui.copy.helperEnemyAttack, {
                        enemyName: enemyDef.name,
                        value: intent.value
                    })
                );
            }
        }

        this.renderHand();
    }

    private getCardAccentHex(category: CardCategory, hasBuffEffect: boolean): string {
        const p = GameStore.getConfig().theme.palette;
        if (category === 'ATTACK') return p.cardAttack;
        if (category === 'DEFEND') return p.cardDefend;
        return hasBuffEffect ? p.cardBuff : p.cardUtility;
    }

    private renderHand(): void {
        this.handContainer.removeAll(true);

        const config = GameStore.getConfig();
        const state = this.engine.getState();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);

        const cols = config.ui.layout.battle.handColumns;
        const rows = Math.max(1, Math.ceil(config.rules.maxHandSize / cols));
        const padX = 22;
        const padY = 18;
        const gap = 16;
        const w = config.render.logicalWidth;
        const cardW = Math.floor((w - padX * 2 - gap * (cols - 1)) / cols);
        const cardH = Math.floor((this.handHeight - padY * 2 - gap * (rows - 1)) / rows);

        state.hand.forEach((cardInstance, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const cx = padX + cardW / 2 + col * (cardW + gap);
            const cy = this.handTopY + padY + cardH / 2 + row * (cardH + gap);

            const cardObj = this.createCardWidget(cardInstance, idx, cx, cy, cardW, cardH, font, p.ink);
            this.handContainer.add(cardObj);
        });
    }

    private createCardWidget(
        cardInstance: CardInstance,
        handIndex: number,
        cx: number,
        cy: number,
        cardW: number,
        cardH: number,
        font: string,
        inkHex: string
    ): GameObjects.Container {
        const config = GameStore.getConfig();
        const state = this.engine.getState();
        const p = config.theme.palette;
        const frameComp = config.ui.components.cardFrame;
        const ns = frameComp.nineSlice;

        const canAfford = !this.isAnimating && this.engine.canPlayCard(handIndex);
        const isBuffCard = cardInstance.def.effects.some(
            (e) => e.type === 'BUFF_NEXT_ATTACK_MULTIPLIER'
        );
        const stripeHex = this.getCardAccentHex(cardInstance.def.category, isBuffCard);

        const baseAngle = handIndex % 2 === 0 ? -0.9 : 0.9;
        const container = this.add.container(cx, cy).setAngle(baseAngle);
        const cardShadow = this.add.rectangle(4, 6, cardW, cardH, hexToNumber(inkHex), 0.35);
        container.add(cardShadow);
        const bg = this.add
            .nineslice(0, 0, frameComp.textureKey, undefined, cardW, cardH, ns.left, ns.right, ns.top, ns.bottom)
            .setOrigin(0.5);
        container.add(bg);

        // Top color stripe
        const stripe = this.add
            .rectangle(0, -cardH / 2 + 12, cardW - 10, 16, hexToNumber(stripeHex))
            .setStrokeStyle(3, hexToNumber(inkHex));
        container.add(stripe);

        // Card Name (Top Left)
        const nameTxt = this.add
            .text(-cardW / 2 + 16, -cardH / 2 + 44, cardInstance.def.name, {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.textPrimary,
                wordWrap: { width: cardW - 76 }
            })
            .setOrigin(0, 0.5);
        container.add(nameTxt);

        // Cost Orb (Top Right)
        const costBox = this.add
            .rectangle(cardW / 2 - 30, -cardH / 2 + 44, 42, 42, hexToNumber(p.energyOrb))
            .setStrokeStyle(3, hexToNumber(inkHex));
        const costTxt = this.add
            .text(cardW / 2 - 30, -cardH / 2 + 44, String(cardInstance.def.cost), {
                fontFamily: font,
                fontSize: '19px',
                fontStyle: 'bold',
                color: p.ink
            })
            .setOrigin(0.5);
        container.add([costBox, costTxt]);

        // Icon Box (Bottom Left)
        const iconY = 24;
        const iconBox = this.add
            .rectangle(-cardW / 2 + 48, iconY, 68, 68, hexToNumber(p.secondary))
            .setStrokeStyle(3, hexToNumber(inkHex));
        const iconImg = this.add
            .image(-cardW / 2 + 48, iconY, cardInstance.def.iconKey)
            .setDisplaySize(54, 54);
        container.add([iconBox, iconImg]);

        // Effect Pill (Bottom Right)
        const pillW = cardW - 118;
        const pillX = 38;
        const previewLabel = this.engine.getCardPreviewLabel(cardInstance.def);
        const pillBg = this.add
            .rectangle(pillX, iconY - 18, pillW, 40, hexToNumber(stripeHex))
            .setStrokeStyle(3, hexToNumber(inkHex));
        const pillTxt = this.add
            .text(pillX, iconY - 18, previewLabel, {
                fontFamily: font,
                fontSize: '17px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 4
            })
            .setOrigin(0.5);
        container.add([pillBg, pillTxt]);

        // Short description below pill (legible 14px)
        const descTxt = this.add
            .text(pillX, iconY + 26, cardInstance.def.description, {
                fontFamily: font,
                fontSize: '14px',
                color: p.textMuted,
                align: 'center',
                wordWrap: { width: pillW + 4 }
            })
            .setOrigin(0.5);
        container.add(descTxt);

        if (!canAfford) {
            container.setAlpha(frameComp.states.disabledAlpha);
        } else {
            container.setSize(cardW, cardH);
            container.setInteractive({ useHandCursor: true });

            container.on('pointerover', () => {
                if (!this.isAnimating) {
                    container.setScale(frameComp.states.hoverScale);
                    container.setAngle(0);
                    container.setY(cy - 6);
                }
            });
            container.on('pointerout', () => {
                container.setScale(frameComp.states.idleScale);
                container.setAngle(baseAngle);
                container.setY(cy);
            });
            container.on('pointerdown', () => {
                if (!this.isAnimating) {
                    container.setScale(frameComp.states.pressedScale);
                    container.setAngle(0);
                    container.setY(cy + 4);
                }
            });
            container.on('pointerup', () => {
                container.setScale(frameComp.states.idleScale);
                container.setAngle(baseAngle);
                container.setY(cy);
                if (!this.isAnimating && state.status === 'PLAYER_TURN') {
                    this.handlePlayCard(handIndex, container);
                }
            });
        }

        return container;
    }

    private showIntentTooltip(): void {
        const config = GameStore.getConfig();
        const intent = this.engine.getState().wave.currentIntent;
        const template = config.ui.copy.intentTooltips[intent.type];
        const body = formatCopy(template, { value: intent.value });
        this.intentTooltipText.setText(`${intent.label}: ${body}`);
        this.intentTooltipContainer.setVisible(true);

        if (this.tooltipHideTimer) {
            this.tooltipHideTimer.remove(false);
        }
        this.tooltipHideTimer = this.time.delayedCall(2000, () => {
            this.intentTooltipContainer.setVisible(false);
        });
    }

    private showTurnBanner(text: string, bgHex: string): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const w = config.render.logicalWidth;
        const font = resolveFontFamily(config);
        const y = this.stageTopY + 54;

        const banner = this.add.container(w / 2, y).setDepth(35).setAlpha(0);
        const bg = this.add
            .rectangle(0, 0, 420, 52, hexToNumber(bgHex))
            .setStrokeStyle(4, hexToNumber(p.ink));
        const txt = this.add
            .text(0, 0, text, {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.ink
            })
            .setOrigin(0.5);
        banner.add([bg, txt]);

        this.tweens.add({
            targets: banner,
            alpha: 1,
            y: y + 6,
            duration: 160,
            hold: 560,
            yoyo: true,
            onComplete: () => banner.destroy()
        });
    }

    private spawnFloatingText(x: number, y: number, text: string, colorHex: string, scaleBoost = 1): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);

        const floatTxt = this.add
            .text(x, y, text, {
                fontFamily: font,
                fontSize: `${Math.round(24 * scaleBoost)}px`,
                fontStyle: 'bold',
                color: colorHex,
                stroke: p.ink,
                strokeThickness: 6
            })
            .setOrigin(0.5);
        this.fxLayer.add(floatTxt);

        this.tweens.add({
            targets: floatTxt,
            y: y - 72,
            scale: 1.18,
            alpha: 0,
            duration: 750,
            ease: 'Cubic.easeOut',
            onComplete: () => floatTxt.destroy()
        });
    }

    private spawnPixelParticles(x: number, y: number, colorHex: string, count = 8): void {
        const tint = hexToNumber(colorHex);
        for (let i = 0; i < count; i++) {
            const angle = ((Math.PI * 2) / count) * i + Math.random() * 0.35;
            const dist = 36 + Math.random() * 44;
            const part = this.add.image(x, y, 'fx_pixel_particle').setTint(tint).setScale(1.6);
            this.fxLayer.add(part);

            this.tweens.add({
                targets: part,
                x: x + Math.cos(angle) * dist,
                y: y + Math.sin(angle) * dist,
                alpha: 0,
                scale: 0.5,
                duration: 420,
                ease: 'Quad.easeOut',
                onComplete: () => part.destroy()
            });
        }
    }

    private handlePlayCard(handIndex: number, cardContainer: GameObjects.Container): void {
        if (this.isAnimating) return;

        const outcome = this.engine.playCard(handIndex);
        if (!outcome) return;

        this.isAnimating = true;
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const juice = config.rules.juice;

        const customCardSfx = outcome.card.def.sfxKey;
        AudioManager.playSfx(this, customCardSfx || 'sfx_card_play');

        // Pop played card upward cleanly
        this.tweens.add({
            targets: cardContainer,
            y: cardContainer.y - 36,
            scale: 0.85,
            alpha: 0,
            duration: juice.cardPlayAnimMs,
            ease: 'Quad.easeOut'
        });

        const hasAttack = outcome.damageDealt > 0;
        const hasBlock = outcome.shieldGained > 0;
        const hasHeal = outcome.healedAmount > 0 || outcome.card.def.effects.some((e) => e.type === 'HEAL');
        const hasBuff = outcome.multiplierApplied !== null;
        const enemyDef = this.engine.getState().wave.enemyDef;
        const flashColor = hexToNumber(juice.hitFlashColor, 0xffffff);

        if (hasAttack) {
            AudioManager.playSfx(this, customCardSfx || 'sfx_hit');
            playEntityAnim(this, this.heroSprite, config.hero.spriteKey, 'attack');

            // Hero lunge toward enemy
            this.tweens.add({
                targets: this.heroContainer,
                x: this.heroBaseX + 52,
                scale: 1.06,
                duration: 90,
                ease: 'Quad.easeOut',
                onComplete: () => {
                    // Hit-stop + Phaser 4 TintModes.FILL flash + knockback + camera shake
                    this.enemySprite.setTint(flashColor).setTintMode(TintModes.FILL);
                    playEntityAnim(this, this.enemySprite, enemyDef.spriteKey, 'hit');
                    this.enemyContainer.x = this.enemyBaseX + juice.knockbackPx;
                    this.cameras.main.shake(juice.cameraShakeDurationMs, juice.cameraShakeIntensity);
                    this.spawnPixelParticles(this.enemyBaseX, this.enemyBaseY, p.accent, 10);

                    const floatLabel = outcome.wasCrit
                        ? formatCopy(config.ui.copy.floatCritFormat, { value: outcome.damageDealt })
                        : formatCopy(config.ui.copy.floatDamageFormat, { value: outcome.damageDealt });
                    this.spawnFloatingText(
                        this.enemyBaseX,
                        this.enemyBaseY - 76,
                        floatLabel,
                        outcome.wasCrit ? p.accent : p.hpBarEnemy,
                        outcome.wasCrit ? 1.2 : 1
                    );

                    this.time.delayedCall(juice.hitStopMs, () => {
                        this.tweens.add({
                            targets: this.heroContainer,
                            x: this.heroBaseX,
                            scale: 1,
                            duration: 140
                        });
                        this.tweens.add({
                            targets: this.enemyContainer,
                            x: this.enemyBaseX,
                            duration: 140,
                            onComplete: () => {
                                this.enemySprite.clearTint();
                                this.resolvePostCardEffects(outcome);
                            }
                        });
                    });
                }
            });
            return;
        }

        if (hasBlock) {
            AudioManager.playSfx(this, customCardSfx || 'sfx_block');
            this.spawnFloatingText(
                this.heroBaseX,
                this.heroBaseY - 76,
                formatCopy(config.ui.copy.floatBlockFormat, { value: outcome.shieldGained }),
                p.shieldBar
            );
            this.spawnPixelParticles(this.heroBaseX, this.heroBaseY, p.shieldBar, 8);
        }

        if (hasBuff && outcome.multiplierApplied) {
            AudioManager.playSfx(this, customCardSfx || 'sfx_buff');
            this.spawnFloatingText(
                this.heroBaseX,
                this.heroBaseY - 90,
                formatCopy(config.ui.copy.buffActiveBadge, { multiplier: outcome.multiplierApplied }),
                p.accent,
                1.1
            );
            this.spawnPixelParticles(this.heroBaseX, this.heroBaseY, p.accent, 9);
        }

        if (hasHeal) {
            AudioManager.playSfx(this, customCardSfx || 'sfx_heal');
            const healDef = outcome.card.def.effects.find((e) => e.type === 'HEAL')?.value ?? outcome.healedAmount;
            this.spawnFloatingText(
                this.heroBaseX,
                this.heroBaseY - 76,
                formatCopy(config.ui.copy.floatHealFormat, { value: healDef }),
                p.success
            );
            this.spawnPixelParticles(this.heroBaseX, this.heroBaseY, p.success, 8);
        }

        this.time.delayedCall(180, () => {
            this.resolvePostCardEffects(outcome);
        });
    }

    private resolvePostCardEffects(outcome: { waveCleared: boolean; victory: boolean }): void {
        this.refreshAllUI();

        if (outcome.victory) {
            this.handleVictoryPayoff();
            return;
        }

        if (outcome.waveCleared) {
            this.handleWaveTransition();
            return;
        }

        this.isAnimating = false;
        this.refreshAllUI();
    }

    private handleWaveTransition(): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;

        AudioManager.playSfx(this, 'sfx_serve');
        this.showTurnBanner(config.ui.copy.waveClearBanner, p.success);
        playEntityAnim(this, this.enemySprite, this.engine.getState().wave.enemyDef.spriteKey, 'dead');

        this.time.delayedCall(260, () => {
            this.tweens.add({
                targets: this.enemyContainer,
                alpha: 0,
                scale: 0.4,
                duration: 240,
                onComplete: () => {
                    const healed = this.engine.advanceToNextWave();
                    this.enemyContainer.setAlpha(1).setScale(1);

                    if (healed > 0) {
                        this.spawnFloatingText(
                            this.heroBaseX,
                            this.heroBaseY - 76,
                            formatCopy(config.ui.copy.floatHealFormat, { value: healed }),
                            p.success
                        );
                    }

                    this.isAnimating = false;
                    this.refreshAllUI();
                }
            });
        });
    }

    private handleEndTurn(): void {
        if (this.isAnimating) return;
        const state = this.engine.getState();
        if (state.status !== 'PLAYER_TURN') return;

        AudioManager.playSfx(this, 'sfx_ui_tap');
        this.isAnimating = true;
        this.engine.beginEnemyTurn();
        this.refreshAllUI();

        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const juice = config.rules.juice;
        const intent = this.engine.getState().wave.currentIntent;

        if (this.helperText) {
            this.helperText.setText(
                formatCopy(config.ui.copy.helperEnemyAct, {
                    enemyName: this.engine.getState().wave.enemyDef.name,
                    intentLabel: intent.label
                })
            );
        }
        this.showTurnBanner(config.ui.copy.turnBannerEnemy, p.danger);

        this.time.delayedCall(juice.enemyTurnDelayMs, () => {
            const enemyOutcome = this.engine.resolveEnemyTurn();
            const currentEnemyDef = this.engine.getState().wave.enemyDef;
            const flashColor = hexToNumber(juice.hitFlashColor, 0xffffff);

            if (enemyOutcome.enemyShieldGained > 0) {
                AudioManager.playSfx(this, currentEnemyDef.blockSfxKey || 'sfx_block');
                this.spawnFloatingText(
                    this.enemyBaseX,
                    this.enemyBaseY - 76,
                    formatCopy(config.ui.copy.floatBlockFormat, {
                        value: enemyOutcome.enemyShieldGained
                    }),
                    p.shieldBar
                );
                this.spawnPixelParticles(this.enemyBaseX, this.enemyBaseY, p.shieldBar, 8);
                this.finishEnemyTurnCycle();
                return;
            }

            AudioManager.playSfx(this, currentEnemyDef.attackSfxKey || 'sfx_enemy_hit');
            playEntityAnim(this, this.enemySprite, currentEnemyDef.spriteKey, 'attack');
            this.tweens.add({
                targets: this.enemyContainer,
                x: this.enemyBaseX - 52,
                scale: 1.06,
                duration: 100,
                ease: 'Quad.easeOut',
                onComplete: () => {
                    this.heroSprite.setTint(flashColor).setTintMode(TintModes.FILL);
                    playEntityAnim(this, this.heroSprite, config.hero.spriteKey, 'hit');
                    this.heroContainer.x = this.heroBaseX - juice.knockbackPx;
                    this.cameras.main.shake(juice.cameraShakeDurationMs, juice.cameraShakeIntensity);

                    if (enemyOutcome.hpDamageTaken === 0) {
                        this.spawnFloatingText(
                            this.heroBaseX,
                            this.heroBaseY - 76,
                            config.ui.copy.floatBlockedText,
                            p.shieldBar
                        );
                        this.spawnPixelParticles(this.heroBaseX, this.heroBaseY, p.shieldBar, 8);
                    } else {
                        this.spawnFloatingText(
                            this.heroBaseX,
                            this.heroBaseY - 76,
                            formatCopy(config.ui.copy.floatDamageFormat, {
                                value: enemyOutcome.hpDamageTaken
                            }),
                            p.danger
                        );
                        this.spawnPixelParticles(this.heroBaseX, this.heroBaseY, p.danger, 9);
                    }

                    this.refreshAllUI();

                    this.time.delayedCall(juice.hitStopMs, () => {
                        this.tweens.add({
                            targets: this.enemyContainer,
                            x: this.enemyBaseX,
                            scale: 1,
                            duration: 150
                        });
                        this.tweens.add({
                            targets: this.heroContainer,
                            x: this.heroBaseX,
                            duration: 150,
                            onComplete: () => {
                                this.heroSprite.clearTint();
                                if (enemyOutcome.defeat) {
                                    this.handleDefeat();
                                } else {
                                    this.finishEnemyTurnCycle();
                                }
                            }
                        });
                    });
                }
            });
        });
    }

    private finishEnemyTurnCycle(): void {
        const config = GameStore.getConfig();
        const st = this.engine.getState();

        emitGameOutput({
            type: 'turn:ended',
            payload: {
                configId: config.meta.configId,
                taskId: st.task.id,
                turn: st.turn,
                waveIndex: st.wave.waveIndex,
                heroHp: st.heroHp,
                heroMaxHp: st.heroMaxHp,
                enemyHp: st.wave.enemyHp,
                enemyMaxHp: st.wave.enemyMaxHp
            }
        });

        this.time.delayedCall(220, () => {
            this.engine.startNextPlayerTurn();
            this.isAnimating = false;
            this.refreshAllUI();
        });
    }

    private handleVictoryPayoff(): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const state = this.engine.getState();

        GameStore.markTaskCompleted(state.task.id);
        const result = this.engine.buildShiftResult(GameStore.getSession().completedTaskIds);
        GameStore.setLastResult(result);

        emitGameOutput({
            type: 'shift:completed',
            payload: result
        });

        // Brew & Serve Payoff Animation (Enemy plays KO/dead -> drops ingredient -> flies into menu dish)
        AudioManager.playSfx(this, 'sfx_serve');
        playEntityAnim(this, this.enemySprite, state.wave.enemyDef.spriteKey, 'dead');

        this.time.delayedCall(260, () => {
            this.tweens.add({
                targets: this.enemyContainer,
                alpha: 0,
                scale: 0.3,
                duration: 280
            });
        });

        const w = config.render.logicalWidth;
        const centerStageY = this.stageTopY + this.stageHeight / 2;

        const menuBox = createPanel(this, w / 2, centerStageY, 160, 160, config.ui.components.panel)
            .setDepth(28)
            .setScale(0.2);
        const menuIcon = this.add
            .image(w / 2, centerStageY, state.task.menuIconKey)
            .setDisplaySize(108, 108)
            .setDepth(29)
            .setScale(0.2);

        this.tweens.add({
            targets: [menuBox, menuIcon],
            scale: 1,
            duration: 260,
            ease: 'Back.easeOut'
        });

        const dropChip = this.add
            .rectangle(this.enemyBaseX, this.enemyBaseY - 20, 44, 44, hexToNumber(p.accent))
            .setStrokeStyle(4, hexToNumber(p.ink))
            .setDepth(31);

        const payoffText = this.add
            .text(
                w / 2,
                centerStageY + 112,
                formatCopy(config.ui.copy.payoffDropFormat, {
                    dropItemName: state.wave.enemyDef.dropItemName || state.wave.enemyDef.name,
                    menuName: state.task.menuName
                }),
                {
                    fontFamily: font,
                    fontSize: '16px',
                    fontStyle: 'bold',
                    color: p.accent,
                    stroke: p.ink,
                    strokeThickness: 5,
                    align: 'center',
                    wordWrap: { width: 620 }
                }
            )
            .setOrigin(0.5)
            .setDepth(32);
        void payoffText;

        this.tweens.add({
            targets: dropChip,
            x: w / 2,
            y: centerStageY,
            scale: 0.4,
            duration: 420,
            ease: 'Quad.easeIn',
            onComplete: () => {
                dropChip.destroy();
                this.spawnPixelParticles(w / 2, centerStageY, p.accent, 14);
                AudioManager.playSfx(this, 'sfx_victory');
                this.time.delayedCall(520, () => {
                    this.scene.start('ResultScene');
                });
            }
        });
    }

    private handleDefeat(): void {
        const result = this.engine.buildShiftResult(GameStore.getSession().completedTaskIds);
        GameStore.setLastResult(result);

        emitGameOutput({
            type: 'shift:completed',
            payload: result
        });

        AudioManager.playSfx(this, 'sfx_defeat');
        playEntityAnim(this, this.heroSprite, GameStore.getConfig().hero.spriteKey, 'dead');
        this.time.delayedCall(260, () => {
            this.tweens.add({
                targets: this.heroContainer,
                alpha: 0.45,
                duration: 280,
                onComplete: () => {
                    this.scene.start('ResultScene');
                }
            });
        });
    }
}
