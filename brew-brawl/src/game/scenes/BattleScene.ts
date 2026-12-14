import { GameObjects, Input, Math as PhaserMath, Scene, TintModes } from 'phaser';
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
import type { CardCategory, StageAmbientFxType, TaskDef } from '../types/config';
import type { CardInstance } from '../types/game';

interface BattleSceneInitData {
    taskId?: string;
    enemyId?: string;
    preservedEngine?: BattleEngine;
}

interface FanCardEntry {
    container: GameObjects.Container;
    handIndex: number;
    baseX: number;
    baseY: number;
    baseAngle: number;
    baseDepth: number;
    baseScale: number;
    canAfford: boolean;
}

interface ActiveCardGesture {
    handIndex: number;
    entry: FanCardEntry;
    startX: number;
    startY: number;
    wasInspectedOnDown: boolean;
    isDragging: boolean;
    canAfford: boolean;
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
    private drawPileText!: GameObjects.Text;
    private discardPileText!: GameObjects.Text;
    private handCardEntries: FanCardEntry[] = [];
    private inspectedHandIndex: number | null = null;
    private activeCardGesture: ActiveCardGesture | null = null;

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
        this.setupHandGestureListeners();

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

        // Dynamic living environmental motion per biome
        this.spawnStageAmbientFx(w, bgKey, task.stageOverride?.ambientFx);

        // Bottom stage border
        this.add.rectangle(w / 2, this.stripTopY - 2, w, 4, hexToNumber(p.ink)).setDepth(5);

        // Combatant positions (leaves clear vertical gap above unit Name + HP bar)
        const unitBottomY = this.stageTopY + this.stageHeight - (config.ui.layout.battle.showHelperStrip ? 152 : 94);
        this.heroBaseY = unitBottomY - 88;
        this.enemyBaseY = unitBottomY - 88;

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
        const heroBarY = unitBottomY + 48;
        this.add
            .text(this.heroBaseX, heroBarY - 34, config.hero.name, {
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
            .text(18, 0, '', {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 3
            })
            .setOrigin(0.5);
        this.intentContainer.add([this.intentBg, this.intentIcon, this.intentValueText]);
        this.intentContainer.setSize(136, 60);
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
            .text(this.enemyBaseX, heroBarY - 34, '', {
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

    private spawnStageAmbientFx(w: number, bgKey: string, explicitFx?: StageAmbientFxType): void {
        let mode: StageAmbientFxType = explicitFx ?? 'steam';
        if (!explicitFx) {
            if (bgKey.includes('forest')) mode = 'fireflies';
            else if (bgKey.includes('barren')) mode = 'dust';
            else if (bgKey.includes('meadow')) mode = 'breeze';
            else if (bgKey.includes('volcano')) mode = 'embers';
        }
        if (mode === 'none') return;

        const p = GameStore.getConfig().theme.palette;
        const stageTop = this.stageTopY;
        const stageH = this.stageHeight;
        const ambientLayer = this.add.container(0, 0).setDepth(3);

        if (mode === 'fireflies') {
            const runeGlow = this.add.ellipse(w / 2, stageTop + stageH * 0.48, 86, 124, hexToNumber(p.shieldBar), 0.18);
            ambientLayer.add(runeGlow);
            this.tweens.add({
                targets: runeGlow,
                alpha: 0.36,
                scaleX: 1.15,
                scaleY: 1.1,
                duration: 1500,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
            for (let i = 0; i < 12; i++) {
                const fx = 34 + ((i * 63) % (w - 68));
                const fy = stageTop + 42 + ((i * 47) % Math.round(stageH * 0.68));
                const col = i % 3 === 0 ? hexToNumber(p.textLight) : i % 2 === 0 ? hexToNumber(p.shieldBar) : hexToNumber(p.cardUtility);
                const halo = this.add.circle(fx, fy, 9, col, 0.22);
                const dot = this.add.rectangle(fx, fy, 6, 6, col);
                ambientLayer.add([halo, dot]);
                this.tweens.add({
                    targets: [halo, dot],
                    x: fx + (i % 2 === 0 ? 22 : -22),
                    y: fy - 18 - (i % 3) * 8,
                    alpha: 0.25,
                    duration: 1600 + (i % 4) * 380,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut',
                    delay: i * 170
                });
            }
            return;
        }

        if (mode === 'dust') {
            const sunHaze = this.add.ellipse(w / 2, stageTop + stageH * 0.38, 170, 90, hexToNumber(p.accent), 0.14);
            ambientLayer.add(sunHaze);
            this.tweens.add({
                targets: sunHaze,
                alpha: 0.28,
                scaleX: 1.18,
                duration: 1800,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
            for (let i = 0; i < 10; i++) {
                const startX = -20 - (i % 3) * 40;
                const sy = stageTop + 70 + ((i * 49) % Math.round(stageH * 0.65));
                const dust = this.add.rectangle(startX, sy, 14 + (i % 3) * 8, 4, hexToNumber(i % 2 === 0 ? p.accent : p.primary), 0.42);
                ambientLayer.add(dust);
                this.tweens.add({
                    targets: dust,
                    x: w + 40,
                    y: sy + (i % 2 === 0 ? -12 : 10),
                    alpha: 0.08,
                    duration: 2100 + (i % 4) * 450,
                    repeat: -1,
                    delay: i * 240
                });
            }
            return;
        }

        if (mode === 'breeze') {
            for (let cIdx = 0; cIdx < 3; cIdx++) {
                const cy = stageTop + 42 + cIdx * 36;
                const startX = 60 + cIdx * 210;
                const wisp = this.add.rectangle(startX, cy, 88 + cIdx * 22, 14, hexToNumber(p.textLight), 0.24);
                ambientLayer.add(wisp);
                this.tweens.add({
                    targets: wisp,
                    x: w + 90,
                    duration: 9000 + cIdx * 1800,
                    repeat: -1,
                    onRepeat: () => {
                        wisp.x = -90;
                    }
                });
            }
            for (let i = 0; i < 10; i++) {
                const sx = w + 16 + (i % 4) * 32;
                const sy = stageTop + 36 + ((i * 53) % Math.round(stageH * 0.56));
                const leaf = this.add
                    .rectangle(sx, sy, 7, 5, hexToNumber(i % 2 === 0 ? p.hpBarHero : p.accent), 0.78)
                    .setAngle(25);
                ambientLayer.add(leaf);
                this.tweens.add({
                    targets: leaf,
                    x: -30,
                    y: sy + 95,
                    angle: 190,
                    duration: 3200 + (i % 4) * 520,
                    repeat: -1,
                    delay: i * 310
                });
            }
            return;
        }

        if (mode === 'embers') {
            const magmaGlow = this.add.rectangle(w / 2, stageTop + stageH * 0.62, w, 96, hexToNumber(p.hpBarEnemy), 0.14);
            ambientLayer.add(magmaGlow);
            this.tweens.add({
                targets: magmaGlow,
                alpha: 0.3,
                duration: 1100,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
            for (let i = 0; i < 14; i++) {
                const ex = 28 + ((i * 51) % (w - 56));
                const startY = stageTop + Math.round(stageH * 0.68) + (i % 3) * 14;
                const col = i % 3 === 0 ? hexToNumber(p.accent) : i % 2 === 0 ? hexToNumber(p.primary) : hexToNumber(p.hpBarEnemy);
                const ember = this.add.rectangle(ex, startY, i % 3 === 0 ? 7 : 5, i % 3 === 0 ? 7 : 5, col, 0.92);
                ambientLayer.add(ember);
                this.tweens.add({
                    targets: ember,
                    x: ex + (i % 2 === 0 ? 28 : -28),
                    y: stageTop + 26 + (i % 4) * 24,
                    alpha: 0.08,
                    scale: 0.4,
                    duration: 1700 + (i % 5) * 340,
                    repeat: -1,
                    ease: 'Quad.easeOut',
                    delay: i * 160
                });
            }
            return;
        }

        // Default Café cozy warm steam & lamp flicker
        for (const lx of [236, 484]) {
            const lampHalo = this.add.circle(lx, stageTop + 56, 36, hexToNumber(p.accent), 0.14);
            ambientLayer.add(lampHalo);
            this.tweens.add({
                targets: lampHalo,
                alpha: 0.26,
                scale: 1.12,
                duration: 1400,
                yoyo: true,
                repeat: -1
            });
        }
        for (let i = 0; i < 6; i++) {
            const sx = 240 + i * 48;
            const sy = stageTop + Math.round(stageH * 0.56);
            const steam = this.add.rectangle(sx, sy, 8, 8, hexToNumber(p.secondary), 0.3);
            ambientLayer.add(steam);
            this.tweens.add({
                targets: steam,
                y: sy - 64,
                alpha: 0,
                duration: 2100 + i * 240,
                repeat: -1,
                delay: i * 320
            });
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
        const font = resolveFontFamily(config);
        const cy = this.handTopY + this.handHeight / 2;

        const handBg = this.add.rectangle(w / 2, cy, w, this.handHeight, hexToNumber(p.secondary)).setDepth(1);
        handBg.setInteractive();
        handBg.on('pointerdown', () => {
            if (!this.isAnimating && this.inspectedHandIndex !== null) {
                this.setInspectedCard(null);
            }
        });

        // Subtle arched felt groove behind the card fan
        const archShadow = this.add
            .ellipse(w / 2, this.handTopY + this.handHeight - 40, w * 0.92, 160, hexToNumber(p.bgDark), 0.14)
            .setDepth(2);
        void archShadow;

        // Compact Draw & Discard pile pills in lower corners (clear of arched cards)
        const pileY = this.handTopY + this.handHeight - 24;
        this.add
            .rectangle(76, pileY, 118, 30, hexToNumber(p.panelBg), 0.92)
            .setStrokeStyle(3, hexToNumber(p.ink))
            .setDepth(4);
        this.drawPileText = this.add
            .text(76, pileY, '', {
                fontFamily: font,
                fontSize: '12px',
                fontStyle: 'bold',
                color: p.textPrimary
            })
            .setOrigin(0.5)
            .setDepth(5);

        this.add
            .rectangle(w - 76, pileY, 118, 30, hexToNumber(p.panelBg), 0.92)
            .setStrokeStyle(3, hexToNumber(p.ink))
            .setDepth(4);
        this.discardPileText = this.add
            .text(w - 76, pileY, '', {
                fontFamily: font,
                fontSize: '12px',
                fontStyle: 'bold',
                color: p.textMuted
            })
            .setOrigin(0.5)
            .setDepth(5);

        this.handContainer = this.add.container(0, 0).setDepth(15);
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

        // Deck & Discard pile readouts
        if (this.drawPileText && this.discardPileText) {
            this.drawPileText.setText(
                formatCopy(config.ui.copy.deckPileLabel, { count: state.drawPile.length })
            );
            this.discardPileText.setText(
                formatCopy(config.ui.copy.discardPileLabel, { count: state.discardPile.length })
            );
        }

        // Helper Prompt
        if (this.helperText && !this.isAnimating) {
            this.updateDefaultHelperText();
        }

        this.renderHand();
    }

    private getCardAccentHex(category: CardCategory, hasBuffEffect: boolean): string {
        const p = GameStore.getConfig().theme.palette;
        if (category === 'ATTACK') return p.cardAttack;
        if (category === 'DEFEND') return p.cardDefend;
        return hasBuffEffect ? p.cardBuff : p.cardUtility;
    }

    private updateDefaultHelperText(): void {
        if (!this.helperText) return;
        const config = GameStore.getConfig();
        const state = this.engine.getState();
        const intent = state.wave.currentIntent;
        const hasPlayableCard = state.hand.some((c) => state.energy >= c.def.cost);

        if (!hasPlayableCard) {
            this.helperText.setText(config.ui.copy.helperNoEnergy);
        } else if (intent.type === 'BLOCK') {
            this.helperText.setText(
                formatCopy(config.ui.copy.helperEnemyDefend, { enemyName: state.wave.enemyDef.name })
            );
        } else {
            this.helperText.setText(
                formatCopy(config.ui.copy.helperEnemyAttack, {
                    enemyName: state.wave.enemyDef.name,
                    value: intent.value
                })
            );
        }
    }

    private renderHand(): void {
        this.handContainer.removeAll(true);
        this.handCardEntries = [];
        this.inspectedHandIndex = null;
        this.activeCardGesture = null;

        const config = GameStore.getConfig();
        const state = this.engine.getState();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const layout = config.ui.layout.battle;
        const w = config.render.logicalWidth;

        if (layout.handMode === 'grid') {
            const cols = layout.handColumns;
            const rows = Math.max(1, Math.ceil(config.rules.maxHandSize / cols));
            const padX = 22;
            const padY = 18;
            const gap = 16;
            const cardW = Math.floor((w - padX * 2 - gap * (cols - 1)) / cols);
            const cardH = Math.floor((this.handHeight - padY * 2 - gap * (rows - 1)) / rows);

            state.hand.forEach((cardInstance, idx) => {
                const col = idx % cols;
                const row = Math.floor(idx / cols);
                const cx = padX + cardW / 2 + col * (cardW + gap);
                const cy = this.handTopY + padY + cardH / 2 + row * (cardH + gap);
                const baseAngle = idx % 2 === 0 ? -0.9 : 0.9;

                const entry = this.createCardWidget(
                    cardInstance,
                    idx,
                    cx,
                    cy,
                    cardW,
                    cardH,
                    baseAngle,
                    idx + 1,
                    font,
                    p.ink
                );
                this.handCardEntries.push(entry);
                this.handContainer.add(entry.container);
            });
            return;
        }

        // Mobile Fan Hand (Slay the Spire 2 x Balatro portrait proportion)
        const cardSheet = config.ui.components.cardSheet;
        const count = state.hand.length;
        const cardW = Math.round(cardSheet.cellWidth * layout.fanCardScale);
        const cardH = Math.round(cardSheet.cellHeight * layout.fanCardScale);
        const maxSpan = Math.max(80, w - cardW - 36);
        const spacing = count <= 1 ? 0 : Math.min(layout.fanSpacingPx, maxSpan / (count - 1));
        const baseY = this.handTopY + Math.round(this.handHeight * 0.48);

        state.hand.forEach((cardInstance, idx) => {
            const t = idx - (count - 1) / 2;
            const cx = w / 2 + t * spacing;
            const cy = baseY + t * t * layout.fanArchDropPx;
            const angle = t * layout.fanAngleStep;

            const entry = this.createCardWidget(
                cardInstance,
                idx,
                cx,
                cy,
                cardW,
                cardH,
                angle,
                idx + 1,
                font,
                p.ink
            );
            this.handCardEntries.push(entry);
            this.handContainer.add(entry.container);
        });
    }

    private setupHandGestureListeners(): void {
        const onPointerMove = (pointer: Input.Pointer) => {
            const g = this.activeCardGesture;
            if (!g || !pointer.isDown || this.isAnimating) return;

            const dx = pointer.x - g.startX;
            const dy = pointer.y - g.startY;
            if (!g.isDragging && Math.hypot(dx, dy) > 16) {
                g.isDragging = true;
                this.tweens.killTweensOf(g.entry.container);
                const layout = GameStore.getConfig().ui.layout.battle;
                const dragScale = layout.handMode === 'fan' ? layout.fanInspectScale : 1.08;
                g.entry.container.setDepth(110).setScale(dragScale);
            }

            if (g.isDragging) {
                g.entry.container.setPosition(g.entry.baseX + dx, g.entry.baseY + dy - 22);
                g.entry.container.setAngle(PhaserMath.Clamp(dx * 0.04, -12, 12));
            }
        };

        const onPointerUp = (pointer: Input.Pointer) => {
            const g = this.activeCardGesture;
            if (!g) return;
            this.activeCardGesture = null;

            const dy = pointer.y - g.startY;
            const state = this.engine.getState();

            if (this.isAnimating || state.status !== 'PLAYER_TURN') {
                this.setInspectedCard(null);
                return;
            }

            const releasedInPlayZone = pointer.y < this.handTopY + 32 || dy < -95;

            if (g.isDragging) {
                if (g.canAfford && releasedInPlayZone) {
                    this.handlePlayCard(g.handIndex, g.entry.container);
                } else {
                    if (!g.canAfford && releasedInPlayZone) {
                        AudioManager.playSfx(this, 'sfx_ui_tap');
                    }
                    this.setInspectedCard(null);
                }
                return;
            }

            if (!g.canAfford) {
                AudioManager.playSfx(this, 'sfx_ui_tap');
                if (g.wasInspectedOnDown) {
                    this.setInspectedCard(null);
                }
                return;
            }

            // Desktop mouse plays directly on click (hover already inspected); touch uses Tap-to-Inspect -> Tap-to-Play
            const isMouseQuickPlay = !pointer.wasTouch;
            if (g.wasInspectedOnDown || isMouseQuickPlay) {
                this.handlePlayCard(g.handIndex, g.entry.container);
            }
        };

        const cancelGesture = () => {
            if (!this.activeCardGesture) return;
            this.activeCardGesture = null;
            this.setInspectedCard(null);
        };

        this.input.on('pointermove', onPointerMove);
        this.input.on('pointerup', onPointerUp);
        this.input.on('pointercancel', cancelGesture);
        this.input.on('gameout', cancelGesture);

        this.events.once('shutdown', () => {
            this.input.off('pointermove', onPointerMove);
            this.input.off('pointerup', onPointerUp);
            this.input.off('pointercancel', cancelGesture);
            this.input.off('gameout', cancelGesture);
        });
    }

    private setInspectedCard(targetIndex: number | null): void {
        this.inspectedHandIndex = targetIndex;
        const config = GameStore.getConfig();
        const layout = config.ui.layout.battle;
        const frameComp = config.ui.components.cardFrame;
        const isFan = layout.handMode === 'fan';

        for (const entry of this.handCardEntries) {
            this.tweens.killTweensOf(entry.container);

            if (targetIndex === null) {
                entry.container.setDepth(entry.baseDepth);
                this.tweens.add({
                    targets: entry.container,
                    x: entry.baseX,
                    y: entry.baseY,
                    angle: entry.baseAngle,
                    scale: entry.baseScale,
                    duration: 130,
                    ease: 'Cubic.easeOut'
                });
                continue;
            }

            if (entry.handIndex === targetIndex) {
                entry.container.setDepth(100);
                const lift = isFan ? layout.fanInspectLiftPx : 12;
                const targetScale = isFan ? layout.fanInspectScale : frameComp.states.hoverScale;
                this.tweens.add({
                    targets: entry.container,
                    x: entry.baseX,
                    y: entry.baseY - lift,
                    angle: 0,
                    scale: targetScale,
                    duration: 120,
                    ease: 'Back.easeOut'
                });
            } else {
                entry.container.setDepth(entry.baseDepth);
                let shiftX = 0;
                let dropY = 0;
                if (isFan) {
                    const delta = entry.handIndex - targetIndex;
                    const dir = delta < 0 ? -1 : 1;
                    shiftX = dir * Math.round(20 / Math.max(1, Math.abs(delta)));
                    dropY = 6;
                }
                this.tweens.add({
                    targets: entry.container,
                    x: entry.baseX + shiftX,
                    y: entry.baseY + dropY,
                    angle: entry.baseAngle,
                    scale: entry.baseScale,
                    duration: 130,
                    ease: 'Cubic.easeOut'
                });
            }
        }

        if (this.helperText && !this.isAnimating) {
            const inspectedEntry = this.handCardEntries.find((e) => e.handIndex === targetIndex);
            if (inspectedEntry && inspectedEntry.canAfford) {
                this.helperText.setText(config.ui.copy.helperCardInspect);
            } else {
                this.updateDefaultHelperText();
            }
        }
    }

    private createCardWidget(
        cardInstance: CardInstance,
        handIndex: number,
        cx: number,
        cy: number,
        cardW: number,
        cardH: number,
        baseAngle: number,
        baseDepth: number,
        font: string,
        inkHex: string
    ): FanCardEntry {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const frameComp = config.ui.components.cardFrame;
        const cardSheet = config.ui.components.cardSheet;
        const ns = frameComp.nineSlice;

        const canAfford = !this.isAnimating && this.engine.canPlayCard(handIndex);
        const isBuffCard = cardInstance.def.effects.some(
            (e) => e.type === 'BUFF_NEXT_ATTACK_MULTIPLIER'
        );
        const stripeHex = this.getCardAccentHex(cardInstance.def.category, isBuffCard);
        const isPortraitFan = cardH > cardW;

        const container = this.add.container(cx, cy).setAngle(baseAngle).setDepth(baseDepth);
        const cardShadow = this.add.rectangle(4, 6, cardW, cardH, hexToNumber(inkHex), 0.35);
        container.add(cardShadow);

        const sheetFrameIdx = isBuffCard
            ? cardSheet.categoryFrames.BUFF
            : cardSheet.categoryFrames[cardInstance.def.category];
        const sheetFrameKey = String(sheetFrameIdx);
        const hasSheetFrame =
            cardSheet.enabled &&
            this.textures.exists(cardSheet.textureKey) &&
            this.textures.get(cardSheet.textureKey).has(sheetFrameKey);

        if (hasSheetFrame) {
            const frameImg = this.add
                .image(0, 0, cardSheet.textureKey, sheetFrameKey)
                .setDisplaySize(cardW, cardH);
            container.add(frameImg);
        } else {
            const bg = this.add
                .nineslice(0, 0, frameComp.textureKey, undefined, cardW, cardH, ns.left, ns.right, ns.top, ns.bottom)
                .setOrigin(0.5);
            const stripe = this.add
                .rectangle(0, -cardH / 2 + 12, cardW - 10, 14, hexToNumber(stripeHex))
                .setStrokeStyle(3, hexToNumber(inkHex));
            container.add([bg, stripe]);
        }

        if (isPortraitFan) {
            const halfW = cardW / 2;
            const halfH = cardH / 2;

            // 1. Top-Left Energy Cost Orb (Always exposed in overlapping fan)
            const orbX = -halfW + 24;
            const orbY = -halfH + 25;
            const costBox = this.add
                .rectangle(orbX, orbY, 34, 34, hexToNumber(canAfford ? p.energyOrb : p.bgDark))
                .setStrokeStyle(3, hexToNumber(inkHex));
            const costTxt = this.add
                .text(orbX, orbY, String(cardInstance.def.cost), {
                    fontFamily: font,
                    fontSize: '17px',
                    fontStyle: 'bold',
                    color: canAfford ? p.ink : p.danger
                })
                .setOrigin(0.5);
            container.add([costBox, costTxt]);

            // 2. Top Card Name Header (Always visible along top edge)
            const nameTxt = this.add
                .text(17, -halfH + 26, cardInstance.def.name, {
                    fontFamily: font,
                    fontSize: '11px',
                    fontStyle: 'bold',
                    color: p.textLight,
                    stroke: p.ink,
                    strokeThickness: 4,
                    align: 'center',
                    wordWrap: { width: cardW - 62, useAdvancedWrap: true }
                })
                .setOrigin(0.5);
            container.add(nameTxt);

            // 3. Framed Pixel Icon Pedestal
            const iconY = -22;
            const iconBox = this.add
                .rectangle(0, iconY, 74, 74, hexToNumber(p.panelBg), 0.94)
                .setStrokeStyle(3, hexToNumber(inkHex));
            const iconTrim = this.add
                .rectangle(0, iconY + 34, 70, 6, hexToNumber(stripeHex));
            const iconImg = this.add
                .image(0, iconY - 2, cardInstance.def.iconKey)
                .setDisplaySize(54, 54);
            container.add([iconBox, iconTrim, iconImg]);

            // 4. Effect Value Badge
            const pillY = 38;
            const previewLabel = this.engine.getCardPreviewLabel(cardInstance.def);
            const pillBg = this.add
                .rectangle(0, pillY, cardW - 28, 30, hexToNumber(stripeHex))
                .setStrokeStyle(3, hexToNumber(inkHex));
            const pillTxt = this.add
                .text(0, pillY, previewLabel, {
                    fontFamily: font,
                    fontSize: '15px',
                    fontStyle: 'bold',
                    color: p.textLight,
                    stroke: p.ink,
                    strokeThickness: 4
                })
                .setOrigin(0.5);
            container.add([pillBg, pillTxt]);

            // 5. High-contrast description plate
            const descY = 82;
            const descPlate = this.add
                .rectangle(0, descY, cardW - 22, 50, hexToNumber(p.panelBg), 0.92)
                .setStrokeStyle(2, hexToNumber(inkHex));
            const descTxt = this.add
                .text(0, descY, cardInstance.def.description, {
                    fontFamily: config.theme.typography.bodyFontFamily || font,
                    fontSize: '11px',
                    color: p.textPrimary,
                    align: 'center',
                    wordWrap: { width: cardW - 42, useAdvancedWrap: true }
                })
                .setOrigin(0.5);
            container.add([descPlate, descTxt]);
        } else {
            // Compact Grid card layout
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

            const costBox = this.add
                .rectangle(cardW / 2 - 30, -cardH / 2 + 44, 42, 42, hexToNumber(canAfford ? p.energyOrb : p.bgDark))
                .setStrokeStyle(3, hexToNumber(inkHex));
            const costTxt = this.add
                .text(cardW / 2 - 30, -cardH / 2 + 44, String(cardInstance.def.cost), {
                    fontFamily: font,
                    fontSize: '19px',
                    fontStyle: 'bold',
                    color: canAfford ? p.ink : p.danger
                })
                .setOrigin(0.5);
            container.add([costBox, costTxt]);

            const iconY = 24;
            const iconBox = this.add
                .rectangle(-cardW / 2 + 48, iconY, 68, 68, hexToNumber(p.secondary))
                .setStrokeStyle(3, hexToNumber(inkHex));
            const iconImg = this.add
                .image(-cardW / 2 + 48, iconY, cardInstance.def.iconKey)
                .setDisplaySize(54, 54);
            container.add([iconBox, iconImg]);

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
        }

        if (!canAfford) {
            container.setAlpha(Math.max(0.55, frameComp.states.disabledAlpha));
        }

        const entry: FanCardEntry = {
            container,
            handIndex,
            baseX: cx,
            baseY: cy,
            baseAngle,
            baseDepth,
            baseScale: frameComp.states.idleScale,
            canAfford
        };

        container.setSize(cardW, cardH);
        container.setInteractive({ useHandCursor: canAfford });

        container.on('pointerover', (pointer: Input.Pointer) => {
            if (!pointer.wasTouch && !this.isAnimating && !this.activeCardGesture) {
                this.setInspectedCard(handIndex);
            }
        });

        container.on('pointerout', (pointer: Input.Pointer) => {
            if (
                !pointer.wasTouch &&
                !this.isAnimating &&
                !this.activeCardGesture &&
                this.inspectedHandIndex === handIndex
            ) {
                this.setInspectedCard(null);
            }
        });

        container.on('pointerdown', (pointer: Input.Pointer) => {
            if (this.isAnimating || this.engine.getState().status !== 'PLAYER_TURN') return;

            const wasInspected = this.inspectedHandIndex === handIndex;
            this.activeCardGesture = {
                handIndex,
                entry,
                startX: pointer.x,
                startY: pointer.y,
                wasInspectedOnDown: wasInspected,
                isDragging: false,
                canAfford
            };

            if (!wasInspected) {
                AudioManager.playSfx(this, 'sfx_ui_tap');
                this.setInspectedCard(handIndex);
            }
        });

        return entry;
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

        if (hasAttack) {
            AudioManager.playSfx(this, customCardSfx || 'sfx_hit');
            const floatLabel = outcome.wasCrit
                ? formatCopy(config.ui.copy.floatCritFormat, { value: outcome.damageDealt })
                : formatCopy(config.ui.copy.floatDamageFormat, { value: outcome.damageDealt });
            this.playAttackImpactSequence({
                attackerContainer: this.heroContainer,
                attackerSprite: this.heroSprite,
                attackerKey: config.hero.spriteKey,
                attackerBaseX: this.heroBaseX,
                lungeDeltaX: 52,
                lungeDurationMs: 90,
                defenderContainer: this.enemyContainer,
                defenderSprite: this.enemySprite,
                defenderKey: enemyDef.spriteKey,
                defenderBaseX: this.enemyBaseX,
                knockbackDeltaX: juice.knockbackPx,
                returnDurationMs: 140,
                onImpact: () => {
                    this.spawnPixelParticles(this.enemyBaseX, this.enemyBaseY, p.accent, 10);
                    this.spawnFloatingText(
                        this.enemyBaseX,
                        this.enemyBaseY - 76,
                        floatLabel,
                        outcome.wasCrit ? p.accent : p.hpBarEnemy,
                        outcome.wasCrit ? 1.2 : 1
                    );
                },
                onDone: () => this.resolvePostCardEffects(outcome)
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
            this.playAttackImpactSequence({
                attackerContainer: this.enemyContainer,
                attackerSprite: this.enemySprite,
                attackerKey: currentEnemyDef.spriteKey,
                attackerBaseX: this.enemyBaseX,
                lungeDeltaX: -52,
                lungeDurationMs: 100,
                defenderContainer: this.heroContainer,
                defenderSprite: this.heroSprite,
                defenderKey: config.hero.spriteKey,
                defenderBaseX: this.heroBaseX,
                knockbackDeltaX: -juice.knockbackPx,
                returnDurationMs: 150,
                onImpact: () => {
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
                },
                onDone: () => {
                    if (enemyOutcome.defeat) {
                        this.handleDefeat();
                    } else {
                        this.finishEnemyTurnCycle();
                    }
                }
            });
        });
    }

    private playAttackImpactSequence(opts: {
        attackerContainer: GameObjects.Container;
        attackerSprite: GameObjects.Sprite;
        attackerKey: string;
        attackerBaseX: number;
        lungeDeltaX: number;
        lungeDurationMs: number;
        defenderContainer: GameObjects.Container;
        defenderSprite: GameObjects.Sprite;
        defenderKey: string;
        defenderBaseX: number;
        knockbackDeltaX: number;
        returnDurationMs: number;
        onImpact: () => void;
        onDone: () => void;
    }): void {
        const juice = GameStore.getConfig().rules.juice;
        const flashColor = hexToNumber(juice.hitFlashColor, 0xffffff);

        playEntityAnim(this, opts.attackerSprite, opts.attackerKey, 'attack');
        this.tweens.add({
            targets: opts.attackerContainer,
            x: opts.attackerBaseX + opts.lungeDeltaX,
            scale: 1.06,
            duration: opts.lungeDurationMs,
            ease: 'Quad.easeOut',
            onComplete: () => {
                opts.defenderSprite.setTint(flashColor).setTintMode(TintModes.FILL);
                playEntityAnim(this, opts.defenderSprite, opts.defenderKey, 'hit');
                opts.defenderContainer.x = opts.defenderBaseX + opts.knockbackDeltaX;
                this.cameras.main.shake(juice.cameraShakeDurationMs, juice.cameraShakeIntensity);
                opts.onImpact();

                this.time.delayedCall(juice.hitStopMs, () => {
                    this.tweens.add({
                        targets: opts.attackerContainer,
                        x: opts.attackerBaseX,
                        scale: 1,
                        duration: opts.returnDurationMs
                    });
                    this.tweens.add({
                        targets: opts.defenderContainer,
                        x: opts.defenderBaseX,
                        duration: opts.returnDurationMs,
                        onComplete: () => {
                            opts.defenderSprite.clearTint();
                            opts.onDone();
                        }
                    });
                });
            }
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
