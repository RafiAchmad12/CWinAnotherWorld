import { GameObjects, Input, Math as PhaserMath, Scene, TintModes } from 'phaser';
import { formatCopy, hexToNumber } from '../config/ConfigLoader';
import { addDecorations, applySlot, trackSlots } from '../graphics/ComponentSlots';
import { tagComponent } from '../graphics/StudioPick';
import {
    createAtmosphereVignette,
    createEntityDisplay,
    createNineSliceButton,
    createPanel,
    createSegmentedHpBar,
    fadeInScene,
    fitInBox,
    getHitDelayMs,
    layoutUnitSprite,
    pickReadableTextColor,
    playEntityAnim,
    playVfxSheet,
    onTap,
    prefersReducedMotion,
    resolveBodyFontFamily,
    resolveFontFamily,
    SegmentedHpBarHandle,
    setInteractiveWithMinHitArea,
    shiftColorNumber,
    ThemedButtonHandle,
    triggerHaptic
} from '../graphics/ThemedUI';
import { isGeneratedTexture } from '../graphics/ProceduralAssetGenerator';
import { AudioManager } from '../systems/AudioManager';
import { BattleEngine } from '../systems/BattleEngine';
import { emitGameOutput } from '../systems/EventBus';
import { GameStore } from '../systems/GameStore';
import { battleMusicKey, musicHeat } from '../systems/MusicDirector';
import type { CardCategory, StageAmbientFxType, TaskDef } from '../types/config';
import type { CardInstance, UnitAnimState } from '../types/game';

interface BattleSceneInitData {
    taskId?: string;
    enemyId?: string;
    preservedEngine?: BattleEngine;
    /** Continue the fight saved on this device. */
    resume?: boolean;
}

interface FanCardEntry {
    container: GameObjects.Container;
    handIndex: number;
    cardName: string;
    cardDesc: string;
    baseX: number;
    baseY: number;
    baseAngle: number;
    baseDepth: number;
    baseScale: number;
    targetAlpha: number;
    canAfford: boolean;
}

interface ActiveCardGesture {
    pointer: Input.Pointer;
    handIndex: number;
    entry: FanCardEntry;
    startX: number;
    startY: number;
    wasInspectedOnDown: boolean;
    isDragging: boolean;
    canAfford: boolean;
    holdTimer?: Phaser.Time.TimerEvent;
    showedDetail?: boolean;
}

interface AmbientMote {
    sprite: GameObjects.Image;
    vx: number;
    vy: number;
    phase: number;
    baseAlpha: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    pulseSpeed: number;
    spinSpeed: number;
}

/** Ground line of a unit, relative to the centre of its container. */
const UNIT_FOOT_Y = 76;

export class BattleScene extends Scene {
    private static coachCardDone = false;
    private static coachEndDone = false;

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
    private turnPillBg!: GameObjects.Rectangle;
    private turnPillText!: GameObjects.Text;
    private soundBtn!: ThemedButtonHandle;
    private energyOrbSprites: GameObjects.Image[] = [];
    private energyText!: GameObjects.Text;
    private endTurnBtn!: ThemedButtonHandle;
    private endTurnPulseTween?: Phaser.Tweens.Tween;
    private endTurnArmed = false;
    private endTurnArmTimer?: Phaser.Time.TimerEvent;
    private autoEndTurnTimer?: Phaser.Time.TimerEvent;
    private helperText?: GameObjects.Text;
    private coachBanner?: GameObjects.Container;
    private coachText?: GameObjects.Text;
    private enemyTurnLockBanner!: GameObjects.Container;
    private enemyTurnLockText!: GameObjects.Text;
    private heroTurnRing!: GameObjects.Ellipse;
    private enemyTurnRing!: GameObjects.Ellipse;

    // Combatant UI
    private heroContainer!: GameObjects.Container;
    private heroSprite!: GameObjects.Sprite;
    private heroLayout = { native: false, topY: -90 };
    private heroBaseX = 185;
    private heroBaseY = 0;
    private heroHpBar!: SegmentedHpBarHandle;
    private heroShieldBadge!: GameObjects.Container;
    private heroShieldText!: GameObjects.Text;
    private heroBuffBadge!: GameObjects.Container;
    private heroBuffText!: GameObjects.Text;

    private enemyContainer!: GameObjects.Container;
    private enemySprite!: GameObjects.Sprite;
    private enemyLayout = { native: false, topY: -90 };
    private enemyBaseX = 535;
    private enemyBaseY = 0;
    private enemyNameText!: GameObjects.Text;
    private enemyHpBar!: SegmentedHpBarHandle;
    private enemyShieldBadge!: GameObjects.Container;
    private enemyShieldText!: GameObjects.Text;

    // Intent & Tooltip
    private intentContainer!: GameObjects.Container;
    private intentGlow?: GameObjects.Image;
    private intentBg!: GameObjects.Rectangle;
    private intentHi!: GameObjects.Rectangle;
    private intentIcon!: GameObjects.Image;
    private intentValueText!: GameObjects.Text;
    private intentPulseTween?: Phaser.Tweens.Tween;
    private intentTooltipContainer!: GameObjects.Container;
    private intentTooltipText!: GameObjects.Text;
    private tooltipHideTimer?: Phaser.Time.TimerEvent;
    private inspectPreviewBadge!: GameObjects.Container;
    private inspectPreviewBg!: GameObjects.Rectangle;
    private inspectPreviewText!: GameObjects.Text;

    // Hand & Modals
    private handContainer!: GameObjects.Container;
    private fxLayer!: GameObjects.Container;
    /** Everything the stage camera moves: room, ambience and both fighters. */
    private world!: GameObjects.Container;
    private stageDim!: GameObjects.Rectangle;
    /** Labels that step aside while the camera is pushed in. */
    private stageOverlays: (GameObjects.Container | GameObjects.Text)[] = [];
    private dropZoneOverlay!: GameObjects.Container;
    private dropZoneBg!: GameObjects.Rectangle;
    private dropZoneLabelBg!: GameObjects.Rectangle;
    private dropZoneLabelText!: GameObjects.Text;
    private exitConfirmOverlay?: GameObjects.Container;
    private pileModalOverlay?: GameObjects.Container;
    private cardDetail?: GameObjects.Container;
    private drawPileText?: GameObjects.Text;
    private discardPileText?: GameObjects.Text;
    private handCardEntries: FanCardEntry[] = [];
    private inspectedHandIndex: number | null = null;
    private activeCardGesture: ActiveCardGesture | null = null;
    private lastDropZoneInPlay: boolean | null = null;
    private ambientMotes: AmbientMote[] = [];
    private lastHandSignature = '';
    private shouldAnimateHandDeal = false;

    constructor() {
        super('BattleScene');
    }

    public getBattleEngine(): BattleEngine {
        return this.engine;
    }

    public isBusyAnimating(): boolean {
        return this.isAnimating;
    }

    public isModalOpen(): boolean {
        return Boolean(this.exitConfirmOverlay || this.pileModalOverlay);
    }

    public previewUnitAnim(unit: 'hero' | 'enemy', animName: UnitAnimState): void {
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
        const saved = data?.resume ? GameStore.loadBattle() : null;
        const isLiveSyncRestore = Boolean(data?.preservedEngine || saved);
        if (saved) {
            this.engine = saved;
        } else if (data?.preservedEngine) {
            this.engine = data.preservedEngine;
            this.engine.syncConfig(config);
        } else {
            const task = this.resolveTask(data?.taskId, data?.enemyId);
            this.engine = new BattleEngine(config, task);
        }
        const task = this.engine.getState().task;
        this.isAnimating = false;
        this.ambientMotes = [];
        this.handCardEntries = [];
        this.lastHandSignature = '';
        this.inspectedHandIndex = null;
        this.activeCardGesture = null;
        this.lastDropZoneInPlay = null;
        this.exitConfirmOverlay = undefined;
        this.pileModalOverlay = undefined;
        this.cardDetail = undefined;
        // Optional parts: a config without them must not find the destroyed ones of the last visit
        this.helperText = undefined;
        this.drawPileText = undefined;
        this.discardPileText = undefined;
        this.coachBanner = undefined;
        this.coachText = undefined;
        this.intentGlow = undefined;
        this.tooltipHideTimer = undefined;
        this.endTurnPulseTween = undefined;
        this.endTurnArmed = false;
        this.endTurnArmTimer = undefined;
        this.autoEndTurnTimer = undefined;
        this.intentPulseTween = undefined;
        this.shouldAnimateHandDeal = !isLiveSyncRestore;

        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;
        const safe = GameStore.getSafeInsets();

        const battleLayout = config.ui.layout.battle;
        this.heroBaseX = battleLayout.heroX;
        this.enemyBaseX = battleLayout.enemyX;
        const hudContentH = Math.round(PhaserMath.Clamp(h * battleLayout.hudHeightRatio, 96, 200));
        const hudH = hudContentH + safe.top;
        const stripH = Math.round(PhaserMath.Clamp(h * battleLayout.stripHeightRatio, 96, 180));
        const handContentH = Math.round(PhaserMath.Clamp(h * battleLayout.handHeightRatio, 380, 520));
        const handH = handContentH + safe.bottom;
        this.stageTopY = hudH;
        this.stageHeight = Math.max(500, h - hudH - stripH - handH);
        this.stripTopY = this.stageTopY + this.stageHeight;
        this.handTopY = this.stripTopY + stripH;
        this.handHeight = handContentH;

        this.cameras.main.setBackgroundColor(config.render.backgroundColor);
        fadeInScene(this, config, 140);

        AudioManager.setMusicHeat(musicHeat(config, task));
        AudioManager.startBgm(this, battleMusicKey(config, task), config);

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

        this.buildTopHud(w, hudH, safe.top);
        this.buildStage(w, task);
        this.buildActionStrip(w, stripH);
        this.buildHandZone(w);
        this.buildDropZoneOverlay(w);

        addDecorations(this, config, 'battle');
        this.fxLayer = this.add.container(0, 0).setDepth(30);
        this.setupHandGestureListeners();

        this.refreshAllUI(true);
        if (!isLiveSyncRestore) {
            this.showTurnBanner(config.ui.copy.turnBannerPlayer, config.theme.palette.accent);
        }
        this.awaitPlayer();
    }

    /** The player is to move: remember the fight, and end the turn when nothing can be played. */
    private awaitPlayer(): void {
        GameStore.saveBattle(this.engine);
        this.scheduleAutoEndTurnIfNeeded();
    }

    public update(time: number, delta: number): void {
        if (this.ambientMotes.length === 0 || prefersReducedMotion()) return;
        const dt = Math.min(0.05, delta * 0.001);
        const t = time * 0.001;
        for (let i = 0; i < this.ambientMotes.length; i++) {
            const m = this.ambientMotes[i];
            const s = m.sprite;
            s.x += m.vx * dt;
            s.y += m.vy * dt;
            if (m.spinSpeed !== 0) {
                s.angle += m.spinSpeed * dt;
            }
            if (m.pulseSpeed > 0) {
                s.alpha = m.baseAlpha * (0.45 + 0.55 * Math.sin(t * m.pulseSpeed + m.phase));
            }
            if (s.x < m.minX) s.x = m.maxX;
            else if (s.x > m.maxX) s.x = m.minX;
            if (s.y < m.minY) s.y = m.maxY;
            else if (s.y > m.maxY) s.y = m.minY;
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

    private buildTopHud(w: number, hudH: number, safeTop = 0): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const cy = safeTop + (hudH - safeTop) / 2;

        this.add.rectangle(w / 2, cy, w, hudH, hexToNumber(p.bgStage)).setDepth(10);
        this.add.rectangle(w / 2, hudH - 2, w, 4, hexToNumber(p.ink)).setDepth(11);

        const slots = trackSlots(this, config);

        // Back button (>= 16dp / 32px safe inset from left border)
        const backBtn = createNineSliceButton({
            scene: this,
            x: 80,
            y: cy,
            width: 72,
            height: 72,
            component: config.ui.components.hudButton,
            label: '',
            fontFamily: font,
            iconKey: config.ui.icons.back,
            iconSize: 48,
            focusColorHex: p.accent,
            onClick: () => {
                this.requestExitBattle();
            }
        });
        if (backBtn.icon) backBtn.icon.setX(0);
        backBtn.container.setDepth(12);

        slots.take('battle.back');
        const showTurnPill = config.ui.layout.battle.showTurnPill;

        // Target Pill (centered cleanly when turn pill is hidden)
        const targetX = showTurnPill ? 288 : w / 2;
        const targetW = showTurnPill ? 292 : 420;
        createPanel(this, targetX, cy, targetW, 76, config.ui.components.hudButton).setDepth(11);
        const menuIcon = createEntityDisplay(
            this,
            targetX - targetW / 2 + 46,
            cy - 2,
            this.engine.getState().task.menuIconKey,
            56,
            56,
            !prefersReducedMotion()
        ).setDepth(12);
        this.targetPillText = this.add
            .text(targetX + menuIcon.displayWidth / 2, cy - 3, '', {
                fontFamily: font,
                fontSize: showTurnPill ? '22px' : '28px',
                fontStyle: 'bold',
                color: config.ui.components.hudButton.textColor,
                align: 'center',
                wordWrap: { width: targetW - 96 }
            })
            .setOrigin(0.5)
            .setDepth(12);

        slots.take('battle.menu');

        // Turn Counter + Ownership Badge (optional via config; active ring shows turn visually)
        this.turnPillBg = this.add
            .rectangle(512, cy, 136, 72, hexToNumber(p.accent))
            .setStrokeStyle(4, hexToNumber(p.ink))
            .setDepth(11)
            .setVisible(showTurnPill);
        this.turnPillText = this.add
            .text(512, cy, '', {
                fontFamily: font,
                fontSize: '20px',
                fontStyle: 'bold',
                color: p.ink,
                align: 'center',
                lineSpacing: 2
            })
            .setOrigin(0.5)
            .setDepth(12)
            .setVisible(showTurnPill);

        slots.skip();
        // Sound Toggle (>= 16dp / 32px safe inset from right border)
        const soundKey = () =>
            GameStore.isSoundEnabled() ? config.ui.icons.soundOn : config.ui.icons.soundOff;
        this.soundBtn = createNineSliceButton({
            scene: this,
            x: w - 80,
            y: cy,
            width: 72,
            height: 72,
            component: config.ui.components.hudButton,
            label: '',
            fontFamily: font,
            iconKey: soundKey(),
            iconSize: 48,
            focusColorHex: p.accent,
            onClick: () => {
                AudioManager.unlock();
                GameStore.toggleSound();
                AudioManager.syncSoundState(this, config);
                AudioManager.playSfx(this, 'sfx_ui_toggle');
                if (this.soundBtn.icon) {
                    this.soundBtn.icon.setTexture(soundKey());
                }
            }
        });
        if (this.soundBtn.icon) this.soundBtn.icon.setX(0);
        this.soundBtn.container.setDepth(12);
        slots.take('battle.sound');
    }

    /** Pushes the stage camera toward a point. HUD, hand and labels stay where they are. */
    private focusStage(x: number, y: number, zoom: number, duration: number, ease = 'Cubic.easeOut'): void {
        const w = this.scale.width;
        const cy = this.stageTopY + this.stageHeight * 0.52;
        const top = this.stageTopY * (1 - zoom);
        const bottom = this.stripTopY * (1 - zoom);
        const targets = [this.world, this.fxLayer];
        this.tweens.killTweensOf(targets);
        this.tweens.add({
            targets,
            scale: zoom,
            x: PhaserMath.Clamp(w / 2 - x * zoom, w * (1 - zoom), 0),
            y: PhaserMath.Clamp(cy - y * zoom, bottom, top),
            duration,
            ease
        });
    }

    private setCinematic(on: boolean, duration: number): void {
        this.tweens.add({ targets: this.stageDim, alpha: on ? GameStore.getConfig().rules.juice.heavyDim : 0, duration });
        this.tweens.add({ targets: this.stageOverlays, alpha: on ? 0 : 1, duration: Math.round(duration * 0.6) });
        if (on) this.intentTooltipContainer.setVisible(false);
    }

    /** Sits just above the enemy's head, whatever the size of its art. */
    private getIntentY(): number {
        return Math.max(this.stageTopY + 96, this.enemyBaseY + this.enemyLayout.topY - 46);
    }

    /** Damage and status numbers rise beside each unit so they never cross the intent badge. */
    private get heroLaneX(): number {
        return this.heroBaseX + 104;
    }

    private get enemyLaneX(): number {
        return this.enemyBaseX - 108;
    }

    private buildStage(w: number, task: TaskDef): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const stageCenterY = this.stageTopY + this.stageHeight / 2;
        this.world = this.add.container(0, 0).setDepth(0.6);

        const bgKey = task.stageOverride?.bgKey ?? config.ui.sceneAssets.battleBg;
        const hasOverrideColors = Boolean(
            task.stageOverride?.bgStageTop ||
                task.stageOverride?.bgStageBottom ||
                task.stageOverride?.bgFloor
        );

        if (!hasOverrideColors && this.textures.exists(bgKey)) {
            const bgImg = this.add.image(w / 2, stageCenterY, bgKey).setDepth(0.5);
            const coverScale = Math.max(w / Math.max(1, bgImg.width), this.stageHeight / Math.max(1, bgImg.height));
            bgImg.setDisplaySize(
                Math.round(bgImg.width * coverScale),
                Math.round(bgImg.height * coverScale)
            );
            tagComponent(`stage:${task.id}`, bgImg);
            this.world.add(bgImg);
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
            this.world.add(g);
        }

        // Dynamic living environmental motion per biome + subtle vignette framing
        this.spawnStageAmbientFx(w, bgKey, task.stageOverride?.ambientFx);
        createAtmosphereVignette(this, 4.5, 0.12);
        this.stageDim = this.add
            .rectangle(w / 2, stageCenterY, w * 2, this.stageHeight * 2, hexToNumber(p.bgDark))
            .setAlpha(0);
        this.world.add(this.stageDim);

        // Bottom stage border
        this.add.rectangle(w / 2, this.stripTopY - 2, w, 4, hexToNumber(p.ink)).setDepth(5);

        // Combatant positions (leaves clear vertical gap above unit Name + HP bar)
        const unitBottomY = this.stageTopY + this.stageHeight - (config.ui.layout.battle.showHelperStrip ? 152 : 94);
        this.heroBaseY = unitBottomY - 88;
        this.enemyBaseY = unitBottomY - 88;
        const reducedMotion = prefersReducedMotion();

        // Hero Unit + Ground Shadow + Active Turn Ring
        this.heroContainer = this.add.container(this.heroBaseX, this.heroBaseY);
        tagComponent('hero:', this.heroContainer);
        this.world.add(this.heroContainer);
        const heroScale = config.ui.layout.battle.heroScale;
        this.heroTurnRing = this.add
            .ellipse(0, 72, 166 * heroScale, 38, hexToNumber(p.accent), 0.34)
            .setStrokeStyle(3, hexToNumber(p.accent));
        const heroGroundShadow = this.add.ellipse(0, 72, 134 * heroScale, 28, hexToNumber(p.ink), 0.36);
        this.heroSprite = createEntityDisplay(
            this,
            0,
            0,
            config.hero.spriteKey,
            156 * heroScale,
            156 * heroScale,
            !reducedMotion
        );
        this.heroLayout = layoutUnitSprite(
            this.heroSprite,
            config.assets.spritesheets[this.heroSprite.texture.key],
            heroScale,
            UNIT_FOOT_Y
        );
        this.heroContainer.add([this.heroTurnRing, heroGroundShadow, this.heroSprite]);

        // Native sheets breathe on their own; only simple sprites need the code-driven bob
        if (!reducedMotion && !this.heroLayout.native) {
            this.tweens.add({
                targets: this.heroSprite,
                y: -6,
                duration: 500,
                yoyo: true,
                repeat: -1,
                ease: 'Stepped',
                easeParams: [2]
            });
        }

        // Hero Buff Aura Badge (Visible when Next Attack Multiplier > 1)
        this.heroBuffBadge = this.add.container(0, this.heroLayout.topY - 34).setDepth(8).setVisible(false);
        const hBuffBg = this.add
            .rectangle(0, 0, 190, 48, hexToNumber(p.cardBuff))
            .setStrokeStyle(4, hexToNumber(p.ink));
        const hBuffIcon = this.add.image(-70, 0, config.ui.icons.buff);
        fitInBox(hBuffIcon, 36, 36);
        this.heroBuffText = this.add
            .text(16, -1, '', {
                fontFamily: font,
                fontSize: '22px',
                fontStyle: 'bold',
                color: pickReadableTextColor(p.cardBuff, p.textLight, p.ink)
            })
            .setOrigin(0.5);
        this.heroBuffBadge.add([hBuffBg, hBuffIcon, this.heroBuffText]);
        this.heroContainer.add(this.heroBuffBadge);

        // Hero Shield Badge
        this.heroShieldBadge = this.add.container(-92, 34).setDepth(8).setVisible(false);
        const hShieldBg = this.add
            .rectangle(0, 0, 100, 48, hexToNumber(p.shieldBar))
            .setStrokeStyle(4, hexToNumber(p.ink));
        const hShieldIcon = this.add.image(-22, 0, config.ui.icons.shield);
        fitInBox(hShieldIcon, 48, 48);
        this.heroShieldText = this.add
            .text(22, -1, '0', {
                fontFamily: font,
                fontSize: '26px',
                fontStyle: 'bold',
                color: pickReadableTextColor(p.shieldBar, p.textLight, p.ink)
            })
            .setOrigin(0.5);
        this.heroShieldBadge.add([hShieldBg, hShieldIcon, this.heroShieldText]);
        this.heroContainer.add(this.heroShieldBadge);

        // Hero Name + Modern 16-Bit Segmented HP Bar
        const heroBarY = unitBottomY + 48;
        const heroNameText = this.add
            .text(this.heroBaseX, heroBarY - 38, config.hero.name, {
                fontFamily: font,
                fontSize: '24px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 6
            })
            .setOrigin(0.5)
            .setDepth(6);

        this.heroHpBar = createSegmentedHpBar({
            scene: this,
            x: this.heroBaseX,
            y: heroBarY,
            width: 256,
            height: 42,
            palette: p,
            fillHex: p.hpBarHero,
            fontFamily: font,
            depth: 7
        });

        // Enemy Unit + Ground Shadow + Active Turn Ring
        this.enemyContainer = this.add.container(this.enemyBaseX, this.enemyBaseY);
        tagComponent(`enemy:${this.engine.getState().wave.enemyDef.id}`, this.enemyContainer);
        this.world.add(this.enemyContainer);
        const enemyScale = config.ui.layout.battle.enemyScale;
        this.enemyTurnRing = this.add
            .ellipse(0, 72, 166 * enemyScale, 38, hexToNumber(p.danger), 0.36)
            .setStrokeStyle(3, hexToNumber(p.danger))
            .setVisible(false);
        const enemyGroundShadow = this.add.ellipse(0, 72, 134 * enemyScale, 28, hexToNumber(p.ink), 0.36);
        this.enemySprite = createEntityDisplay(
            this,
            0,
            0,
            this.engine.getState().wave.enemyDef.spriteKey,
            156 * enemyScale,
            156 * enemyScale,
            !reducedMotion
        );
        this.enemyLayout = layoutUnitSprite(
            this.enemySprite,
            config.assets.spritesheets[this.enemySprite.texture.key],
            enemyScale,
            UNIT_FOOT_Y
        );
        this.enemyContainer.add([this.enemyTurnRing, enemyGroundShadow, this.enemySprite]);

        // Native sheets breathe on their own; only simple sprites need the code-driven bob
        if (!reducedMotion && !this.enemyLayout.native) {
            this.tweens.add({
                targets: this.enemySprite,
                y: -6,
                duration: 540,
                yoyo: true,
                repeat: -1,
                ease: 'Stepped',
                easeParams: [2]
            });
        }

        // Enemy Shield Badge
        this.enemyShieldBadge = this.add.container(92, 34).setDepth(8).setVisible(false);
        const eShieldBg = this.add
            .rectangle(0, 0, 100, 48, hexToNumber(p.shieldBar))
            .setStrokeStyle(4, hexToNumber(p.ink));
        const eShieldIcon = this.add.image(-22, 0, config.ui.icons.shield);
        fitInBox(eShieldIcon, 48, 48);
        this.enemyShieldText = this.add
            .text(22, -1, '0', {
                fontFamily: font,
                fontSize: '26px',
                fontStyle: 'bold',
                color: pickReadableTextColor(p.shieldBar, p.textLight, p.ink)
            })
            .setOrigin(0.5);
        this.enemyShieldBadge.add([eShieldBg, eShieldIcon, this.enemyShieldText]);
        this.enemyContainer.add(this.enemyShieldBadge);

        // Enemy Intent Pill (Tappable for tooltip; beveled + heavy-attack glow telegraph)
        this.intentContainer = this.add.container(this.enemyBaseX, this.getIntentY()).setDepth(12);
        const intentShadow = this.add.rectangle(3, 5, 204, 60, hexToNumber(p.ink), 0.45);
        this.intentGlow = this.textures.exists('fx_glow')
            ? this.add
                  .image(0, 0, 'fx_glow')
                  .setTint(hexToNumber(p.danger))
                  .setDisplaySize(250, 120)
                  .setAlpha(0.45)
                  .setVisible(false)
            : undefined;
        this.intentBg = this.add
            .rectangle(0, 0, 204, 60, hexToNumber(p.danger))
            .setStrokeStyle(4, hexToNumber(p.ink));
        this.intentHi = this.add
            .rectangle(0, -25, 194, 4, shiftColorNumber(hexToNumber(p.danger), 0.35), 0.72)
            .setOrigin(0.5);
        this.intentIcon = this.add.image(-70, 0, config.ui.icons.intentAttack);
        fitInBox(this.intentIcon, 48, 48);
        this.intentValueText = this.add
            .text(24, -1, '', {
                fontFamily: font,
                fontSize: '24px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 5
            })
            .setOrigin(0.5);
        if (this.intentGlow) this.intentContainer.add(this.intentGlow);
        this.intentContainer.add([
            intentShadow,
            this.intentBg,
            this.intentHi,
            this.intentIcon,
            this.intentValueText
        ]);
        this.intentContainer.setSize(204, 60);
        setInteractiveWithMinHitArea(this.intentContainer, 204, 60);
        onTap(this.intentContainer, () => {
            AudioManager.playSfx(this, 'sfx_ui_tap');
            if (this.intentTooltipContainer.visible) {
                this.intentTooltipContainer.setVisible(false);
                if (this.tooltipHideTimer) this.tooltipHideTimer.remove(false);
            } else {
                this.showIntentTooltip();
            }
        });

        // Intent Tooltip
        this.intentTooltipContainer = this.add
            .container(this.enemyBaseX - 46, this.getIntentY() - 92)
            .setDepth(25)
            .setVisible(false);
        const ttBg = this.add
            .rectangle(0, 0, 440, 104, hexToNumber(p.ink), 0.94)
            .setStrokeStyle(3, hexToNumber(p.accent));
        this.intentTooltipText = this.add
            .text(0, 0, '', {
                fontFamily: resolveBodyFontFamily(config),
                fontSize: '22px',
                fontStyle: 'bold',
                color: p.textLight,
                align: 'center',
                wordWrap: { width: 412 }
            })
            .setOrigin(0.5);
        this.intentTooltipContainer.add([ttBg, this.intentTooltipText]);

        // Card Inspect Target Preview Badge (shows incoming DMG/BLK/HEAL above target unit)
        this.inspectPreviewBadge = this.add.container(0, 0).setDepth(24).setVisible(false);
        this.inspectPreviewBg = this.add
            .rectangle(0, 0, 128, 46, hexToNumber(p.accent))
            .setStrokeStyle(3, hexToNumber(p.ink));
        this.inspectPreviewText = this.add
            .text(0, 0, '', {
                fontFamily: font,
                fontSize: '22px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 4
            })
            .setOrigin(0.5);
        this.inspectPreviewBadge.add([this.inspectPreviewBg, this.inspectPreviewText]);

        // Enemy Name + Modern 16-Bit Segmented HP Bar
        this.enemyNameText = this.add
            .text(this.enemyBaseX, heroBarY - 38, '', {
                fontFamily: font,
                fontSize: '24px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 6
            })
            .setOrigin(0.5)
            .setDepth(6);

        this.enemyHpBar = createSegmentedHpBar({
            scene: this,
            x: this.enemyBaseX,
            y: heroBarY,
            width: 256,
            height: 42,
            palette: p,
            fillHex: p.hpBarEnemy,
            fontFamily: font,
            depth: 7
        });

        this.stageOverlays = [
            heroNameText,
            this.heroHpBar.container,
            this.enemyNameText,
            this.enemyHpBar.container,
            this.intentContainer
        ];

        applySlot(this, config, 'battle.heroStatus', [heroNameText, this.heroHpBar.container]);
        applySlot(this, config, 'battle.enemyStatus', [this.enemyNameText, this.enemyHpBar.container]);
        applySlot(this, config, 'battle.intent', [this.intentContainer]);

        // Optional Helper Prompt Strip (High-contrast espresso + gold border + 16px text)
        if (config.ui.layout.battle.showHelperStrip) {
            const stripY = this.stripTopY - 34;
            this.add
                .rectangle(w / 2, stripY, w - 32, 48, hexToNumber(p.ink), 0.94)
                .setStrokeStyle(3, hexToNumber(p.accent))
                .setDepth(7);
            this.helperText = this.add
                .text(w / 2, stripY, config.ui.copy.helperDefault, {
                    fontFamily: resolveBodyFontFamily(config),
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
        const minY = stageTop + 28;
        const maxY = stageTop + Math.round(stageH * 0.72);
        const ambientLayer = this.add.container(0, 0);
        this.world.add(ambientLayer);

        // Subtle atmospheric sunbeams on forest/meadow stages for distinct biome mood
        if ((mode === 'fireflies' || mode === 'breeze') && this.textures.exists('fx_light_shaft')) {
            const beamColor = hexToNumber(mode === 'fireflies' ? p.secondary : p.accent);
            for (let b = 0; b < 2; b++) {
                const beam = this.add
                    .image(160 + b * 360, stageTop + stageH * 0.36, 'fx_light_shaft')
                    .setTint(beamColor)
                    .setDisplaySize(130, stageH * 0.74)
                    .setAngle(mode === 'fireflies' ? -12 : 10)
                    .setAlpha(mode === 'fireflies' ? 0.14 : 0.12);
                ambientLayer.add(beam);
            }
        }

        const pickFxTex = (preferred: string): string =>
            this.textures.exists(preferred) ? preferred : 'fx_pixel_particle';
        const moteCount = 8;

        for (let i = 0; i < moteCount; i++) {
            const x = 44 + ((i * 94) % (w - 88));
            const y = minY + ((i * 61) % Math.max(40, maxY - minY));
            let texKey = pickFxTex('fx_puff');
            let color = hexToNumber(p.secondary);
            let scale = 0.9;
            let vx = 4;
            let vy = -18;
            let baseAlpha = 0.38;
            let pulseSpeed = 2.0;
            let spinSpeed = 0;

            if (mode === 'fireflies') {
                texKey = pickFxTex('fx_spark');
                color = hexToNumber(i % 2 === 0 ? p.accent : p.hpBarHero);
                scale = 1.15;
                vx = i % 2 === 0 ? 12 : -12;
                vy = -8;
                baseAlpha = 0.82;
                pulseSpeed = 2.8;
            } else if (mode === 'dust') {
                texKey = 'fx_pixel_particle';
                color = hexToNumber(i % 2 === 0 ? p.accent : p.primary);
                scale = 1.45;
                vx = 38 + (i % 3) * 10;
                vy = -4;
                baseAlpha = 0.45;
                pulseSpeed = 1.5;
            } else if (mode === 'breeze') {
                texKey = pickFxTex('fx_leaf');
                color = hexToNumber(i % 2 === 0 ? p.hpBarHero : p.accent);
                scale = 1.25;
                vx = -(38 + (i % 3) * 12);
                vy = 18;
                baseAlpha = 0.78;
                pulseSpeed = 0;
                spinSpeed = 75;
            } else if (mode === 'embers') {
                texKey = pickFxTex('fx_ember');
                color = hexToNumber(i % 2 === 0 ? p.accent : p.hpBarEnemy);
                scale = i % 2 === 0 ? 1.65 : 1.2;
                vx = i % 2 === 0 ? 12 : -12;
                vy = -(30 + (i % 3) * 12);
                baseAlpha = 0.88;
                pulseSpeed = 3.4;
            }

            const sprite = this.add
                .image(x, y, texKey)
                .setTint(color)
                .setScale(scale)
                .setAlpha(baseAlpha);
            ambientLayer.add(sprite);
            this.ambientMotes.push({
                sprite,
                vx,
                vy,
                phase: i * 1.1,
                baseAlpha,
                minX: -16,
                maxX: w + 16,
                minY,
                maxY,
                pulseSpeed,
                spinSpeed
            });
        }
    }

    private buildActionStrip(w: number, stripH: number): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const cy = this.stripTopY + stripH / 2;

        const battle = config.ui.layout.battle;
        this.add.rectangle(w / 2, cy, w, stripH, hexToNumber(p.bgDark)).setDepth(5);
        this.add
            .rectangle(w / 2, this.stripTopY + 3, w, 4, hexToNumber(p.accent), 0.55)
            .setDepth(5.5);
        this.add.rectangle(w / 2, this.handTopY - 2, w, 4, hexToNumber(p.ink)).setDepth(6);

        const slots = trackSlots(this, config);
        // Energy: one icon per point (up to four) plus a large readout
        this.energyOrbSprites = [];
        const maxOrbs = Math.max(1, this.engine.getState().maxEnergy);
        const orbCount = maxOrbs <= 4 ? maxOrbs : 1;
        for (let i = 0; i < orbCount; i++) {
            const orb = this.add.image(54 + i * 54, cy, config.ui.icons.energy).setDepth(8);
            fitInBox(orb, 48, 48);
            this.energyOrbSprites.push(orb);
        }
        this.energyText = this.add
            .text(54 + orbCount * 54 - 14, cy - 2, '', {
                fontFamily: font,
                fontSize: '40px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 6,
                align: 'left'
            })
            .setOrigin(0, 0.5)
            .setDepth(8);

        slots.take('battle.energy');

        // End Turn stays available even with auto end, so a player can save cards on purpose
        this.endTurnBtn = createNineSliceButton({
            scene: this,
            x: w - 162,
            y: cy,
            width: 272,
            height: 76,
            component: config.ui.components.endTurnButton,
            label: config.ui.copy.endTurnButton,
            fontFamily: font,
            fontSize: Math.max(22, config.ui.components.endTurnButton.fontSize),
            onClick: () => {
                this.handleEndTurn();
            }
        });
        this.endTurnBtn.container.setDepth(8).setVisible(battle.showEndTurnButton || !battle.autoEndTurn);

        slots.take('battle.endTurn');

        // Enemy Turn Visual Lock Strip (makes Enemy Turn unmistakable & blocks double-taps visually)
        this.enemyTurnLockBanner = this.add.container(w / 2, this.handTopY + this.handHeight / 2).setDepth(26).setVisible(false);
        const lockDim = this.add.rectangle(0, 0, w, this.handHeight, hexToNumber(p.bgDark), 0.56);
        const lockPill = this.add
            .rectangle(0, 0, 560, 72, hexToNumber(p.danger))
            .setStrokeStyle(4, hexToNumber(p.ink));
        this.enemyTurnLockText = this.add
            .text(0, 0, config.ui.copy.enemyTurnLockLabel, {
                fontFamily: font,
                fontSize: '24px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 4,
                align: 'center'
            })
            .setOrigin(0.5);
        this.enemyTurnLockBanner.add([lockDim, lockPill, this.enemyTurnLockText]);

        slots.skip();

        // Just-in-time Turn 1 Coach Pill (non-blocking, above action strip so cards never overlap)
        const coachBaseY = this.handTopY + 30;
        this.coachBanner = this.add.container(w / 2, coachBaseY).setDepth(27).setVisible(false);
        const coachBg = this.add
            .rectangle(0, 0, 560, 48, hexToNumber(p.accent))
            .setStrokeStyle(3, hexToNumber(p.ink));
        this.coachText = this.add
            .text(0, 0, '', {
                fontFamily: resolveBodyFontFamily(config),
                fontSize: '22px',
                fontStyle: 'bold',
                color: p.ink,
                align: 'center'
            })
            .setOrigin(0.5);
        this.coachBanner.add([coachBg, this.coachText]);
        slots.take('battle.coach');
        if (!prefersReducedMotion()) {
            this.tweens.add({
                targets: this.coachBanner,
                y: coachBaseY - 6,
                duration: 620,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
        }
    }

    private buildHandZone(w: number): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const h = this.scale.height || config.render.logicalHeight;
        const totalHandH = Math.max(this.handHeight, h - this.handTopY);
        const bgCy = this.handTopY + totalHandH / 2;

        const handBg = this.add.rectangle(w / 2, bgCy, w, totalHandH, hexToNumber(p.bgStage)).setDepth(1);
        handBg.setInteractive();
        handBg.on('pointerdown', () => {
            if (!this.isAnimating && this.inspectedHandIndex !== null) {
                this.setInspectedCard(null);
            }
        });

        // Subtle arched felt groove behind the card fan
        this.add
            .ellipse(w / 2, this.handTopY + this.handHeight - 40, w * 0.96, 190, hexToNumber(p.bgDark), 0.5)
            .setDepth(2);

        // Compact Draw & Discard pile pills (optional via config; hidden in casual mode so fan hand breathes)
        if (config.ui.layout.battle.showPileButtons) {
            const pileY = this.handTopY + this.handHeight - 46;
            const drawPileBtn = this.add
                .rectangle(100, pileY, 136, 40, hexToNumber(p.panelBg), 0.94)
                .setStrokeStyle(3, hexToNumber(p.ink))
                .setDepth(4);
            setInteractiveWithMinHitArea(drawPileBtn, 136, 40);
            onTap(drawPileBtn, () => {
                if (this.isAnimating || this.activeCardGesture?.isDragging) return;
                AudioManager.playSfx(this, 'sfx_ui_tap');
                this.openPileModal('draw');
            });
            this.drawPileText = this.add
                .text(100, pileY, '', {
                    fontFamily: font,
                    fontSize: '14px',
                    fontStyle: 'bold',
                    color: p.textPrimary
                })
                .setOrigin(0.5)
                .setDepth(5);

            const discardPileBtn = this.add
                .rectangle(w - 100, pileY, 136, 40, hexToNumber(p.panelBg), 0.94)
                .setStrokeStyle(3, hexToNumber(p.ink))
                .setDepth(4);
            setInteractiveWithMinHitArea(discardPileBtn, 136, 40);
            onTap(discardPileBtn, () => {
                if (this.isAnimating || this.activeCardGesture?.isDragging) return;
                AudioManager.playSfx(this, 'sfx_ui_tap');
                this.openPileModal('discard');
            });
            this.discardPileText = this.add
                .text(w - 100, pileY, '', {
                    fontFamily: font,
                    fontSize: '14px',
                    fontStyle: 'bold',
                    color: p.textMuted
                })
                .setOrigin(0.5)
                .setDepth(5);
        }

        this.handContainer = this.add.container(0, 0).setDepth(15);
    }

    private buildDropZoneOverlay(w: number): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const zoneY = this.stageTopY + this.stageHeight / 2;
        const zoneH = Math.max(180, this.stageHeight - 24);

        this.dropZoneOverlay = this.add.container(w / 2, zoneY).setDepth(28).setVisible(false);
        this.dropZoneBg = this.add
            .rectangle(0, 0, w - 28, zoneH, hexToNumber(p.accent), 0.08)
            .setStrokeStyle(5, hexToNumber(p.accent), 0.85);
        this.dropZoneLabelBg = this.add
            .rectangle(0, -zoneH / 2 + 40, 460, 56, hexToNumber(p.ink), 0.92)
            .setStrokeStyle(3, hexToNumber(p.accent));
        this.dropZoneLabelText = this.add
            .text(0, -zoneH / 2 + 40, config.ui.copy.dragHoldHint, {
                fontFamily: font,
                fontSize: '24px',
                fontStyle: 'bold',
                color: p.accent,
                align: 'center'
            })
            .setOrigin(0.5);

        this.dropZoneOverlay.add([this.dropZoneBg, this.dropZoneLabelBg, this.dropZoneLabelText]);
    }

    private refreshAllUI(rebuildHand = false): void {
        const config = GameStore.getConfig();
        const state = this.engine.getState();
        const p = config.theme.palette;
        AudioManager.setMusicHeat(
            musicHeat(config, state.task, {
                wave: state.wave.waveIndex,
                waves: state.wave.totalWaves,
                lowestHpRatio: Math.min(state.heroHp / state.heroMaxHp, state.wave.enemyHp / state.wave.enemyMaxHp)
            })
        );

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

        // Turn Counter + Unmistakable Turn Ownership Shift (< 0.5s)
        const isPlayerPhase = state.status === 'PLAYER_TURN';
        // Recolouring a text uploads it to the GPU again, so the hidden pill is left alone
        if (config.ui.layout.battle.showTurnPill) {
            const turnStr = formatCopy(config.ui.copy.turnFormat, { turn: state.turn });
            const ownerStr = isPlayerPhase ? config.ui.copy.turnOwnerPlayer : config.ui.copy.turnOwnerEnemy;
            this.turnPillBg.setFillStyle(hexToNumber(isPlayerPhase ? p.accent : p.danger));
            this.turnPillText
                .setColor(isPlayerPhase ? p.ink : p.textLight)
                .setText(`${turnStr}\n${ownerStr}`);
        }
        this.heroTurnRing.setVisible(isPlayerPhase);
        this.enemyTurnRing.setVisible(state.status === 'ENEMY_TURN');
        this.handContainer.setAlpha(isPlayerPhase && !this.isAnimating ? 1 : 0.42);
        this.enemyTurnLockBanner.setVisible(state.status === 'ENEMY_TURN');
        this.enemyTurnLockText.setText(config.ui.copy.enemyTurnLockLabel);

        // Hero Bars & Shield (with modern 16-bit segmented HP bar)
        const hpPfx = config.ui.copy.hpPrefix ? `${config.ui.copy.hpPrefix} ` : '';
        this.heroHpBar.update(state.heroHp, state.heroMaxHp, `${hpPfx}${state.heroHp}/${state.heroMaxHp}`);
        this.heroShieldBadge.setVisible(state.heroShield > 0);
        this.heroShieldText.setText(String(state.heroShield));

        // Enemy Sprite, Name, Bars & Shield
        const enemyDef = state.wave.enemyDef;
        let enemySwapped = false;
        if (this.enemySprite.texture.key !== enemyDef.spriteKey) {
            enemySwapped = true;
            // The last enemy's clip would keep painting its own frames over the new art
            this.enemySprite.anims.stop();
            this.enemySprite.setTexture(enemyDef.spriteKey);
            this.enemyLayout = layoutUnitSprite(
                this.enemySprite,
                config.assets.spritesheets[enemyDef.spriteKey],
                config.ui.layout.battle.enemyScale,
                UNIT_FOOT_Y
            );
            if (!prefersReducedMotion()) {
                playEntityAnim(this, this.enemySprite, enemyDef.spriteKey, 'idle');
            }
        }
        if (enemySwapped) {
            this.intentContainer.setY(this.getIntentY());
            this.intentTooltipContainer.setY(this.getIntentY() - 92);
        }
        this.enemyNameText.setText(enemyDef.name);
        this.enemyHpBar.update(
            state.wave.enemyHp,
            state.wave.enemyMaxHp,
            `${hpPfx}${state.wave.enemyHp}/${state.wave.enemyMaxHp}`,
            !enemySwapped
        );
        this.enemyShieldBadge.setVisible(state.wave.enemyShield > 0);
        this.enemyShieldText.setText(String(state.wave.enemyShield));

        // Enemy Intent (icon + value + colorblind-safe short tag + heavy-attack danger glow)
        const intent = state.wave.currentIntent;
        const intentColor =
            intent.type === 'BLOCK'
                ? p.shieldBar
                : intent.type === 'HEAVY_ATTACK'
                  ? p.primaryDark
                  : p.danger;
        const intentTag = config.ui.copy.intentShortTags[intent.type];
        const intentColNum = hexToNumber(intentColor);
        this.intentBg.setFillStyle(intentColNum);
        this.intentHi.setFillStyle(shiftColorNumber(intentColNum, 0.35), 0.72);
        this.intentIcon.setTexture(intent.iconKey);
        fitInBox(this.intentIcon, 48, 48);
        this.intentValueText.setText(`${intent.value} ${intentTag}`);

        if (this.intentPulseTween) {
            this.intentPulseTween.stop();
            this.intentPulseTween = undefined;
            this.intentContainer.setScale(1);
        }
        const isHeavyIntent = intent.type === 'HEAVY_ATTACK';
        this.intentGlow?.setVisible(isHeavyIntent);
        if (isHeavyIntent && !prefersReducedMotion()) {
            this.intentPulseTween = this.tweens.add({
                targets: this.intentContainer,
                scale: 1.07,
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
        this.energyText.setText(energyVal);
        if (this.energyOrbSprites.length === 1 && state.maxEnergy > 4) {
            const active = state.energy > 0;
            this.setEnergyOrb(this.energyOrbSprites[0], active);
        } else {
            this.energyOrbSprites.forEach((orb, idx) => this.setEnergyOrb(orb, idx < state.energy));
        }

        if (state.nextAttackMultiplier > 1) {
            const multText = formatCopy(config.ui.copy.buffActiveBadge, {
                multiplier: state.nextAttackMultiplier
            });
            this.heroBuffBadge.setVisible(true);
            this.heroBuffText.setText(multText);
        } else {
            this.heroBuffBadge.setVisible(false);
        }

        // End Turn Ready Pulse / 2-Step Arming Guard
        const hasPlayableCard = state.hand.some((c) => state.energy >= c.def.cost);
        const canPressEndTurn = !this.isAnimating && state.status === 'PLAYER_TURN';
        const shouldPulse = canPressEndTurn && (!hasPlayableCard || this.endTurnArmed);
        this.endTurnBtn.setEnabled(canPressEndTurn);
        if (this.endTurnPulseTween) {
            this.endTurnPulseTween.stop();
            this.endTurnPulseTween = undefined;
            this.endTurnBtn.container.setScale(1);
        }
        if (this.endTurnArmed && canPressEndTurn) {
            this.endTurnBtn.setLabel(config.ui.copy.endTurnConfirmLabel);
            this.endTurnBtn.setTintColor(p.accent);
        } else {
            this.endTurnBtn.setLabel(config.ui.copy.endTurnButton);
            if (shouldPulse) {
                const readyColor = config.ui.components.endTurnButton.readyBgTint ?? p.success;
                this.endTurnBtn.setTintColor(readyColor);
            } else {
                this.endTurnBtn.clearTintColor();
            }
        }
        if (shouldPulse && !prefersReducedMotion()) {
            this.endTurnPulseTween = this.tweens.add({
                targets: this.endTurnBtn.container,
                scale: 1.05,
                duration: 450,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
        }

        // Just-in-time Turn 1 Coach Hint
        this.updateCoachHint(state.status === 'PLAYER_TURN' && !this.isAnimating, hasPlayableCard);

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

        if (rebuildHand) {
            this.renderHand();
        }
    }

    private setEnergyOrb(orb: GameObjects.Image, active: boolean): void {
        const icons = GameStore.getConfig().ui.icons;
        const hasEmptyArt = icons.energyEmpty !== icons.energy;
        orb.setTexture(active ? icons.energy : icons.energyEmpty);
        fitInBox(orb, 48, 48);
        orb.setAlpha(active || hasEmptyArt ? 1 : 0.28);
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
        const config = GameStore.getConfig();
        const state = this.engine.getState();
        const nextSig = `${this.isAnimating ? 1 : 0}|${state.energy}|${state.nextAttackMultiplier}|${state.hand
            .map((c) => c.uid)
            .join(',')}`;
        if (nextSig === this.lastHandSignature && this.handCardEntries.length === state.hand.length) {
            return;
        }
        this.lastHandSignature = nextSig;

        for (const existing of this.handCardEntries) {
            this.tweens.killTweensOf(existing.container);
        }
        this.handContainer.removeAll(true);
        this.handCardEntries = [];
        this.inspectedHandIndex = null;
        this.activeCardGesture = null;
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
                tagComponent(`card:${cardInstance.def.id}`, entry.container);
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
        const baseY = this.handTopY + Math.round(this.handHeight * 0.44);

        const shouldDealAnim = this.shouldAnimateHandDeal && !prefersReducedMotion();
        this.shouldAnimateHandDeal = false;
        if (shouldDealAnim && state.hand.length > 0 && state.status === 'PLAYER_TURN') {
            AudioManager.playSfx(this, 'sfx_card_draw', { volume: 0.75 });
        }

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
            tagComponent(`card:${cardInstance.def.id}`, entry.container);
            this.handCardEntries.push(entry);
            this.handContainer.add(entry.container);

            if (shouldDealAnim) {
                const targetY = entry.baseY;
                const targetAlpha = entry.container.alpha;
                entry.container.setY(targetY + 46).setAlpha(0);
                this.tweens.add({
                    targets: entry.container,
                    y: targetY,
                    alpha: targetAlpha,
                    delay: idx * 28,
                    duration: 150,
                    ease: 'Back.easeOut'
                });
            }
        });
    }

    private requestExitBattle(): void {
        if (this.isAnimating || this.exitConfirmOverlay) return;
        if (this.pileModalOverlay) {
            this.pileModalOverlay.destroy(true);
            this.pileModalOverlay = undefined;
            AudioManager.playSfx(this, 'sfx_ui_tap');
            return;
        }
        AudioManager.playSfx(this, 'sfx_ui_tap');
        const config = GameStore.getConfig();
        const state = this.engine.getState();
        if (
            state.status === 'PLAYER_TURN' &&
            (state.turn > 1 || state.heroHp < state.heroMaxHp || state.energy < state.maxEnergy)
        ) {
            this.openExitConfirmModal();
            return;
        }
        GameStore.clearBattle();
        if (config.ui.layout.orderBoard.enableOrderBoard) {
            this.scene.start('OrderBoardScene');
        } else {
            this.scene.start('TitleScene');
        }
    }

    private setupHandGestureListeners(): void {
        const onPointerMove = (pointer: Input.Pointer) => {
            const g = this.activeCardGesture;
            if (!g || pointer !== g.pointer || !pointer.isDown || this.isAnimating) return;

            const dx = pointer.x - g.startX;
            const dy = pointer.y - g.startY;
            if (!g.isDragging && Math.hypot(dx, dy) > 16) {
                g.isDragging = true;
                g.holdTimer?.remove(false);
                this.hideCardDetail();
                this.tweens.killTweensOf(g.entry.container);
                const layout = GameStore.getConfig().ui.layout.battle;
                const dragScale = layout.handMode === 'fan' ? layout.fanInspectScale : 1.08;
                g.entry.container
                    .setAlpha(g.entry.targetAlpha)
                    .setDepth(110)
                    .setScale(dragScale);
            }

            if (g.isDragging) {
                g.entry.container.setPosition(g.entry.baseX + dx, g.entry.baseY + dy - 22);
                g.entry.container.setAngle(PhaserMath.Clamp(dx * 0.04, -12, 12));

                if (g.canAfford) {
                    const inPlayZone = pointer.y < this.handTopY + 32 || dy < -95;
                    if (this.lastDropZoneInPlay !== inPlayZone) {
                        this.lastDropZoneInPlay = inPlayZone;
                        const cfg = GameStore.getConfig();
                        const p = cfg.theme.palette;
                        const activeHex = inPlayZone ? p.success : p.accent;
                        const activeCol = hexToNumber(activeHex);
                        this.dropZoneOverlay.setVisible(true);
                        this.dropZoneBg
                            .setFillStyle(activeCol, inPlayZone ? 0.16 : 0.06)
                            .setStrokeStyle(5, activeCol, inPlayZone ? 1 : 0.65);
                        this.dropZoneLabelBg.setStrokeStyle(3, activeCol);
                        this.dropZoneLabelText
                            .setText(inPlayZone ? cfg.ui.copy.dragPlayHint : cfg.ui.copy.dragHoldHint)
                            .setColor(activeHex);
                    }
                }
            }
        };

        const onPointerUp = (pointer: Input.Pointer) => {
            const g = this.activeCardGesture;
            if (!g || pointer !== g.pointer) return;
            if (pointer.wasCanceled) {
                this.cancelCardGesture();
                return;
            }
            this.dropZoneOverlay.setVisible(false);
            this.lastDropZoneInPlay = null;
            this.activeCardGesture = null;
            g.holdTimer?.remove(false);
            this.hideCardDetail();
            // Reading a card must never play it
            if (g.showedDetail && !g.isDragging) {
                this.setInspectedCard(null);
                return;
            }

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

            // Instant 1-tap play for casual cafe UX; inspect mode retains 2-tap touch confirm
            const instantMode = GameStore.getConfig().ui.layout.battle.cardPlayMode === 'instant';
            const isMouseQuickPlay = !pointer.wasTouch;
            if (instantMode || g.wasInspectedOnDown || isMouseQuickPlay) {
                this.handlePlayCard(g.handIndex, g.entry.container);
            }
        };

        const cancelGesture = () => this.cancelCardGesture();

        this.input.on('pointermove', onPointerMove);
        this.input.on('pointerup', onPointerUp);
        this.input.on('gameout', cancelGesture);
        // Leaving the app mid-drag can swallow the release
        this.game.events.on('hidden', cancelGesture);

        // Keyboard parity: Escape -> Exit/Close, 1-4 -> Play card, E -> End Turn
        const onBattleKeyDown = (ev: KeyboardEvent) => {
            if (this.exitConfirmOverlay || this.pileModalOverlay) return;
            if (ev.key === 'Escape') {
                ev.preventDefault();
                this.requestExitBattle();
                return;
            }
            if (this.isAnimating || this.engine.getState().status !== 'PLAYER_TURN') return;
            if (ev.key >= '1' && ev.key <= '4') {
                const idx = Number(ev.key) - 1;
                const entry = this.handCardEntries[idx];
                if (!entry) return;
                if (entry.canAfford) {
                    ev.preventDefault();
                    this.handlePlayCard(entry.handIndex, entry.container);
                } else {
                    AudioManager.playSfx(this, 'sfx_denied');
                }
            } else if ((ev.key === 'e' || ev.key === 'E') && this.endTurnBtn.container.visible) {
                ev.preventDefault();
                this.handleEndTurn();
            }
        };
        this.input.keyboard?.on('keydown', onBattleKeyDown);

        this.events.once('shutdown', () => {
            this.input.off('pointermove', onPointerMove);
            this.input.off('pointerup', onPointerUp);
            this.input.off('gameout', cancelGesture);
            this.game.events.off('hidden', cancelGesture);
            this.input.keyboard?.off('keydown', onBattleKeyDown);
            if (this.tooltipHideTimer) {
                this.tooltipHideTimer.remove(false);
                this.tooltipHideTimer = undefined;
            }
            if (this.endTurnPulseTween) {
                this.endTurnPulseTween.stop();
                this.endTurnPulseTween = undefined;
            }
            if (this.intentPulseTween) {
                this.intentPulseTween.stop();
                this.intentPulseTween = undefined;
            }
            if (this.endTurnArmTimer) {
                this.endTurnArmTimer.remove(false);
                this.endTurnArmTimer = undefined;
            }
            if (this.autoEndTurnTimer) {
                this.autoEndTurnTimer.remove(false);
                this.autoEndTurnTimer = undefined;
            }
            this.endTurnArmed = false;
            this.exitConfirmOverlay = undefined;
            this.pileModalOverlay = undefined;
            this.activeCardGesture = null;
            this.inspectedHandIndex = null;
            this.lastDropZoneInPlay = null;
            this.handCardEntries = [];
            this.ambientMotes = [];
        });
    }

    /** Puts a held card back without playing it. */
    private cancelCardGesture(): void {
        this.dropZoneOverlay.setVisible(false);
        this.lastDropZoneInPlay = null;
        if (!this.activeCardGesture) return;
        this.activeCardGesture.holdTimer?.remove(false);
        this.hideCardDetail();
        this.activeCardGesture = null;
        this.setInspectedCard(null);
    }

    private setInspectedCard(targetIndex: number | null): void {
        this.inspectedHandIndex = targetIndex;
        const config = GameStore.getConfig();
        const layout = config.ui.layout.battle;
        const frameComp = config.ui.components.cardFrame;
        const isFan = layout.handMode === 'fan';

        for (const entry of this.handCardEntries) {
            this.tweens.killTweensOf(entry.container);
            entry.container.setAlpha(entry.targetAlpha);

            if (targetIndex === null) {
                entry.container.setDepth(entry.baseDepth);
                this.tweens.add({
                    targets: entry.container,
                    x: entry.baseX,
                    y: entry.baseY,
                    angle: entry.baseAngle,
                    scale: entry.baseScale,
                    alpha: entry.targetAlpha,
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
                    alpha: entry.targetAlpha,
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
                    alpha: entry.targetAlpha,
                    duration: 130,
                    ease: 'Cubic.easeOut'
                });
            }
        }

        if (this.helperText && !this.isAnimating) {
            const inspectedEntry = this.handCardEntries.find((e) => e.handIndex === targetIndex);
            if (inspectedEntry) {
                const formatted = formatCopy(config.ui.copy.helperCardInspectFormat, {
                    cardName: inspectedEntry.cardName,
                    description: inspectedEntry.cardDesc
                });
                this.helperText.setText(formatted || config.ui.copy.helperCardInspect);
            } else {
                this.updateDefaultHelperText();
            }
        }

        // Update Stage Target Preview Badge when inspecting an affordable card
        if (targetIndex === null || this.isAnimating) {
            this.inspectPreviewBadge.setVisible(false);
        } else {
            const state = this.engine.getState();
            const p = config.theme.palette;
            const cardInst = state.hand[targetIndex];
            if (cardInst && state.energy >= cardInst.def.cost) {
                let previewLabel = this.engine.getCardPreviewLabel(cardInst.def);
                const isAttack = cardInst.def.effects.some((e) => e.type === 'DAMAGE');
                const isDefend = cardInst.def.effects.some((e) => e.type === 'BLOCK');
                const isBuff = cardInst.def.effects.some((e) => e.type === 'BUFF_NEXT_ATTACK_MULTIPLIER');
                let badgeColor = isAttack
                    ? p.cardAttack
                    : isDefend
                      ? p.cardDefend
                      : isBuff
                        ? p.cardBuff
                        : p.cardUtility;
                if (isAttack && state.wave.enemyShield > 0) {
                    const dmgVal = cardInst.def.effects
                        .filter((e) => e.type === 'DAMAGE')
                        .reduce((sum, e) => sum + e.value * state.nextAttackMultiplier, 0);
                    const blocked = Math.min(state.wave.enemyShield, dmgVal);
                    const hpLoss = Math.max(0, dmgVal - blocked);
                    previewLabel =
                        hpLoss === 0
                            ? formatCopy(config.ui.copy.previewBlockedAll, { blocked })
                            : formatCopy(config.ui.copy.previewShieldBreakHp, { blocked, hp: hpLoss });
                    if (hpLoss === 0) {
                        badgeColor = p.shieldBar;
                    }
                }
                const tx = isAttack ? this.enemyBaseX : this.heroBaseX;
                const ty = isAttack ? this.getIntentY() - 62 : this.heroBaseY + this.heroLayout.topY - 88;

                this.inspectPreviewBg.setFillStyle(hexToNumber(badgeColor));
                this.inspectPreviewText.setText(previewLabel);
                this.inspectPreviewBg.setSize(Math.max(108, Math.round(this.inspectPreviewText.width + 28)), 46);
                this.inspectPreviewBadge.setPosition(tx, ty).setVisible(true);
            } else {
                this.inspectPreviewBadge.setVisible(false);
            }
        }
    }

    /** Face for sheets whose art already has a name band, art window and value plate. */
    private addBakedCardFace(
        container: GameObjects.Container,
        card: CardInstance,
        cardW: number,
        cardH: number,
        font: string,
        canAfford: boolean
    ): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        // The medallion for the cost is part of the baked art
        const cost = this.add
            .text(-cardW * 0.335, -cardH * 0.35, String(card.def.cost), {
                fontFamily: font,
                fontSize: `${Math.round(cardW * 0.21)}px`,
                fontStyle: 'bold',
                color: canAfford ? p.accent : p.textMuted,
                stroke: p.ink,
                strokeThickness: 4
            })
            .setOrigin(0.5);
        container.add(cost);

        if (config.ui.layout.battle.showCardNames) {
            const name = this.add
                .text(cardW * 0.13, -cardH * 0.355, card.def.name, {
                    fontFamily: font,
                    fontSize: '22px',
                    fontStyle: 'bold',
                    color: p.textLight,
                    stroke: p.ink,
                    strokeThickness: 5,
                    align: 'center',
                    lineSpacing: -7,
                    wordWrap: { width: cardW * 0.7 }
                })
                .setOrigin(0.5);
            if (name.width > cardW * 0.68) name.setScale((cardW * 0.68) / name.width);
            container.add(name);
        }

        const icon = createEntityDisplay(
            this,
            0,
            0,
            card.def.iconKey,
            cardW * 0.586,
            cardW * 0.586,
            canAfford && !prefersReducedMotion()
        );
        const value = this.add
            .text(0, cardH * 0.338, this.engine.getCardPreviewLabel(card.def), {
                fontFamily: font,
                fontSize: '24px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 5
            })
            .setOrigin(0.5);
        const maxValueW = cardW * 0.8;
        if (value.width > maxValueW) value.setScale(maxValueW / value.width);
        container.add([icon, value]);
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

        const container = this.add.container(0, 0);
        const cardShadow = this.add.rectangle(4, 6, cardW, cardH, hexToNumber(inkHex), 0.35);
        container.add(cardShadow);

        const sheetFrameIdx =
            cardInstance.def.frameIndex ??
            (isBuffCard ? cardSheet.categoryFrames.BUFF : cardSheet.categoryFrames[cardInstance.def.category]);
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

        const usesBakedFace =
            isPortraitFan &&
            hasSheetFrame &&
            cardSheet.bakedLayout &&
            !isGeneratedTexture(this, cardSheet.textureKey);
        if (usesBakedFace) {
            this.addBakedCardFace(container, cardInstance, cardW, cardH, font, canAfford);
        } else if (isPortraitFan) {
            const halfW = cardW / 2;
            const halfH = cardH / 2;
            const simpleFace = config.ui.layout.battle.simpleCardFaces;

            if (simpleFace) {
                // 3-Second Rule Card Face: Big exposed Energy Orb + Oversized Icon + Bold Stat Pill
                const orbX = -halfW + 28;
                const orbY = -halfH + 28;
                const costBox = this.add
                    .rectangle(orbX, orbY, 42, 42, hexToNumber(canAfford ? p.energyOrb : p.bgDark))
                    .setStrokeStyle(4, hexToNumber(inkHex));
                const costTxt = this.add
                    .text(orbX, orbY, String(cardInstance.def.cost), {
                        fontFamily: font,
                        fontSize: '22px',
                        fontStyle: 'bold',
                        color: canAfford ? p.ink : p.danger
                    })
                    .setOrigin(0.5);
                container.add([costBox, costTxt]);

                const iconY = -12;
                const iconBox = this.add
                    .rectangle(0, iconY, 102, 102, hexToNumber(p.panelBg), 0.88)
                    .setStrokeStyle(4, hexToNumber(inkHex));
                const iconTrim = this.add.rectangle(0, iconY + 47, 94, 7, hexToNumber(stripeHex));
                const iconImg = this.add
                    .image(0, iconY - 3, cardInstance.def.iconKey)
                    .setDisplaySize(80, 80);
                container.add([iconBox, iconTrim, iconImg]);

                const pillY = 66;
                const previewLabel = this.engine.getCardPreviewLabel(cardInstance.def);
                const pillBg = this.add
                    .rectangle(0, pillY, cardW - 22, 44, hexToNumber(stripeHex))
                    .setStrokeStyle(4, hexToNumber(inkHex));
                const pillTxt = this.add
                    .text(0, pillY, previewLabel, {
                        fontFamily: font,
                        fontSize: '18px',
                        fontStyle: 'bold',
                        color: p.textLight,
                        stroke: p.ink,
                        strokeThickness: 4
                    })
                    .setOrigin(0.5);
                container.add([pillBg, pillTxt]);
            } else {
                // 1. Top-Left Energy Cost Orb (Always exposed in overlapping fan)
                const orbX = -halfW + 24;
                const orbY = -halfH + 24;
                const costBox = this.add
                    .rectangle(orbX, orbY, 34, 34, hexToNumber(canAfford ? p.energyOrb : p.bgDark))
                    .setStrokeStyle(3, hexToNumber(inkHex));
                const costTxt = this.add
                    .text(orbX, orbY, String(cardInstance.def.cost), {
                        fontFamily: font,
                        fontSize: '19px',
                        fontStyle: 'bold',
                        color: canAfford ? p.ink : p.danger
                    })
                    .setOrigin(0.5);
                container.add([costBox, costTxt]);

                // 2. Top Card Name Header (Always visible along top edge)
                const nameTxt = this.add
                    .text(17, -halfH + 25, cardInstance.def.name, {
                        fontFamily: font,
                        fontSize: '14px',
                        fontStyle: 'bold',
                        color: p.textLight,
                        stroke: p.ink,
                        strokeThickness: 4,
                        align: 'center',
                        wordWrap: { width: cardW - 58, useAdvancedWrap: true }
                    })
                    .setOrigin(0.5);
                container.add(nameTxt);

                // 3. Large Icon-First Focal Pedestal (Instant < 0.5s scannability; details via tap-to-inspect)
                const iconY = -10;
                const iconBox = this.add
                    .rectangle(0, iconY, 88, 88, hexToNumber(p.panelBg), 0.78)
                    .setStrokeStyle(3, hexToNumber(inkHex));
                const iconTrim = this.add.rectangle(0, iconY + 41, 82, 6, hexToNumber(stripeHex));
                const iconImg = this.add
                    .image(0, iconY - 2, cardInstance.def.iconKey)
                    .setDisplaySize(68, 68);
                container.add([iconBox, iconTrim, iconImg]);

                // 4. Bold Action Value Pill (Icon-Over-Text hierarchy, zero cramped paragraph)
                const pillY = 64;
                const previewLabel = this.engine.getCardPreviewLabel(cardInstance.def);
                const pillBg = this.add
                    .rectangle(0, pillY, cardW - 26, 38, hexToNumber(stripeHex))
                    .setStrokeStyle(3, hexToNumber(inkHex));
                const pillTxt = this.add
                    .text(0, pillY, previewLabel, {
                        fontFamily: font,
                        fontSize: '16px',
                        fontStyle: 'bold',
                        color: p.textLight,
                        stroke: p.ink,
                        strokeThickness: 4
                    })
                    .setOrigin(0.5);
                container.add([pillBg, pillTxt]);
            }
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
                    fontFamily: resolveBodyFontFamily(config),
                    fontSize: '14px',
                    color: p.textMuted,
                    align: 'center',
                    wordWrap: { width: pillW + 4 }
                })
                .setOrigin(0.5);
            container.add(descTxt);
        }

        const targetAlpha = canAfford
            ? 1
            : Math.min(0.7, Math.max(0.35, frameComp.states.disabledAlpha));
        const finalY = canAfford ? cy : cy + 12;

        // Keep multi-layer Container directly: zero RenderTexture FBO churn,
        // no clipping/offset bugs, and razor-sharp rendering at any hover/inspect scale.
        container
            .setPosition(cx, finalY)
            .setAngle(baseAngle)
            .setDepth(baseDepth)
            .setAlpha(targetAlpha)
            .setSize(cardW, cardH)
            .setInteractive({ useHandCursor: canAfford });

        const entry: FanCardEntry = {
            container,
            handIndex,
            cardName: cardInstance.def.name,
            cardDesc: cardInstance.def.description,
            baseX: cx,
            baseY: finalY,
            baseAngle,
            baseDepth,
            baseScale: frameComp.states.idleScale,
            targetAlpha,
            canAfford
        };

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
            if (this.activeCardGesture) {
                // A second finger waits; a gesture whose own finger is long gone must not lock the hand
                if (this.activeCardGesture.pointer !== pointer && this.activeCardGesture.pointer.isDown) return;
                this.cancelCardGesture();
            }

            const wasInspected = this.inspectedHandIndex === handIndex;
            this.activeCardGesture = {
                pointer,
                handIndex,
                entry,
                startX: pointer.x,
                startY: pointer.y,
                wasInspectedOnDown: wasInspected,
                isDragging: false,
                canAfford
            };
            const gesture = this.activeCardGesture;
            gesture.holdTimer = this.time.delayedCall(
                GameStore.getConfig().ui.layout.battle.cardHoldMs,
                () => {
                    if (this.activeCardGesture !== gesture || gesture.isDragging || this.isAnimating) return;
                    gesture.showedDetail = true;
                    triggerHaptic(GameStore.getConfig(), 8);
                    this.showCardDetail(cardInstance);
                }
            );

            if (!canAfford) {
                AudioManager.playSfx(this, 'sfx_denied');
                if (!prefersReducedMotion()) {
                    this.tweens.killTweensOf(entry.container);
                    entry.container.setPosition(entry.baseX, entry.baseY).setAlpha(entry.targetAlpha);
                    this.tweens.add({
                        targets: entry.container,
                        x: entry.baseX + 6,
                        duration: 42,
                        yoyo: true,
                        repeat: 2,
                        onComplete: () => {
                            if (entry.container.scene) {
                                entry.container.setPosition(entry.baseX, entry.baseY);
                            }
                        }
                    });
                }
                return;
            }

            if (!wasInspected) {
                AudioManager.playSfx(this, 'sfx_card_select');
                this.setInspectedCard(handIndex);
            }
        });

        return entry;
    }

    private showCardDetail(card: CardInstance): void {
        this.hideCardDetail();
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const w = config.render.logicalWidth;
        const y = this.stripTopY - 128;
        const isBuff = card.def.effects.some((e) => e.type === 'BUFF_NEXT_ATTACK_MULTIPLIER');
        const panel = this.add.container(w / 2, y).setDepth(40);
        panel.add([
            createPanel(this, 0, 0, 660, 200, config.ui.components.panel),
            this.add.rectangle(-240, 0, 124, 124, hexToNumber(this.getCardAccentHex(card.def.category, isBuff))).setStrokeStyle(4, hexToNumber(p.ink)),
            createEntityDisplay(this, -240, 0, card.def.iconKey, 96, 96, !prefersReducedMotion()),
            this.add
                .text(-160, -58, card.def.name, {
                    fontFamily: resolveFontFamily(config),
                    fontSize: '30px',
                    fontStyle: 'bold',
                    color: p.primaryDark
                })
                .setOrigin(0, 0.5),
            this.add
                .text(-160, -30, card.def.description, {
                    fontFamily: resolveBodyFontFamily(config),
                    fontSize: '24px',
                    fontStyle: 'bold',
                    color: p.textPrimary,
                    lineSpacing: 2,
                    wordWrap: { width: 460 }
                })
                .setOrigin(0, 0)
        ]);
        this.cardDetail = panel;
    }

    private hideCardDetail(): void {
        this.cardDetail?.destroy(true);
        this.cardDetail = undefined;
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
        this.tooltipHideTimer = this.time.delayedCall(3200, () => {
            this.intentTooltipContainer.setVisible(false);
        });
    }

    private openExitConfirmModal(): void {
        if (this.exitConfirmOverlay) return;
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;
        const font = resolveFontFamily(config);

        const overlay = this.add.container(0, 0).setDepth(60);
        const dim = this.add
            .rectangle(w / 2, h / 2, w, h, hexToNumber(p.bgDark), 0.82)
            .setInteractive();
        const box = createPanel(this, w / 2, h / 2, 560, 340, config.ui.components.panel);

        const titleTxt = this.add
            .text(w / 2, h / 2 - 96, config.ui.copy.exitConfirmTitle, {
                fontFamily: font,
                fontSize: '24px',
                fontStyle: 'bold',
                color: p.primaryDark,
                align: 'center',
                wordWrap: { width: 500 }
            })
            .setOrigin(0.5);

        const bodyTxt = this.add
            .text(w / 2, h / 2 - 26, config.ui.copy.exitConfirmBody, {
                fontFamily: resolveBodyFontFamily(config),
                fontSize: '18px',
                color: p.textPrimary,
                align: 'center',
                wordWrap: { width: 480 }
            })
            .setOrigin(0.5);

        const onShutdown = () => {
            this.input.keyboard?.off('keydown', onModalKey);
        };

        const closeModal = () => {
            this.input.keyboard?.off('keydown', onModalKey);
            this.events.off('shutdown', onShutdown);
            overlay.destroy(true);
            this.exitConfirmOverlay = undefined;
            this.scheduleAutoEndTurnIfNeeded();
        };

        const confirmExit = () => {
            AudioManager.playSfx(this, 'sfx_ui_tap');
            if (this.autoEndTurnTimer) {
                this.autoEndTurnTimer.remove(false);
                this.autoEndTurnTimer = undefined;
            }
            this.disarmEndTurn();
            this.input.keyboard?.off('keydown', onModalKey);
            this.events.off('shutdown', onShutdown);
            overlay.destroy(true);
            this.exitConfirmOverlay = undefined;
            GameStore.clearBattle();
            if (config.ui.layout.orderBoard.enableOrderBoard) {
                this.scene.start('OrderBoardScene');
            } else {
                this.scene.start('TitleScene');
            }
        };

        const onModalKey = (ev: KeyboardEvent) => {
            if (ev.key === 'Escape') {
                AudioManager.playSfx(this, 'sfx_ui_tap');
                closeModal();
            } else if (ev.key === 'Enter') {
                confirmExit();
            }
        };
        this.input.keyboard?.on('keydown', onModalKey);
        this.events.once('shutdown', onShutdown);

        const cancelBtn = createNineSliceButton({
            scene: this,
            x: w / 2 - 128,
            y: h / 2 + 86,
            width: 224,
            height: 76,
            component: config.ui.components.secondaryButton,
            label: config.ui.copy.exitConfirmNo,
            fontFamily: font,
            fontSize: Math.max(15, config.ui.components.secondaryButton.fontSize - 1),
            onClick: () => {
                AudioManager.playSfx(this, 'sfx_ui_tap');
                closeModal();
            }
        });

        const confirmBtn = createNineSliceButton({
            scene: this,
            x: w / 2 + 128,
            y: h / 2 + 86,
            width: 224,
            height: 76,
            component: config.ui.components.primaryButton,
            label: config.ui.copy.exitConfirmYes,
            fontFamily: font,
            fontSize: Math.max(15, config.ui.components.primaryButton.fontSize - 6),
            onClick: confirmExit
        });
        confirmBtn.setTintColor(p.danger);
        confirmBtn.labelText.setColor(p.textLight);

        overlay.add([dim, box, titleTxt, bodyTxt, cancelBtn.container, confirmBtn.container]);
        this.exitConfirmOverlay = overlay;
    }

    private openPileModal(kind: 'draw' | 'discard'): void {
        if (this.pileModalOverlay || this.exitConfirmOverlay) return;
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;
        const font = resolveFontFamily(config);
        const state = this.engine.getState();
        const pile = kind === 'draw' ? state.drawPile : state.discardPile;
        const titleStr = kind === 'draw' ? config.ui.copy.deckModalTitle : config.ui.copy.discardModalTitle;

        const counts = new Map<string, { name: string; cost: number; count: number; iconKey: string }>();
        for (const inst of pile) {
            const existing = counts.get(inst.def.id);
            if (existing) {
                existing.count += 1;
            } else {
                counts.set(inst.def.id, {
                    name: inst.def.name,
                    cost: inst.def.cost,
                    count: 1,
                    iconKey: inst.def.iconKey
                });
            }
        }
        const entries = [...counts.values()].sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));

        const overlay = this.add.container(0, 0).setDepth(58);
        const onPileKey = (ev: KeyboardEvent) => {
            if (ev.key === 'Escape') {
                AudioManager.playSfx(this, 'sfx_ui_tap');
                closeModal();
            }
        };
        const onPileShutdown = () => {
            this.input.keyboard?.off('keydown', onPileKey);
        };
        const closeModal = () => {
            this.input.keyboard?.off('keydown', onPileKey);
            this.events.off('shutdown', onPileShutdown);
            overlay.destroy(true);
            this.pileModalOverlay = undefined;
            this.scheduleAutoEndTurnIfNeeded();
        };
        this.input.keyboard?.on('keydown', onPileKey);
        this.events.once('shutdown', onPileShutdown);

        const dim = this.add
            .rectangle(w / 2, h / 2, w, h, hexToNumber(p.bgDark), 0.78)
            .setInteractive();
        onTap(dim, closeModal);

        const modalH = Math.max(240, Math.min(620, 148 + entries.length * 64));
        const box = createPanel(this, w / 2, h / 2, 580, modalH, config.ui.components.panel);
        box.setInteractive();

        const headerTxt = this.add
            .text(w / 2, h / 2 - modalH / 2 + 48, `${titleStr} (${pile.length})`, {
                fontFamily: font,
                fontSize: '22px',
                fontStyle: 'bold',
                color: p.primaryDark
            })
            .setOrigin(0.5);

        overlay.add([dim, box, headerTxt]);

        if (entries.length === 0) {
            const emptyTxt = this.add
                .text(w / 2, h / 2, config.ui.copy.emptyPileText, {
                    fontFamily: font,
                    fontSize: '18px',
                    color: p.textMuted
                })
                .setOrigin(0.5);
            overlay.add(emptyTxt);
        } else {
            let rowY = h / 2 - modalH / 2 + 114;
            for (const item of entries.slice(0, 7)) {
                const rowBg = this.add
                    .rectangle(w / 2, rowY, 504, 52, hexToNumber(p.secondary), 0.85)
                    .setStrokeStyle(2, hexToNumber(p.ink));
                const icon = this.add.image(w / 2 - 220, rowY, item.iconKey).setDisplaySize(36, 36);
                const label = this.add
                    .text(w / 2 - 186, rowY, `${item.name}`, {
                        fontFamily: resolveBodyFontFamily(config),
                        fontSize: '17px',
                        fontStyle: 'bold',
                        color: p.textPrimary
                    })
                    .setOrigin(0, 0.5);
                const badge = this.add
                    .text(w / 2 + 232, rowY, `${item.count}x`, {
                        fontFamily: font,
                        fontSize: '18px',
                        fontStyle: 'bold',
                        color: p.primaryDark
                    })
                    .setOrigin(1, 0.5);
                overlay.add([rowBg, icon, label, badge]);
                rowY += 60;
            }
        }

        const closeBtn = createNineSliceButton({
            scene: this,
            x: w / 2 + 236,
            y: h / 2 - modalH / 2 + 48,
            width: 56,
            height: 48,
            component: config.ui.components.hudButton,
            label: 'X',
            fontFamily: font,
            fontSize: 18,
            onClick: () => {
                AudioManager.playSfx(this, 'sfx_ui_tap');
                closeModal();
            }
        });
        overlay.add(closeBtn.container);
        this.pileModalOverlay = overlay;
    }

    private showTurnBanner(text: string, bgHex: string): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const w = config.render.logicalWidth;
        const font = resolveFontFamily(config);
        const y = this.stageTopY + 54;

        const banner = this.add.container(w / 2, y).setDepth(35).setAlpha(0);
        const bg = this.add
            .rectangle(0, 0, 520, 68, hexToNumber(bgHex))
            .setStrokeStyle(4, hexToNumber(p.ink));
        const txt = this.add
            .text(0, 0, text, {
                fontFamily: font,
                fontSize: '28px',
                fontStyle: 'bold',
                color: pickReadableTextColor(bgHex, p.textLight, p.ink)
            })
            .setOrigin(0.5);
        banner.add([bg, txt]);

        this.tweens.add({
            targets: banner,
            alpha: 1,
            y: prefersReducedMotion() ? y : y + 6,
            duration: 120,
            hold: 360,
            yoyo: true,
            onComplete: () => banner.destroy()
        });
    }

    private spawnFloatingText(x: number, y: number, text: string, colorHex: string, scaleBoost = 1): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const reducedMotion = prefersReducedMotion();

        const floatTxt = this.add
            .text(x, y, text, {
                fontFamily: font,
                fontSize: `${Math.round(34 * scaleBoost)}px`,
                fontStyle: 'bold',
                color: colorHex,
                stroke: p.ink,
                strokeThickness: 8
            })
            .setOrigin(0.5);
        this.fxLayer.add(floatTxt);

        if (reducedMotion) {
            this.tweens.add({
                targets: floatTxt,
                y: y - 24,
                alpha: 0,
                duration: 580,
                ease: 'Quad.easeOut',
                onComplete: () => floatTxt.destroy()
            });
            return;
        }

        floatTxt.setScale(0.68);
        this.tweens.add({
            targets: floatTxt,
            scale: 1.22,
            duration: 90,
            ease: 'Back.easeOut',
            onComplete: () => {
                if (!floatTxt.scene) return;
                this.tweens.add({
                    targets: floatTxt,
                    y: y - 78,
                    scale: 1.0,
                    alpha: 0,
                    duration: 640,
                    ease: 'Cubic.easeOut',
                    onComplete: () => floatTxt.destroy()
                });
            }
        });
    }

    private spawnPixelParticles(
        x: number,
        y: number,
        colorHex: string,
        count = 6,
        preferredTex = 'fx_pixel_particle'
    ): void {
        if (prefersReducedMotion()) return;
        const texKey = this.textures.exists(preferredTex) ? preferredTex : 'fx_pixel_particle';
        const tint = hexToNumber(colorHex);
        for (let i = 0; i < count; i++) {
            const angle = ((Math.PI * 2) / count) * i + Math.random() * 0.35;
            const dist = 38 + Math.random() * 48;
            const part = this.add.image(x, y, texKey).setTint(tint).setScale(1.5);
            this.fxLayer.add(part);

            this.tweens.add({
                targets: part,
                x: x + Math.cos(angle) * dist,
                y: y + Math.sin(angle) * dist,
                alpha: 0,
                scale: 0.45,
                duration: 380,
                ease: 'Quad.easeOut',
                onComplete: () => part.destroy()
            });
        }
    }

    private spawnCardPlayTrail(
        fromX: number,
        fromY: number,
        toX: number,
        toY: number,
        colorHex: string
    ): void {
        if (prefersReducedMotion()) return;
        const texKey = this.textures.exists('fx_spark') ? 'fx_spark' : 'fx_pixel_particle';
        const tint = hexToNumber(colorHex);
        for (let i = 0; i < 4; i++) {
            const t = (i + 1) / 5;
            const mx = PhaserMath.Linear(fromX, toX, t) + (Math.random() - 0.5) * 18;
            const my = PhaserMath.Linear(fromY, toY, t) - Math.sin(t * Math.PI) * 32;
            const mote = this.add.image(mx, my, texKey).setTint(tint).setScale(1.25).setAlpha(0);
            this.fxLayer.add(mote);
            this.tweens.add({
                targets: mote,
                alpha: 0.9,
                scale: 0.5,
                delay: i * 18,
                duration: 180,
                yoyo: true,
                ease: 'Quad.easeOut',
                onComplete: () => mote.destroy()
            });
        }
    }

    private spawnSlashVfx(
        x: number,
        y: number,
        colorHex: string,
        isHeavy: boolean,
        facingRight: boolean,
        vfxKey?: string
    ): void {
        if (prefersReducedMotion()) return;
        const config = GameStore.getConfig();
        const vfx = config.ui.vfx;
        const flipX = !facingRight;
        if (playVfxSheet(this, this.fxLayer, config, vfxKey ?? vfx.slash, x, y, { flipX, scale: isHeavy ? 1.25 : 1 })) {
            playVfxSheet(this, this.fxLayer, config, vfx.impact, x, y, { scale: isHeavy ? 0.9 : 0.8 });
            if (isHeavy) playVfxSheet(this, this.fxLayer, config, vfx.heavy, x, y + UNIT_FOOT_Y - 90, { scale: 1.15 });
            return;
        }
        const tint = hexToNumber(colorHex);

        if (this.textures.exists('fx_slash')) {
            const slash = this.add
                .image(x, y - 6, 'fx_slash')
                .setTint(tint)
                .setFlipX(!facingRight)
                .setAngle(facingRight ? -24 : 24)
                .setScale(isHeavy ? 2.4 : 1.85)
                .setAlpha(0.95);
            this.fxLayer.add(slash);
            this.tweens.add({
                targets: slash,
                angle: facingRight ? 28 : -28,
                scale: isHeavy ? 2.85 : 2.2,
                alpha: 0,
                duration: isHeavy ? 220 : 175,
                ease: 'Cubic.easeOut',
                onComplete: () => slash.destroy()
            });
        }

        if (this.textures.exists('fx_ring')) {
            const ring = this.add
                .image(x, y, 'fx_ring')
                .setTint(tint)
                .setScale(0.75)
                .setAlpha(0.85);
            this.fxLayer.add(ring);
            this.tweens.add({
                targets: ring,
                scale: isHeavy ? 3.4 : 2.5,
                alpha: 0,
                duration: isHeavy ? 260 : 210,
                ease: 'Cubic.easeOut',
                onComplete: () => ring.destroy()
            });
        }
    }

    private spawnShieldVfx(x: number, y: number, colorHex: string): void {
        if (prefersReducedMotion()) return;
        const config = GameStore.getConfig();
        if (playVfxSheet(this, this.fxLayer, config, config.ui.vfx.shield, x, y, { scale: 1.15 })) return;
        const tint = hexToNumber(colorHex);
        if (this.textures.exists('fx_shield')) {
            const emblem = this.add.image(x, y - 10, 'fx_shield').setTint(tint).setScale(2.0).setAlpha(0.95);
            this.fxLayer.add(emblem);
            this.tweens.add({
                targets: emblem,
                y: y - 34,
                scale: 2.8,
                alpha: 0,
                duration: 290,
                ease: 'Cubic.easeOut',
                onComplete: () => emblem.destroy()
            });
        }
        if (this.textures.exists('fx_ring')) {
            const ring = this.add.image(x, y, 'fx_ring').setTint(tint).setScale(1.1).setAlpha(0.8);
            this.fxLayer.add(ring);
            this.tweens.add({
                targets: ring,
                scale: 3.1,
                alpha: 0,
                duration: 280,
                ease: 'Cubic.easeOut',
                onComplete: () => ring.destroy()
            });
        }
        this.spawnPixelParticles(x, y, colorHex, 7, 'fx_spark');
    }

    private spawnHealVfx(x: number, y: number, colorHex: string): void {
        if (prefersReducedMotion()) return;
        const config = GameStore.getConfig();
        if (playVfxSheet(this, this.fxLayer, config, config.ui.vfx.heal, x, y, { scale: 1.15 })) return;
        const tint = hexToNumber(colorHex);
        const plusKey = this.textures.exists('fx_plus') ? 'fx_plus' : 'fx_pixel_particle';
        for (let i = 0; i < 6; i++) {
            const px = x + (i - 2.5) * 24;
            const py = y + 26 + (i % 2) * 14;
            const plus = this.add.image(px, py, plusKey).setTint(tint).setScale(1.5).setAlpha(0.95);
            this.fxLayer.add(plus);
            this.tweens.add({
                targets: plus,
                y: py - 74 - (i % 3) * 14,
                alpha: 0,
                scale: 0.9,
                delay: i * 28,
                duration: 460,
                ease: 'Cubic.easeOut',
                onComplete: () => plus.destroy()
            });
        }
        if (this.textures.exists('fx_glow')) {
            const glow = this.add.image(x, y, 'fx_glow').setTint(tint).setDisplaySize(190, 190).setAlpha(0.5);
            this.fxLayer.add(glow);
            this.tweens.add({
                targets: glow,
                scaleX: glow.scaleX * 1.25,
                scaleY: glow.scaleY * 1.25,
                alpha: 0,
                duration: 360,
                ease: 'Quad.easeOut',
                onComplete: () => glow.destroy()
            });
        }
    }

    private spawnBuffVfx(x: number, y: number, colorHex: string): void {
        if (prefersReducedMotion()) return;
        const config = GameStore.getConfig();
        if (playVfxSheet(this, this.fxLayer, config, config.ui.vfx.buff, x, y, { scale: 1.15 })) return;
        const tint = hexToNumber(colorHex);
        if (this.textures.exists('fx_ring')) {
            const ring = this.add.image(x, y, 'fx_ring').setTint(tint).setScale(0.9).setAlpha(0.9);
            this.fxLayer.add(ring);
            this.tweens.add({
                targets: ring,
                scale: 3.3,
                alpha: 0,
                duration: 300,
                ease: 'Cubic.easeOut',
                onComplete: () => ring.destroy()
            });
        }
        this.spawnPixelParticles(x, y - 12, colorHex, 9, 'fx_star');
    }

    private handlePlayCard(
        handIndex: number,
        cardContainer: GameObjects.Container
    ): void {
        if (this.isAnimating) return;

        const outcome = this.engine.playCard(handIndex);
        if (!outcome) return;

        if (this.autoEndTurnTimer) {
            this.autoEndTurnTimer.remove(false);
            this.autoEndTurnTimer = undefined;
        }
        this.activeCardGesture = null;
        this.disarmEndTurn();
        BattleScene.coachCardDone = true;
        this.coachBanner?.setVisible(false);
        this.inspectPreviewBadge.setVisible(false);
        this.isAnimating = true;
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const juice = config.rules.juice;
        const reducedMotion = prefersReducedMotion();

        const hasAttack = outcome.damageDealt > 0;
        const hasBlock = outcome.shieldGained > 0;
        const hasHeal = outcome.healedAmount > 0 || outcome.card.def.effects.some((e) => e.type === 'HEAL');
        const hasBuff = outcome.multiplierApplied !== null;
        const enemyDef = this.engine.getState().wave.enemyDef;

        const customCardSfx = outcome.card.def.sfxKey;
        AudioManager.playSfx(this, customCardSfx || 'sfx_card_play');
        triggerHaptic(config, 10);

        // Quick card-play telegraph arc + pixel spark trail toward target
        const targetX = hasAttack ? this.enemyBaseX : this.heroBaseX;
        const targetY = hasAttack ? this.enemyBaseY : this.heroBaseY;
        const trailHex = this.getCardAccentHex(outcome.card.def.category, hasBuff);
        this.spawnCardPlayTrail(cardContainer.x, cardContainer.y, targetX, targetY, trailHex);

        this.tweens.killTweensOf(cardContainer);
        this.tweens.add({
            targets: cardContainer,
            x: reducedMotion ? cardContainer.x : PhaserMath.Linear(cardContainer.x, targetX, 0.35),
            y: reducedMotion ? cardContainer.y - 16 : PhaserMath.Linear(cardContainer.y, targetY, 0.35) - 24,
            scale: 0.72,
            alpha: 0,
            duration: juice.cardPlayAnimMs,
            ease: 'Quad.easeOut'
        });

        if (hasAttack) {
            const fullyBlocked = outcome.blockedByEnemyShield > 0 && outcome.hpDamageDealt === 0;
            const isHeavyHit = outcome.wasCrit || outcome.damageDealt >= juice.heavyDamageThreshold;
            const playHitSfx = () => {
                if (outcome.blockedByEnemyShield > 0) {
                    AudioManager.playSfx(this, enemyDef.blockSfxKey || 'sfx_block');
                }
                if (fullyBlocked) return;
                AudioManager.playSfx(
                    this,
                    customCardSfx || (isHeavyHit ? 'sfx_heavy_hit' : 'sfx_hit'),
                    { intensity: isHeavyHit ? 1 : Math.min(0.85, Math.max(0.35, outcome.hpDamageDealt / 10)) }
                );
            };
            const floatLabel = outcome.wasCrit
                ? formatCopy(config.ui.copy.floatCritFormat, { value: outcome.hpDamageDealt })
                : formatCopy(config.ui.copy.floatDamageFormat, { value: outcome.hpDamageDealt });
            this.playAttackImpactSequence({
                attackerContainer: this.heroContainer,
                attackerSprite: this.heroSprite,
                attackerKey: config.hero.spriteKey,
                attackerBaseX: this.heroBaseX,
                lungeDeltaX: 54,
                lungeDurationMs: 85,
                defenderContainer: this.enemyContainer,
                defenderSprite: this.enemySprite,
                defenderKey: enemyDef.spriteKey,
                defenderBaseX: this.enemyBaseX,
                knockbackDeltaX: fullyBlocked ? Math.round(juice.knockbackPx * 0.45) : juice.knockbackPx,
                returnDurationMs: 135,
                shakeBoost: isHeavyHit ? 1.4 : 1,
                heavy: isHeavyHit,
                finishing: outcome.waveCleared || outcome.victory,
                onImpact: () => {
                    playHitSfx();
                    triggerHaptic(config, outcome.wasCrit ? [16, 18, 24] : 16);
                    this.refreshAllUI(false);
                    if (fullyBlocked) {
                        this.spawnShieldVfx(this.enemyBaseX, this.enemyBaseY, p.shieldBar);
                        this.spawnFloatingText(
                            this.enemyLaneX,
                            this.enemyBaseY - 36,
                            config.ui.copy.floatBlockedText,
                            p.shieldBar
                        );
                    } else {
                        if (outcome.blockedByEnemyShield > 0) {
                            this.spawnShieldVfx(this.enemyBaseX, this.enemyBaseY, p.shieldBar);
                            this.spawnFloatingText(
                                this.enemyLaneX,
                                this.enemyBaseY - 78,
                                config.ui.copy.floatBlockedText,
                                p.shieldBar,
                                0.88
                            );
                        }
                        this.spawnSlashVfx(
                            this.enemyBaseX,
                            this.enemyBaseY,
                            outcome.wasCrit ? p.accent : p.textLight,
                            isHeavyHit,
                            true,
                            outcome.card.def.vfxKey
                        );
                        this.spawnPixelParticles(
                            this.enemyBaseX,
                            this.enemyBaseY,
                            outcome.wasCrit ? p.accent : p.hpBarEnemy,
                            isHeavyHit ? 10 : 7,
                            outcome.wasCrit ? 'fx_star' : 'fx_spark'
                        );
                        this.spawnFloatingText(
                            this.enemyLaneX,
                            this.enemyBaseY - 36,
                            floatLabel,
                            outcome.wasCrit ? p.accent : p.hpBarEnemy,
                            outcome.wasCrit ? 1.24 : 1.04
                        );
                    }
                },
                onDone: () => this.resolvePostCardEffects(outcome)
            });
            return;
        }

        const supportPose = hasBlock ? 'guard' : hasHeal ? 'cast' : hasBuff ? 'cheer' : null;
        if (supportPose && !reducedMotion) {
            playEntityAnim(this, this.heroSprite, config.hero.spriteKey, supportPose);
        }

        if (hasBlock) {
            AudioManager.playSfx(this, customCardSfx || 'sfx_block');
            this.spawnFloatingText(
                this.heroLaneX,
                this.heroBaseY - 36,
                formatCopy(config.ui.copy.floatBlockFormat, { value: outcome.shieldGained }),
                p.shieldBar
            );
            this.spawnShieldVfx(this.heroBaseX, this.heroBaseY, p.shieldBar);
        }

        if (hasBuff && outcome.multiplierApplied) {
            AudioManager.playSfx(this, customCardSfx || 'sfx_buff');
            this.spawnFloatingText(
                this.heroLaneX,
                this.heroBaseY - 54,
                formatCopy(config.ui.copy.buffActiveBadge, { multiplier: outcome.multiplierApplied }),
                p.accent,
                1.12
            );
            this.spawnBuffVfx(this.heroBaseX, this.heroBaseY, p.accent);
        }

        if (hasHeal) {
            AudioManager.playSfx(this, customCardSfx || 'sfx_heal');
            const healDef = outcome.card.def.effects.find((e) => e.type === 'HEAL')?.value ?? outcome.healedAmount;
            this.spawnFloatingText(
                this.heroLaneX,
                this.heroBaseY - 36,
                formatCopy(config.ui.copy.floatHealFormat, { value: healDef }),
                p.success
            );
            this.spawnHealVfx(this.heroBaseX, this.heroBaseY, p.success);
        }

        this.time.delayedCall(Math.max(110, juice.cardPlayAnimMs), () => {
            if (!this.scene.isActive()) return;
            this.resolvePostCardEffects(outcome);
        });
    }

    private scheduleAutoEndTurnIfNeeded(): void {
        const cfg = GameStore.getConfig();
        const st = this.engine.getState();
        const hasPlayable = st.hand.some((c) => st.energy >= c.def.cost);
        if (
            !cfg.ui.layout.battle.autoEndTurn ||
            st.status !== 'PLAYER_TURN' ||
            hasPlayable ||
            this.isAnimating ||
            this.isModalOpen()
        ) {
            return;
        }
        if (this.autoEndTurnTimer) {
            this.autoEndTurnTimer.remove(false);
        }
        this.autoEndTurnTimer = this.time.delayedCall(cfg.ui.layout.battle.autoEndTurnDelayMs, () => {
            this.autoEndTurnTimer = undefined;
            if (
                !this.scene.isActive() ||
                this.isModalOpen() ||
                this.isAnimating ||
                this.engine.getState().status !== 'PLAYER_TURN'
            ) {
                return;
            }
            this.triggerEnemyTurnNow();
        });
    }

    private resolvePostCardEffects(outcome: { waveCleared: boolean; victory: boolean }): void {
        if (outcome.victory) {
            this.refreshAllUI(false);
            this.handleVictoryPayoff();
            return;
        }

        if (outcome.waveCleared) {
            this.refreshAllUI(false);
            this.handleWaveTransition();
            return;
        }

        this.isAnimating = false;
        this.refreshAllUI(true);
        this.awaitPlayer();
    }

    private handleWaveTransition(): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;

        AudioManager.playSfx(this, 'sfx_wave_clear');
        this.showTurnBanner(config.ui.copy.waveClearBanner, p.success);
        playEntityAnim(this, this.enemySprite, this.engine.getState().wave.enemyDef.spriteKey, 'dead');

        this.time.delayedCall(170, () => {
            this.tweens.add({
                targets: this.enemyContainer,
                alpha: 0,
                scale: prefersReducedMotion() ? 1 : 0.4,
                duration: prefersReducedMotion() ? 120 : 200,
                onComplete: () => {
                    const healed = this.engine.advanceToNextWave();
                    const nextWaveState = this.engine.getState().wave;
                    this.enemyContainer.setAlpha(1).setScale(1);

                    if (healed > 0) {
                        this.spawnFloatingText(
                            this.heroLaneX,
                            this.heroBaseY - 36,
                            formatCopy(config.ui.copy.floatHealFormat, { value: healed }),
                            p.success
                        );
                        this.spawnHealVfx(this.heroBaseX, this.heroBaseY, p.success);
                    }

                    if (nextWaveState.enemyShield > 0) {
                        AudioManager.playSfx(this, nextWaveState.enemyDef.blockSfxKey || 'sfx_block');
                        this.spawnFloatingText(
                            this.enemyLaneX,
                            this.enemyBaseY - 36,
                            formatCopy(config.ui.copy.floatBlockFormat, {
                                value: nextWaveState.enemyShield
                            }),
                            p.shieldBar
                        );
                        this.spawnShieldVfx(this.enemyBaseX, this.enemyBaseY, p.shieldBar);
                    }

                    this.isAnimating = false;
                    this.shouldAnimateHandDeal = true;
                    this.refreshAllUI(true);
                    this.awaitPlayer();
                }
            });
        });
    }

    private disarmEndTurn(): void {
        this.endTurnArmed = false;
        if (this.endTurnArmTimer) {
            this.endTurnArmTimer.remove(false);
            this.endTurnArmTimer = undefined;
        }
    }

    private updateCoachHint(isPlayerTurn: boolean, hasPlayableCard: boolean): void {
        if (!this.coachBanner || !this.coachText) return;
        const state = this.engine.getState();
        const config = GameStore.getConfig();
        if (!config.ui.layout.battle.showCoachBanner || !isPlayerTurn || state.turn > 1) {
            this.coachBanner.setVisible(false);
            return;
        }
        if (!BattleScene.coachCardDone && hasPlayableCard) {
            this.coachBanner.setX(config.render.logicalWidth / 2);
            this.coachText.setText(config.ui.copy.coachTurn1CardHint);
            this.coachBanner.setVisible(true);
            return;
        }
        if (BattleScene.coachCardDone && !BattleScene.coachEndDone && !hasPlayableCard) {
            this.coachBanner.setX(config.render.logicalWidth / 2);
            this.coachText.setText(config.ui.copy.coachTurn1EndHint);
            this.coachBanner.setVisible(true);
            return;
        }
        this.coachBanner.setVisible(false);
    }

    private handleEndTurn(): void {
        if (this.isAnimating) return;
        const state = this.engine.getState();
        if (state.status !== 'PLAYER_TURN') return;

        const hasPlayableCard = state.hand.some((c) => state.energy >= c.def.cost);
        if (hasPlayableCard && !this.endTurnArmed) {
            AudioManager.playSfx(this, 'sfx_ui_tap');
            this.endTurnArmed = true;
            if (this.endTurnArmTimer) this.endTurnArmTimer.remove(false);
            this.endTurnArmTimer = this.time.delayedCall(2500, () => {
                if (this.endTurnArmed) {
                    this.endTurnArmed = false;
                    this.refreshAllUI(false);
                }
            });
            this.refreshAllUI(false);
            return;
        }

        this.triggerEnemyTurnNow();
    }

    private triggerEnemyTurnNow(): void {
        if (this.autoEndTurnTimer) {
            this.autoEndTurnTimer.remove(false);
            this.autoEndTurnTimer = undefined;
        }
        this.disarmEndTurn();
        BattleScene.coachEndDone = true;
        this.coachBanner?.setVisible(false);
        AudioManager.playSfx(this, 'sfx_turn_enemy');
        this.isAnimating = true;
        this.engine.beginEnemyTurn();
        this.refreshAllUI(true);

        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const juice = config.rules.juice;
        const waveState = this.engine.getState().wave;
        const intent = waveState.currentIntent;
        const activeEnemyDef = waveState.enemyDef;

        const enemyActLabel = formatCopy(config.ui.copy.helperEnemyAct, {
            enemyName: activeEnemyDef.name,
            intentLabel: intent.label
        });
        if (this.helperText) {
            this.helperText.setText(enemyActLabel);
        }
        this.showTurnBanner(
            intent.type === 'BLOCK' ? enemyActLabel : config.ui.copy.turnBannerEnemy,
            intent.type === 'BLOCK' ? p.shieldBar : p.danger
        );

        this.time.delayedCall(juice.enemyTurnDelayMs, () => {
            const enemyOutcome = this.engine.resolveEnemyTurn();
            const currentEnemyDef = this.engine.getState().wave.enemyDef;

            if (enemyOutcome.wasDefending || enemyOutcome.enemyShieldGained > 0) {
                AudioManager.playSfx(this, currentEnemyDef.blockSfxKey || 'sfx_block');
                playEntityAnim(this, this.enemySprite, currentEnemyDef.spriteKey, 'guard');
                if (enemyOutcome.enemyShieldGained > 0) {
                    this.spawnFloatingText(
                        this.enemyLaneX,
                        this.enemyBaseY - 36,
                        formatCopy(config.ui.copy.floatBlockFormat, {
                            value: enemyOutcome.enemyShieldGained
                        }),
                        p.shieldBar
                    );
                }
                if (this.engine.getState().wave.enemyShield > 0) {
                    this.spawnShieldVfx(this.enemyBaseX, this.enemyBaseY, p.shieldBar);
                }
                this.finishEnemyTurnCycle();
                return;
            }

            const isHeavyEnemy = intent.type === 'HEAVY_ATTACK';
            this.playAttackImpactSequence({
                attackerContainer: this.enemyContainer,
                attackerSprite: this.enemySprite,
                attackerKey: currentEnemyDef.spriteKey,
                attackerBaseX: this.enemyBaseX,
                lungeDeltaX: -54,
                lungeDurationMs: 95,
                defenderContainer: this.heroContainer,
                defenderSprite: this.heroSprite,
                defenderKey: config.hero.spriteKey,
                defenderBaseX: this.heroBaseX,
                knockbackDeltaX: -juice.knockbackPx,
                returnDurationMs: 145,
                shakeBoost: isHeavyEnemy ? 1.35 : 1,
                heavy: isHeavyEnemy,
                finishing: enemyOutcome.defeat,
                onImpact: () => {
                    AudioManager.playSfx(
                        this,
                        currentEnemyDef.attackSfxKey || (isHeavyEnemy ? 'sfx_heavy_hit' : 'sfx_enemy_hit'),
                        isHeavyEnemy ? { pitch: -3, intensity: 1 } : { intensity: 0.7 }
                    );
                    if (enemyOutcome.hpDamageTaken === 0) {
                        this.spawnFloatingText(
                            this.heroLaneX,
                            this.heroBaseY - 36,
                            config.ui.copy.floatBlockedText,
                            p.shieldBar
                        );
                        this.spawnShieldVfx(this.heroBaseX, this.heroBaseY, p.shieldBar);
                    } else {
                        this.spawnSlashVfx(this.heroBaseX, this.heroBaseY, p.danger, isHeavyEnemy, false);
                        this.spawnFloatingText(
                            this.heroLaneX,
                            this.heroBaseY - 36,
                            formatCopy(config.ui.copy.floatDamageFormat, {
                                value: enemyOutcome.hpDamageTaken
                            }),
                            p.danger,
                            isHeavyEnemy ? 1.18 : 1
                        );
                        this.spawnPixelParticles(this.heroBaseX, this.heroBaseY, p.danger, isHeavyEnemy ? 11 : 8, 'fx_spark');
                    }
                    this.refreshAllUI(false);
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
        shakeBoost?: number;
        /** Plays the wind-up, camera push-in and slow landing. */
        heavy?: boolean;
        /** The blow that ends the wave or the run lingers a little longer. */
        finishing?: boolean;
        onImpact: () => void;
        onDone: () => void;
    }): void {
        const config = GameStore.getConfig();
        const juice = config.rules.juice;
        const flashColor = hexToNumber(juice.hitFlashColor, 0xffffff);
        const reducedMotion = prefersReducedMotion();
        const cinematic = Boolean(opts.heavy) && juice.heavyCinematic && !reducedMotion;
        const clip = cinematic && this.anims.exists(`${opts.attackerKey}:heavy`) ? 'heavy' : 'attack';
        const dir = Math.sign(opts.lungeDeltaX) || 1;
        const lungeX = reducedMotion
            ? Math.round(opts.lungeDeltaX * 0.35)
            : cinematic
              ? opts.lungeDeltaX * juice.heavyLungeScale
              : opts.lungeDeltaX;
        const unitY = this.heroBaseY - 20;

        this.tweens.killTweensOf(opts.attackerContainer);
        this.tweens.killTweensOf(opts.defenderContainer);
        // The attacker always swings in front of its target
        this.world.bringToTop(opts.attackerContainer);
        playEntityAnim(this, opts.attackerSprite, opts.attackerKey, clip);
        // Hold the lunge back so contact lands on the frame where the art actually connects
        const sheet = config.assets.spritesheets[opts.attackerSprite.texture.key];
        const windupMs = cinematic ? juice.heavyWindupMs : 0;
        const hitDelayMs = Math.max(getHitDelayMs(sheet, clip), windupMs);
        const lungeMs = cinematic ? juice.heavyLungeMs : opts.lungeDurationMs;

        if (cinematic) {
            this.setCinematic(true, 180);
            this.focusStage(opts.attackerBaseX, unitY, juice.windupZoom, Math.max(200, hitDelayMs - lungeMs - 60));
            AudioManager.playSfx(this, 'sfx_windup', { intensity: 0.8 });
            for (const delay of [60, 300]) {
                this.time.delayedCall(delay, () => {
                    if (!this.scene.isActive()) return;
                    playVfxSheet(this, this.fxLayer, config, config.ui.vfx.charge, opts.attackerBaseX, unitY, { scale: 1.1 });
                });
            }
        }

        this.tweens.add({
            delay: Math.max(0, hitDelayMs - lungeMs),
            targets: opts.attackerContainer,
            x: opts.attackerBaseX + lungeX,
            duration: lungeMs,
            ease: cinematic ? 'Expo.easeIn' : 'Quad.easeOut',
            // Driven by the lunge itself: scene timers run on another clock and can fall behind on slow phones
            onStart: () => {
                if (!cinematic || !this.scene.isActive()) return;
                AudioManager.playSfx(this, 'sfx_whoosh');
                this.focusStage(opts.defenderBaseX - dir * 40, unitY, juice.impactZoom, lungeMs, 'Quad.easeIn');
                this.spawnAfterimages(opts.attackerContainer, opts.attackerSprite, lungeMs);
            },
            onComplete: () => {
                if (!this.scene.isActive()) return;
                opts.defenderSprite.setTint(flashColor).setTintMode(TintModes.FILL);
                playEntityAnim(this, opts.defenderSprite, opts.defenderKey, 'hit');
                const knock = opts.knockbackDeltaX * (reducedMotion ? 0.35 : cinematic ? 2 : 1);
                opts.defenderContainer.x = opts.defenderBaseX + Math.round(knock);
                if (!reducedMotion) {
                    const boost = (opts.shakeBoost ?? 1) * (cinematic ? juice.heavyShakeScale : 1);
                    this.cameras.main.shake(juice.cameraShakeDurationMs * (cinematic ? 2.4 : 1), juice.cameraShakeIntensity * boost);
                    opts.defenderContainer.setScale(1.12, 0.86);
                    if (!cinematic) this.focusStage(opts.defenderBaseX, unitY, 1.07, 50);
                }
                opts.onImpact();
                const freeze = opts.attackerSprite.anims.isPlaying && getHitDelayMs(sheet, clip) > 0;
                if (freeze) opts.attackerSprite.anims.pause();
                opts.defenderSprite.anims?.pause();

                const holdMs = (cinematic ? juice.heavyHitStopMs : juice.hitStopMs) * (opts.finishing && !reducedMotion ? juice.finishingHoldScale : 1);
                this.time.delayedCall(Math.min(60, holdMs), () => {
                    if (this.scene.isActive()) opts.defenderSprite.clearTint();
                });
                this.time.delayedCall(holdMs, () => {
                    if (!this.scene.isActive()) return;
                    if (freeze) opts.attackerSprite.anims.resume();
                    opts.defenderSprite.anims?.resume();
                    const returnMs = opts.returnDurationMs * (cinematic ? 2 : 1);
                    if (cinematic) this.setCinematic(false, returnMs);
                    if (!reducedMotion) this.focusStage(this.scale.width / 2, unitY, 1, returnMs, 'Sine.easeInOut');
                    this.tweens.add({
                        targets: opts.attackerContainer,
                        x: opts.attackerBaseX,
                        duration: returnMs
                    });
                    this.tweens.add({
                        targets: opts.defenderContainer,
                        x: opts.defenderBaseX,
                        scaleX: 1,
                        scaleY: 1,
                        duration: returnMs,
                        ease: 'Back.easeOut',
                        onComplete: () => {
                            if (!this.scene.isActive()) return;
                            opts.defenderSprite.clearTint();
                            opts.onDone();
                        }
                    });
                });
            }
        });
    }

    /** Tinted copies of the attacker trailing behind a dash. */
    private spawnAfterimages(unit: GameObjects.Container, sprite: GameObjects.Sprite, durationMs: number): void {
        const tint = hexToNumber(GameStore.getConfig().theme.palette.accent);
        for (let i = 0; i < 3; i++) {
            this.time.delayedCall((durationMs / 3) * i, () => {
                if (!this.scene.isActive()) return;
                const ghost = this.add
                    .sprite(unit.x + sprite.x, unit.y + sprite.y, sprite.texture.key, sprite.frame.name)
                    .setOrigin(sprite.originX, sprite.originY)
                    .setScale(sprite.scaleX, sprite.scaleY)
                    .setTint(tint)
                    .setTintMode(TintModes.FILL)
                    .setAlpha(0.5);
                this.world.addAt(ghost, Math.max(0, this.world.getIndex(unit)));
                this.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
            });
        }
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

        this.time.delayedCall(200, () => {
            const nextOutcome = this.engine.startNextPlayerTurn();
            this.isAnimating = false;
            this.shouldAnimateHandDeal = true;
            AudioManager.playSfx(this, 'sfx_turn_player', { volume: 0.7 });
            this.refreshAllUI(true);
            this.awaitPlayer();
            if (nextOutcome.enemyShieldGained > 0) {
                const latestConfig = GameStore.getConfig();
                const p = latestConfig.theme.palette;
                const enemyDef = this.engine.getState().wave.enemyDef;
                AudioManager.playSfx(this, enemyDef.blockSfxKey || 'sfx_block');
                this.spawnFloatingText(
                    this.enemyLaneX,
                    this.enemyBaseY - 36,
                    formatCopy(latestConfig.ui.copy.floatBlockFormat, {
                        value: nextOutcome.enemyShieldGained
                    }),
                    p.shieldBar
                );
                this.spawnShieldVfx(this.enemyBaseX, this.enemyBaseY, p.shieldBar);
            }
        });
    }

    private handleVictoryPayoff(): void {
        const state = this.engine.getState();

        GameStore.markTaskCompleted(state.task.id);
        const result = this.engine.buildShiftResult(GameStore.getSession().completedTaskIds);
        GameStore.setLastResult(result);

        emitGameOutput({
            type: 'shift:completed',
            payload: result
        });

        this.playBrewPayoff();
    }

    /** Drop -> brew -> serve. Tapping anywhere jumps straight to the receipt. */
    private playBrewPayoff(): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const copy = config.ui.copy;
        const font = resolveFontFamily(config);
        const state = this.engine.getState();
        const enemyDef = state.wave.enemyDef;
        const reducedMotion = prefersReducedMotion();
        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;
        const cy = this.stageTopY + this.stageHeight * 0.46;
        // Beats are shares of the configured length so the pacing survives any setting
        const total = reducedMotion ? 900 : config.ui.layout.result.payoffMs;

        let finished = false;
        const finish = () => {
            if (finished || !this.scene.isActive()) return;
            finished = true;
            this.scene.start('ResultScene');
        };

        AudioManager.playSfx(this, 'sfx_serve');
        playEntityAnim(this, this.enemySprite, enemyDef.spriteKey, 'dead');
        if (!reducedMotion) {
            playEntityAnim(this, this.heroSprite, config.hero.spriteKey, 'cheer');
        }
        this.intentContainer.setVisible(false);

        const blocker = this.add
            .rectangle(w / 2, h / 2, w, h, hexToNumber(p.bgDark), 0)
            .setDepth(50)
            .setInteractive();
        this.tweens.add({ targets: blocker, fillAlpha: 0.72, delay: total * 0.12, duration: total * 0.14 });
        this.time.delayedCall(250, () => blocker.once('pointerdown', finish));

        const stage = this.add.container(w / 2, cy).setDepth(52).setAlpha(0);
        const panel = createPanel(this, 0, 0, 480, 400, config.ui.components.panel);
        const title = this.add
            .text(0, -148, copy.brewingLabel, {
                fontFamily: font,
                fontSize: '34px',
                fontStyle: 'bold',
                color: p.primaryDark
            })
            .setOrigin(0.5);
        const menu = createEntityDisplay(this, 0, -14, state.task.menuIconKey, 192, 192, false);
        const silhouette = createEntityDisplay(this, 0, -14, state.task.menuIconKey, 192, 192, false)
            .setTint(hexToNumber(p.textMuted))
            .setTintMode(TintModes.FILL)
            .setAlpha(0.35);
        menu.setVisible(false);
        const barW = 340;
        const barBg = this.add
            .rectangle(0, 122, barW + 8, 34, hexToNumber(p.bgDark))
            .setStrokeStyle(4, hexToNumber(p.ink));
        const barFill = this.add
            .rectangle(-barW / 2, 122, barW, 26, hexToNumber(p.primary))
            .setOrigin(0, 0.5)
            .setScale(0, 1);
        const caption = this.add
            .text(0, 122, state.task.menuName, {
                fontFamily: font,
                fontSize: '30px',
                fontStyle: 'bold',
                color: p.textPrimary,
                align: 'center',
                wordWrap: { width: 430 }
            })
            .setOrigin(0.5)
            .setVisible(false);
        stage.add([panel, title, silhouette, menu, barBg, barFill, caption]);

        const skip = this.add
            .text(w / 2, cy + 250, copy.skipHint, {
                fontFamily: resolveBodyFontFamily(config),
                fontSize: '22px',
                fontStyle: 'bold',
                color: p.textLight
            })
            .setOrigin(0.5)
            .setDepth(52)
            .setAlpha(0);
        this.tweens.add({ targets: [stage, skip], alpha: 1, delay: total * 0.14, duration: total * 0.1 });

        // The ingredient arcs from the beaten enemy into the dish
        const dropKey =
            enemyDef.dropIconKey && this.textures.exists(enemyDef.dropIconKey)
                ? enemyDef.dropIconKey
                : enemyDef.spriteKey;
        const drop = createEntityDisplay(this, this.enemyBaseX, this.enemyBaseY, dropKey, 96, 96, !reducedMotion).setDepth(54);
        const dropFrom = { x: drop.x, y: drop.y };
        const flight = { t: 0 };
        this.tweens.add({
            targets: flight,
            t: 1,
            delay: total * 0.16,
            duration: total * 0.26,
            ease: 'Sine.easeInOut',
            onUpdate: () => {
                drop.x = PhaserMath.Linear(dropFrom.x, w / 2, flight.t);
                drop.y = PhaserMath.Linear(dropFrom.y, cy - 14, flight.t) - Math.sin(flight.t * Math.PI) * 130;
            },
            onComplete: () => {
                drop.destroy();
                AudioManager.playSfx(this, 'sfx_heal');
                if (!reducedMotion) {
                    this.fxLayer.setDepth(55);
                    playVfxSheet(this, this.fxLayer, config, config.ui.vfx.steam, w / 2, cy - 14, { scale: 1.4 });
                }
                this.tweens.add({
                    targets: barFill,
                    scaleX: 1,
                    duration: total * 0.24,
                    ease: 'Quad.easeInOut',
                    onComplete: () => {
                        title.setText(copy.servedLabel).setColor(p.success);
                        silhouette.setVisible(false);
                        barBg.setVisible(false);
                        barFill.setVisible(false);
                        caption.setVisible(true);
                        menu.setVisible(true);
                        const idleKey = `${state.task.menuIconKey}:idle`;
                        if (!reducedMotion) {
                            if (this.anims.exists(idleKey)) menu.play(idleKey);
                            this.tweens.add({
                                targets: menu,
                                scale: { from: menu.scale * 0.7, to: menu.scale },
                                duration: 220,
                                ease: 'Back.easeOut'
                            });
                        }
                        this.spawnPixelParticles(w / 2, cy - 14, p.accent, 14, 'fx_star');
                        triggerHaptic(config, [18, 24, 30]);
                        AudioManager.playSfx(this, 'sfx_victory');
                        this.time.delayedCall(total * 0.34, finish);
                    }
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
        this.time.delayedCall(420, () => {
            this.tweens.add({
                targets: this.heroContainer,
                alpha: 0.45,
                duration: 260,
                onComplete: () => {
                    this.scene.start('ResultScene');
                }
            });
        });
    }
}
