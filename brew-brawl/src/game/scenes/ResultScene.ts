import { Math as PhaserMath, Scene } from 'phaser';
import { formatCopy, hexToNumber } from '../config/ConfigLoader';
import {
    createAtmosphereVignette,
    createBeveledBadge,
    createEntityDisplay,
    createNineSliceButton,
    createPanel,
    createPixelSceneBackdrop,
    createUnitPortrait,
    fadeInScene,
    pickReadableTextColor,
    prefersReducedMotion,
    resolveBodyFontFamily,
    resolveFontFamily,
    shiftColorNumber,
    triggerHaptic
} from '../graphics/ThemedUI';
import { addDecorations, trackSlots } from '../graphics/ComponentSlots';
import { addHostActionButtons } from '../graphics/HostActions';
import { AudioManager } from '../systems/AudioManager';
import { restFrames } from '../systems/FramePacer';
import { GameStore } from '../systems/GameStore';
import type { ShiftCompletedPayload } from '../types/game';
import { addDashedLine, addReceiptBackdrop, addReceiptPaper } from './result/ReceiptArt';

/** Smallest and largest height of the receipt; short screens scale the smallest one down. */
const COMPACT_H = 970;
const ROOMY_H = 1100;
/** Longest flight of the confetti; after that only small idle motion is left. */
const CELEBRATION_MS = 1500;
/** The paper the game draws itself. Any other key is art of its own. */
const DRAWN_PAPER_KEY = 'ui_receipt_paper';

export class ResultScene extends Scene {
    constructor() {
        super('ResultScene');
    }

    public create(): void {
        const config = GameStore.getConfig();
        const result = GameStore.getSession().lastResult;
        if (!result) {
            this.scene.start('TitleScene');
            return;
        }

        const p = config.theme.palette;
        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;
        const safe = GameStore.getSafeInsets();
        const font = resolveFontFamily(config);
        const bodyFont = resolveBodyFontFamily(config);
        const task = GameStore.getTaskById(result.taskId) ?? config.tasks[0];
        const firstEnemy =
            config.enemies.find((e) => e.id === task.waves[0].enemyId) ?? config.enemies[0];

        const reducedMotion = prefersReducedMotion();
        this.cameras.main.setBackgroundColor(config.render.backgroundColor);
        fadeInScene(this, config, 140);
        AudioManager.setMusicHeat(0);
        AudioManager.startBgm(this, config.ui.sceneAssets.resultBgm, config);

        // Backdrop using the order's actual biome + warm dim overlay + vignette
        const stageBgKey = task.stageOverride?.bgKey ?? config.ui.sceneAssets.battleBg;
        const { bgStageTop, bgStageBottom, bgFloor } = task.stageOverride ?? {};
        const ownColours = Boolean(bgStageTop || bgStageBottom || bgFloor);
        if (ownColours || !addReceiptBackdrop(this, stageBgKey, p.bgDark, 0.84, 0.32)) {
            createPixelSceneBackdrop(this, stageBgKey, config, { top: bgStageTop, bottom: bgStageBottom, floor: bgFloor });
            this.add.rectangle(w / 2, h / 2, w, h, hexToNumber(p.bgDark), 0.84).setDepth(1);
            createAtmosphereVignette(this, 2, 0.32);
        }

        // Receipt Container (centered inside safe vertical space across any mobile WebView aspect ratio)
        const availH = Math.max(620, h - safe.top - safe.bottom - 56);
        const receiptW = Math.min(672, w - 40);
        // Tall phones have room to spare: it goes to larger text and buttons
        const receiptH = PhaserMath.Clamp(availH - 24, COMPACT_H, ROOMY_H);
        const roomy = (receiptH - COMPACT_H) / (ROOMY_H - COMPACT_H);
        const fit = (compact: number, large: number) => Math.round(compact + (large - compact) * roomy);
        const isLarge = roomy >= 0.5;
        const fontPx = (compact: number, large: number) => `${isLarge ? large : compact}px`;
        const receiptScale = Math.min(1, availH / (receiptH + 24));
        const receiptCenterY = safe.top + Math.round(availH / 2) + 4;
        const receiptContainer = this.add.container(w / 2, receiptCenterY).setScale(receiptScale).setDepth(5);
        const inkCol = hexToNumber(p.ink);

        // Receipt Rows (Peak-End Rule: 3 concise high-impact key metrics)
        const labels = config.ui.copy.receiptLabels;
        const targetSummary = result.menuName;
        const turnSummary =
            result.totalWaves > 1
                ? `${result.turns} ${labels.turnUnit} (${result.wavesCleared}/${result.totalWaves} ${labels.waves})`
                : `${result.turns} ${labels.turnUnit}`;

        const rows: Array<[string, string]> = result.victory
            ? [
                  [labels.menu, targetSummary],
                  ...(config.ui.layout.result.showScoreBreakdown
                      ? this.buildScoreRows(result, task.rewardPoints)
                      : ([[labels.turns, turnSummary]] as Array<[string, string]>)),
                  [labels.score, `${result.score} ${labels.scoreUnit}`]
              ]
            : [
                  [labels.menu, targetSummary],
                  [labels.turns, turnSummary],
                  [labels.hpLeft, `${result.heroHpRemaining}/${result.heroMaxHp}`]
              ];

        const showcaseY = -receiptH / 2 + fit(168, 186);
        const rowsTopY = showcaseY + fit(144, 162);
        const manyRows = rows.length > 4;
        const rowSpacing = manyRows ? fit(43, 52) : fit(58, 66);
        const firstRowY = rowsTopY + (manyRows ? fit(34, 40) : fit(46, 54));
        const rowsEndY = firstRowY + rows.length * rowSpacing;

        const dashInset = 36;
        const dashes = [-receiptH / 2 + fit(90, 100), rowsTopY, rowsEndY + 8];
        const paperArt = config.ui.components.receiptPaper;
        const paper =
            paperArt.textureKey === DRAWN_PAPER_KEY
                ? addReceiptPaper(this, {
                      width: receiptW,
                      height: receiptH,
                      inkHex: p.ink,
                      paperHex: p.receiptBg,
                      shadeHex: p.secondary,
                      dashes,
                      dashInset
                  })
                : null;
        if (paper) {
            receiptContainer.add(paper);
        } else {
            receiptContainer.add([
                createPanel(this, 0, 0, receiptW, receiptH, paperArt),
                ...dashes.map((y) => addDashedLine(this, -receiptW / 2 + dashInset, y, receiptW - dashInset * 2, p.ink))
            ]);
        }

        const slots = trackSlots(this, config, receiptContainer);

        // Header Brand Line
        const brandTxt = this.add
            .text(0, -receiptH / 2 + fit(34, 38), config.meta.brandName, {
                fontFamily: font,
                fontSize: fontPx(26, 30),
                fontStyle: 'bold',
                color: p.primaryDark,
                align: 'center',
                wordWrap: { width: receiptW - 60 }
            })
            .setOrigin(0.5);
        const headerTxt = this.add
            .text(0, -receiptH / 2 + fit(66, 74), config.ui.copy.receiptHeader, {
                fontFamily: font,
                fontSize: fontPx(22, 24),
                fontStyle: 'bold',
                color: p.textMuted,
                align: 'center',
                wordWrap: { width: receiptW - 60 }
            })
            .setOrigin(0.5);
        receiptContainer.add([brandTxt, headerTxt]);
        slots.take('result.brand');

        // Center Showcase Icon with warm aura & beveled 16-bit pedestal
        const boxSize = isLarge ? 144 : 128;
        const iconSize = isLarge ? 120 : 96;
        if (result.victory && this.textures.exists('fx_glow')) {
            const halo = this.add
                .image(0, showcaseY, 'fx_glow')
                .setTint(hexToNumber(p.accent))
                .setDisplaySize(boxSize + 60, boxSize + 60)
                .setAlpha(0.32);
            receiptContainer.add(halo);
            if (!reducedMotion) {
                this.tweens.add({
                    targets: halo,
                    scaleX: halo.scaleX * 1.1,
                    scaleY: halo.scaleY * 1.1,
                    alpha: 0.48,
                    duration: 1100,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            }
        }
        const iconFillNum = hexToNumber(p.secondary);
        const iconShadow = this.add.rectangle(4, showcaseY + 5, boxSize, boxSize, inkCol, 0.28);
        const iconBox = this.add.rectangle(0, showcaseY, boxSize, boxSize, iconFillNum).setStrokeStyle(4, inkCol);
        const iconHi = this.add.rectangle(0, showcaseY - boxSize / 2 + 6, boxSize - 10, 5, shiftColorNumber(iconFillNum, 0.38), 0.78);
        const showcaseKey = result.victory ? task.menuIconKey : firstEnemy.spriteKey;
        const showcaseImg = result.victory
            ? createEntityDisplay(this, 0, showcaseY, showcaseKey, iconSize, iconSize, !reducedMotion)
            : createUnitPortrait(this, 0, showcaseY, showcaseKey, iconSize, config, !reducedMotion);
        receiptContainer.add([iconShadow, iconBox, iconHi, showcaseImg]);

        slots.take('result.showcase');

        // Shift Progress Pill (Top-Left of showcase)
        const doneCount = config.tasks.filter((t) => GameStore.isTaskCompleted(t.id)).length;
        const progressStr = formatCopy(config.ui.copy.taskProgressFormat, {
            done: doneCount,
            total: config.tasks.length
        });
        const progBadge = createBeveledBadge({
            scene: this,
            x: -receiptW / 2 + 114,
            y: showcaseY - 12,
            width: 148,
            height: 54,
            fillHex: p.accent,
            inkHex: p.ink,
            text: progressStr,
            textColorHex: pickReadableTextColor(p.accent, p.textLight, p.ink),
            fontFamily: font,
            fontSize: 24,
            iconKey: config.ui.icons.starFilled,
            iconSize: 32,
            shadowOffset: 3
        });
        receiptContainer.add(progBadge.container);
        slots.take('result.progress');

        // Angled Receipt Stamp (Top-Right) with animated slam!
        const stampLabel = result.victory
            ? config.ui.copy.receiptStampVictory
            : config.ui.copy.receiptStampDefeat;
        const stampColor = result.victory ? p.success : p.danger;
        const stampX = receiptW / 2 - 114;
        const stampY = showcaseY - 12;
        const stampContainer = this.add.container(stampX, stampY).setAngle(-9);
        const stampBorder = this.add
            .rectangle(0, 0, 160, 58, hexToNumber(stampColor), 1)
            .setStrokeStyle(4, inkCol);
        const stampInner = this.add
            .rectangle(0, 0, 148, 46, hexToNumber(stampColor), 0)
            .setStrokeStyle(2, inkCol, 0.45);
        const stampTxt = this.add
            .text(0, 0, stampLabel, {
                fontFamily: font,
                fontSize: '26px',
                fontStyle: 'bold',
                color: pickReadableTextColor(stampColor, p.textLight, p.ink)
            })
            .setOrigin(0.5);
        stampContainer.add([stampBorder, stampInner, stampTxt]);
        receiptContainer.add(stampContainer);
        slots.take('result.stamp');

        // Headline
        const headlineStr = result.victory ? config.ui.copy.victoryTitle : config.ui.copy.defeatTitle;
        const headlineColor = result.victory ? p.success : p.danger;
        const headlineTxt = this.add
            .text(0, showcaseY + fit(96, 108), headlineStr, {
                fontFamily: font,
                fontSize: fontPx(36, 42),
                fontStyle: 'bold',
                color: headlineColor,
                align: 'center',
                wordWrap: { width: receiptW - 64 }
            })
            .setOrigin(0.5);
        receiptContainer.add(headlineTxt);
        slots.take('result.headline');

        let scoreValText: Phaser.GameObjects.Text | undefined;
        let rowY = firstRowY;
        for (const [key, val] of rows) {
            const left = this.add
                .text(-receiptW / 2 + 44, rowY, key, {
                    fontFamily: font,
                    fontSize: fontPx(24, 28),
                    fontStyle: 'bold',
                    color: p.textMuted
                })
                .setOrigin(0, 0.5);
            const isScoreRow = result.victory && key === labels.score;
            const right = this.add
                .text(receiptW / 2 - 44, rowY, isScoreRow ? `0 ${labels.scoreUnit}` : val, {
                    fontFamily: isScoreRow ? font : bodyFont,
                    fontSize: isScoreRow ? fontPx(34, 40) : fontPx(24, 28),
                    fontStyle: 'bold',
                    color: isScoreRow ? p.primaryDark : p.textPrimary,
                    align: 'right',
                    wordWrap: { width: receiptW - 220 }
                })
                .setOrigin(1, 0.5);
            if (isScoreRow) {
                scoreValText = right;
            }
            receiptContainer.add([left, right]);
            rowY += rowSpacing;
        }

        // Punchy score count-up with pitch-ascending arcade ticks
        if (scoreValText && result.score > 0) {
            const targetScoreText = scoreValText;
            let lastTickMs = 0;
            let tickIndex = 0;
            this.tweens.addCounter({
                from: 0,
                to: result.score,
                delay: reducedMotion ? 0 : 180,
                duration: reducedMotion ? 10 : 420,
                ease: 'Cubic.easeOut',
                onUpdate: (tween) => {
                    if (!targetScoreText.scene) return;
                    const current = Math.round(tween.getValue() ?? 0);
                    const now = performance.now();
                    // Every new number is a texture sent to the GPU, so it changes with the ticks only
                    if (!reducedMotion && now - lastTickMs > 58 && current < result.score) {
                        lastTickMs = now;
                        targetScoreText.setText(`${current} ${labels.scoreUnit}`);
                        AudioManager.playSfx(this, 'sfx_score_tick', {
                            pitch: Math.min(10, tickIndex * 1.1),
                            volume: 0.7
                        });
                        tickIndex += 1;
                    }
                },
                onComplete: () => {
                    if (!targetScoreText.scene) return;
                    targetScoreText.setText(`${result.score} ${labels.scoreUnit}`);
                    if (!reducedMotion) {
                        this.tweens.add({
                            targets: targetScoreText,
                            scale: 1.16,
                            duration: 95,
                            yoyo: true,
                            ease: 'Back.easeOut'
                        });
                    }
                }
            });
        }

        slots.skip();

        // Rank Badge & Comment
        const rankY = Math.min(rowY + 54, receiptH / 2 - 314);
        const rankMeasure = this.add
            .text(0, rankY, result.rankTitle, {
                fontFamily: font,
                fontSize: '26px',
                fontStyle: 'bold',
                color: p.ink
            })
            .setVisible(false);
        const rankW = Math.max(360, Math.min(540, Math.round(rankMeasure.width + 64)));
        rankMeasure.destroy();

        const rankBadgeFill = result.victory ? p.accent : p.secondary;
        const rankBadge = createBeveledBadge({
            scene: this,
            x: 0,
            y: rankY,
            width: rankW,
            height: 58,
            fillHex: rankBadgeFill,
            inkHex: p.ink,
            text: result.rankTitle,
            textColorHex: pickReadableTextColor(rankBadgeFill, p.textLight, p.ink),
            fontFamily: font,
            fontSize: 26,
            shadowOffset: 4
        });
        receiptContainer.add(rankBadge.container);

        const commentTxt = this.add
            .text(0, rankY + 56, result.victory ? result.rankComment : config.ui.copy.defeatTip, {
                fontFamily: bodyFont,
                fontSize: fontPx(22, 26),
                fontStyle: 'bold',
                color: p.textMuted,
                align: 'center',
                lineSpacing: 3,
                wordWrap: { width: receiptW - 80 }
            })
            .setOrigin(0.5);
        receiptContainer.add(commentTxt);
        slots.take('result.rank');

        if (result.victory && GameStore.isLastResultRecord()) {
            const record = createBeveledBadge({
                scene: this,
                x: receiptW / 2 - 118,
                y: showcaseY + 48,
                width: 200,
                height: 46,
                fillHex: p.accent,
                inkHex: p.ink,
                text: config.ui.copy.newRecordLabel,
                textColorHex: p.ink,
                fontFamily: font,
                fontSize: 22,
                shadowOffset: 3
            });
            receiptContainer.add(record.container);
            slots.take('result.record');
            if (!reducedMotion) {
                this.tweens.add({ targets: record.container, scale: 1.08, duration: 420, yoyo: true, repeat: -1 });
            }
        }

        // Frictionless 1-Tap Action Buttons inside receipt bottom
        let isNavigating = false;
        const goBoard = () => {
            if (isNavigating) return;
            isNavigating = true;
            AudioManager.playSfx(this, 'sfx_ui_tap');
            if (config.ui.layout.orderBoard.enableOrderBoard) {
                this.scene.start('OrderBoardScene');
            } else {
                this.scene.start('TitleScene');
            }
        };
        const replayTask = () => {
            if (isNavigating) return;
            isNavigating = true;
            AudioManager.playSfx(this, 'sfx_whoosh');
            this.scene.start('BattleScene', { taskId: result.taskId });
        };
        const nextOrderTask = result.victory
            ? config.tasks.find(
                  (t, idx) =>
                      t.id !== result.taskId &&
                      !GameStore.isTaskCompleted(t.id) &&
                      GameStore.isTaskUnlocked(t, idx)
              )
            : undefined;
        const goNextOrder = () => {
            if (isNavigating) return;
            isNavigating = true;
            AudioManager.playSfx(this, 'sfx_whoosh');
            if (nextOrderTask) {
                this.scene.start('BattleScene', { taskId: nextOrderTask.id });
            } else {
                isNavigating = false;
                goBoard();
            }
        };

        const primaryLabel = result.victory
            ? nextOrderTask
                ? config.ui.copy.nextOrderDirectButton
                : config.ui.copy.nextTaskButton
            : config.ui.copy.retryButton;
        const secondaryLabel = result.victory
            ? nextOrderTask
                ? config.ui.copy.backToBoardButton
                : config.ui.copy.retryButton
            : config.ui.copy.backToBoardButton;

        const primaryAction = result.victory ? (nextOrderTask ? goNextOrder : goBoard) : replayTask;
        const secondaryAction = result.victory ? (nextOrderTask ? goBoard : replayTask) : goBoard;

        const buttonW = Math.min(receiptW - 72, isLarge ? 592 : 512);
        const primaryBtn = createNineSliceButton({
            scene: this,
            x: 0,
            y: receiptH / 2 - fit(190, 200),
            width: buttonW,
            height: fit(96, 108),
            component: config.ui.components.primaryButton,
            label: primaryLabel,
            fontFamily: font,
            fontSize: config.ui.components.primaryButton.fontSize,
            focusColorHex: p.accent,
            onClick: primaryAction
        });
        receiptContainer.add(primaryBtn.container);
        slots.take('result.primary');

        const secondaryBtn = createNineSliceButton({
            scene: this,
            x: 0,
            y: receiptH / 2 - fit(82, 84),
            width: buttonW,
            height: fit(82, 92),
            component: config.ui.components.secondaryButton,
            label: secondaryLabel,
            fontFamily: font,
            fontSize: Math.max(15, config.ui.components.secondaryButton.fontSize - 1),
            focusColorHex: p.accent,
            onClick: secondaryAction
        });
        receiptContainer.add(secondaryBtn.container);
        slots.take('result.secondary');

        // Keyboard parity (Enter/Space primary, Escape secondary/board, Tab/Arrows toggle focus)
        let focusIdx = 0;
        let kbFocused = false;
        const syncFocus = () => {
            primaryBtn.setFocused(kbFocused && focusIdx === 0);
            secondaryBtn.setFocused(kbFocused && focusIdx === 1);
        };
        const onKeyDown = (ev: KeyboardEvent) => {
            if (ev.key === 'Escape') {
                ev.preventDefault();
                goBoard();
            } else if (ev.key === 'Tab' || ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
                ev.preventDefault();
                kbFocused = true;
                focusIdx = focusIdx === 0 ? 1 : 0;
                syncFocus();
            } else if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                if (kbFocused && focusIdx === 1) {
                    secondaryAction();
                } else {
                    primaryAction();
                }
            }
        };
        this.input.keyboard?.on('keydown', onKeyDown);
        this.events.once('shutdown', () => {
            this.input.keyboard?.off('keydown', onKeyDown);
        });

        const sceneSlots = trackSlots(this, config);
        const hostButtons = addHostActionButtons(this, config, 'result', w / 2, h - safe.bottom - 52, result.taskId);

        sceneSlots.take('result.hostActions');

        // Footer Note
        if (config.ui.copy.receiptFooter && hostButtons === 0) {
            this.add
                .text(w / 2, h - 28 - safe.bottom, config.ui.copy.receiptFooter, {
                    fontFamily: bodyFont,
                    fontSize: '22px',
                    fontStyle: 'bold',
                    color: p.textLight,
                    stroke: p.ink,
                    strokeThickness: 4,
                    align: 'center',
                    wordWrap: { width: w - 60 }
                })
                .setOrigin(0.5)
                .setDepth(5);
        }

        sceneSlots.take('result.footer');
        addDecorations(this, config, 'result');

        const rest = () => restFrames(config.render.idleFps);
        this.events.once('shutdown', () => restFrames(0));

        // Peak-End Thermal Receipt Entrance + Animated Stamp Slam + Victory Confetti Burst
        receiptContainer.setAlpha(0);
        if (reducedMotion) {
            stampContainer.setAlpha(0);
            this.tweens.add({
                targets: [receiptContainer, stampContainer],
                alpha: 1,
                duration: 120,
                ease: 'Quad.easeOut',
                onComplete: rest
            });
            return;
        }

        // Subtle printer feed clicks while receipt slides in
        AudioManager.playSfx(this, 'sfx_print_tick', { pitch: -1, volume: 0.55 });
        this.time.delayedCall(75, () => {
            if (!this.scene.isActive()) return;
            AudioManager.playSfx(this, 'sfx_print_tick', { pitch: 0.5, volume: 0.55 });
        });
        this.time.delayedCall(150, () => {
            if (!this.scene.isActive()) return;
            AudioManager.playSfx(this, 'sfx_print_tick', { pitch: 1.5, volume: 0.55 });
        });

        stampContainer.setAlpha(0).setScale(2.15).setAngle(-18);
        receiptContainer.y = receiptCenterY - 64;
        this.tweens.add({
            targets: receiptContainer,
            y: receiptCenterY,
            alpha: 1,
            duration: 240,
            ease: 'Back.easeOut',
            onComplete: () => {
                // Stamp slam!
                this.tweens.add({
                    targets: stampContainer,
                    alpha: 1,
                    scale: 1,
                    angle: -9,
                    duration: 145,
                    ease: 'Cubic.easeIn',
                    onComplete: () => {
                        AudioManager.playSfx(this, 'sfx_stamp');
                        triggerHaptic(config, result.victory ? [14, 18, 20] : 16);
                        this.time.delayedCall(CELEBRATION_MS, rest);
                        this.cameras.main.shake(75, 0.004);
                        this.spawnStampDust(
                            w / 2 + stampX * receiptScale,
                            receiptCenterY + stampY * receiptScale,
                            stampColor
                        );
                        if (result.victory) {
                            this.spawnVictoryConfetti(w, receiptCenterY - receiptH * receiptScale * 0.25);
                        }
                    }
                });
            }
        });
    }

    /** Explains the score line by line. Display only: the total always comes from the engine. */
    private buildScoreRows(result: ShiftCompletedPayload, rewardPoints: number): Array<[string, string]> {
        const config = GameStore.getConfig();
        const s = config.rules.scoring;
        const labels = config.ui.copy.receiptLabels;
        const base = s.useTaskRewardAsBase ? rewardPoints : s.fallbackBaseScore;
        const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
        const rows: Array<[string, string]> = [
            [labels.scoreBase, signed(base)],
            [`${labels.scoreHp} (${result.heroHpRemaining})`, signed(result.heroHpRemaining * s.hpBonusPerPoint)]
        ];
        if (result.totalDamageBlocked > 0) {
            rows.push([`${labels.scoreBlock} (${result.totalDamageBlocked})`, signed(result.totalDamageBlocked * s.blockBonusPerPoint)]);
        }
        rows.push([`${labels.scoreTurns} (${result.turns})`, signed(-result.turns * s.turnPenaltyPerTurn)]);
        return rows;
    }

    private spawnStampDust(x: number, y: number, colorHex: string): void {
        const key = this.textures.exists('fx_puff') ? 'fx_puff' : 'fx_pixel_particle';
        const tint = hexToNumber(colorHex);
        for (let i = 0; i < 6; i++) {
            const angle = ((Math.PI * 2) / 6) * i + 0.2;
            const puff = this.add.image(x, y, key).setTint(tint).setScale(0.9).setAlpha(0.75).setDepth(12);
            this.tweens.add({
                targets: puff,
                x: x + Math.cos(angle) * 44,
                y: y + Math.sin(angle) * 26,
                scale: 1.4,
                alpha: 0,
                duration: 280,
                ease: 'Quad.easeOut',
                onComplete: () => puff.destroy()
            });
        }
    }

    private spawnVictoryConfetti(w: number, originY: number): void {
        const p = GameStore.getConfig().theme.palette;
        const colors = [p.accent, p.primary, p.success, p.secondary, p.cardBuff];
        const confettiKey = this.textures.exists('fx_confetti') ? 'fx_confetti' : 'fx_pixel_particle';
        const starKey = this.textures.exists('fx_star') ? 'fx_star' : 'fx_pixel_particle';

        for (let i = 0; i < 20; i++) {
            const isStar = i % 4 === 0;
            const startX = w / 2 + (Math.random() - 0.5) * 220;
            const tint = hexToNumber(colors[i % colors.length]);
            const piece = this.add
                .image(startX, originY, isStar ? starKey : confettiKey)
                .setTint(tint)
                .setScale(isStar ? 1.4 : 1.7)
                .setAngle(Math.random() * 360)
                .setDepth(14);

            const driftX = (Math.random() - 0.5) * 420;
            const peakY = originY - 120 - Math.random() * 140;
            const fallY = originY + 260 + Math.random() * 200;

            this.tweens.add({
                targets: piece,
                x: startX + driftX,
                y: peakY,
                angle: piece.angle + (Math.random() > 0.5 ? 240 : -240),
                duration: 340 + Math.random() * 160,
                ease: 'Cubic.easeOut',
                onComplete: () => {
                    this.tweens.add({
                        targets: piece,
                        y: fallY,
                        alpha: 0,
                        angle: piece.angle + (Math.random() > 0.5 ? 260 : -260),
                        duration: 620 + Math.random() * 260,
                        ease: 'Quad.easeIn',
                        onComplete: () => piece.destroy()
                    });
                }
            });
        }
    }
}
