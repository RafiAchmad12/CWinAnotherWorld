import { Scene } from 'phaser';
import { formatCopy, hexToNumber } from '../config/ConfigLoader';
import {
    createEntityDisplay,
    createNineSliceButton,
    createPanel,
    createPixelSceneBackdrop,
    fadeInScene,
    prefersReducedMotion,
    resolveBodyFontFamily,
    resolveFontFamily
} from '../graphics/ThemedUI';
import { AudioManager } from '../systems/AudioManager';
import { GameStore } from '../systems/GameStore';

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

        // Backdrop + dark dim overlay
        createPixelSceneBackdrop(this, 'bg_battle', config);
        this.add.rectangle(w / 2, h / 2, w, h, hexToNumber(p.bgDark), 0.85).setDepth(1);

        // Receipt Container (centered inside safe vertical space across any Android aspect ratio)
        const availH = Math.max(620, h - safe.top - safe.bottom - 56);
        const receiptW = 612;
        const receiptH = 970;
        const receiptScale = Math.min(1, availH / (receiptH + 24));
        const receiptCenterY = safe.top + Math.round(availH / 2) + 4;
        const receiptContainer = this.add.container(w / 2, receiptCenterY).setScale(receiptScale).setDepth(5);
        if (config.ui.components.receiptPaper.textureKey !== 'ui_receipt_paper') {
            const receiptPaper = createPanel(
                this,
                0,
                0,
                receiptW,
                receiptH,
                config.ui.components.receiptPaper
            );
            receiptContainer.add(receiptPaper);
        } else {
            const paperG = this.add.graphics();
            const halfW = receiptW / 2;
            const halfH = receiptH / 2;
            const toothW = 18;
            const toothH = 10;
            const paperCol = hexToNumber(p.receiptBg);
            const inkCol = hexToNumber(p.ink);
            const shadowCol = hexToNumber(p.secondary);

            // Drop shadow behind thermal paper
            paperG.fillStyle(inkCol, 0.42);
            paperG.fillRect(-halfW + 8, -halfH + 8, receiptW, receiptH);

            // Crisp paper body + left/right ink borders
            paperG.fillStyle(paperCol, 1);
            paperG.fillRect(-halfW, -halfH, receiptW, receiptH);
            paperG.fillStyle(shadowCol, 0.55);
            paperG.fillRect(-halfW + 4, halfH - 14, receiptW - 8, 14);
            paperG.fillStyle(inkCol, 1);
            paperG.fillRect(-halfW, -halfH, 4, receiptH);
            paperG.fillRect(halfW - 4, -halfH, 4, receiptH);

            // Unstretched serrated pixel teeth along top & bottom edges
            for (let x = -halfW; x < halfW; x += toothW) {
                const nextX = Math.min(halfW, x + toothW);
                const midX = (x + nextX) / 2;
                // Top tooth
                paperG.fillStyle(paperCol, 1);
                paperG.fillTriangle(x, -halfH, midX, -halfH - toothH, nextX, -halfH);
                paperG.lineStyle(3, inkCol, 1);
                paperG.lineBetween(x, -halfH, midX, -halfH - toothH);
                paperG.lineBetween(midX, -halfH - toothH, nextX, -halfH);

                // Bottom tooth
                paperG.fillStyle(paperCol, 1);
                paperG.fillTriangle(x, halfH, midX, halfH + toothH, nextX, halfH);
                paperG.lineBetween(x, halfH, midX, halfH + toothH);
                paperG.lineBetween(midX, halfH + toothH, nextX, halfH);
            }
            receiptContainer.add(paperG);
        }

        // Header Brand Line
        const headerTxt = this.add
            .text(0, -receiptH / 2 + 54, config.ui.copy.receiptHeader, {
                fontFamily: font,
                fontSize: '17px',
                fontStyle: 'bold',
                color: p.textMuted,
                align: 'center',
                wordWrap: { width: receiptW - 60 }
            })
            .setOrigin(0.5);
        receiptContainer.add(headerTxt);

        this.drawDashedLine(receiptContainer, -receiptW / 2 + 36, -receiptH / 2 + 92, receiptW - 72, p.ink);

        // Center Showcase Icon
        const showcaseY = -receiptH / 2 + 168;
        const iconBox = this.add
            .rectangle(0, showcaseY, 124, 124, hexToNumber(p.secondary))
            .setStrokeStyle(4, hexToNumber(p.ink));
        const showcaseKey = result.victory ? task.menuIconKey : firstEnemy.spriteKey;
        const showcaseImg = createEntityDisplay(this, 0, showcaseY, showcaseKey, 92, 92, false);
        receiptContainer.add([iconBox, showcaseImg]);

        // Shift Progress Pill (Top-Left of showcase) + Angled Receipt Stamp (Top-Right)
        const doneCount = config.tasks.filter((t) => GameStore.isTaskCompleted(t.id)).length;
        const progressStr = formatCopy(config.ui.copy.taskProgressFormat, {
            done: doneCount,
            total: config.tasks.length
        });
        const progBox = this.add
            .rectangle(-receiptW / 2 + 114, showcaseY - 12, 146, 40, hexToNumber(p.accent))
            .setStrokeStyle(3, hexToNumber(p.ink));
        const progTxt = this.add
            .text(-receiptW / 2 + 114, showcaseY - 12, progressStr, {
                fontFamily: font,
                fontSize: '14px',
                fontStyle: 'bold',
                color: p.ink
            })
            .setOrigin(0.5);
        receiptContainer.add([progBox, progTxt]);

        const stampLabel = result.victory
            ? config.ui.copy.receiptStampVictory
            : config.ui.copy.receiptStampDefeat;
        const stampColor = result.victory ? p.success : p.danger;
        const stampContainer = this.add
            .container(receiptW / 2 - 114, showcaseY - 12)
            .setAngle(-9);
        const stampBorder = this.add
            .rectangle(0, 0, 146, 42, hexToNumber(stampColor), 1)
            .setStrokeStyle(4, hexToNumber(p.ink));
        const stampTxt = this.add
            .text(0, 0, stampLabel, {
                fontFamily: font,
                fontSize: '15px',
                fontStyle: 'bold',
                color: result.victory ? p.ink : p.textLight
            })
            .setOrigin(0.5);
        stampContainer.add([stampBorder, stampTxt]);
        receiptContainer.add(stampContainer);

        // Headline
        const headlineStr = result.victory ? config.ui.copy.victoryTitle : config.ui.copy.defeatTitle;
        const headlineColor = result.victory ? p.success : p.danger;
        const headlineTxt = this.add
            .text(0, showcaseY + 96, headlineStr, {
                fontFamily: font,
                fontSize: '28px',
                fontStyle: 'bold',
                color: headlineColor,
                stroke: p.ink,
                strokeThickness: 5,
                align: 'center',
                wordWrap: { width: receiptW - 64 }
            })
            .setOrigin(0.5);
        receiptContainer.add(headlineTxt);

        const rowsTopY = showcaseY + 144;
        this.drawDashedLine(receiptContainer, -receiptW / 2 + 36, rowsTopY, receiptW - 72, p.ink);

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
                  [labels.turns, turnSummary],
                  [labels.score, `${result.score} ${labels.scoreUnit}`]
              ]
            : [
                  [labels.menu, targetSummary],
                  [labels.turns, turnSummary],
                  [labels.hpLeft, `${result.heroHpRemaining}/${result.heroMaxHp}`]
              ];

        let scoreValText: Phaser.GameObjects.Text | undefined;
        let rowY = rowsTopY + 46;
        const rowSpacing = 58;
        for (const [key, val] of rows) {
            const left = this.add
                .text(-receiptW / 2 + 44, rowY, key, {
                    fontFamily: font,
                    fontSize: '20px',
                    fontStyle: 'bold',
                    color: p.textMuted
                })
                .setOrigin(0, 0.5);
            const isScoreRow = result.victory && key === labels.score;
            const right = this.add
                .text(
                    receiptW / 2 - 44,
                    rowY,
                    isScoreRow ? `0 ${labels.scoreUnit}` : val,
                    {
                        fontFamily: isScoreRow ? font : bodyFont,
                        fontSize: isScoreRow ? '22px' : '19px',
                        fontStyle: 'bold',
                        color: isScoreRow ? p.primaryDark : p.textPrimary,
                        align: 'right',
                        wordWrap: { width: receiptW - 220 }
                    }
                )
                .setOrigin(1, 0.5);
            if (isScoreRow) {
                scoreValText = right;
            }
            receiptContainer.add([left, right]);
            rowY += rowSpacing;
        }

        if (scoreValText && result.score > 0) {
            const targetScoreText = scoreValText;
            this.tweens.addCounter({
                from: 0,
                to: result.score,
                delay: reducedMotion ? 0 : 120,
                duration: reducedMotion ? 10 : 340,
                ease: 'Cubic.easeOut',
                onUpdate: (tween) => {
                    const current = Math.round(tween.getValue() ?? 0);
                    targetScoreText.setText(`${current} ${labels.scoreUnit}`);
                }
            });
        }

        this.drawDashedLine(receiptContainer, -receiptW / 2 + 36, rowY + 8, receiptW - 72, p.ink);

        // Rank Badge & Comment
        const rankY = Math.min(rowY + 54, receiptH / 2 - 314);
        const rankTxt = this.add
            .text(0, rankY, result.rankTitle, {
                fontFamily: font,
                fontSize: '22px',
                fontStyle: 'bold',
                color: p.ink
            })
            .setOrigin(0.5);
        const rankBox = this.add
            .rectangle(0, rankY, Math.max(360, Math.min(540, rankTxt.width + 52)), 56, hexToNumber(p.accent))
            .setStrokeStyle(4, hexToNumber(p.ink));
        receiptContainer.add([rankBox, rankTxt]);

        const commentStr = result.rankComment;
        const commentTxt = this.add
            .text(0, rankY + 60, commentStr, {
                fontFamily: bodyFont,
                fontSize: '16px',
                color: p.textMuted,
                align: 'center',
                lineSpacing: 3,
                wordWrap: { width: receiptW - 80 }
            })
            .setOrigin(0.5);
        receiptContainer.add(commentTxt);

        // Action Buttons inside receipt bottom
        const goBoard = () => {
            AudioManager.playSfx(this, 'sfx_ui_tap');
            if (config.ui.layout.orderBoard.enableOrderBoard) {
                this.scene.start('OrderBoardScene');
            } else {
                this.scene.start('TitleScene');
            }
        };
        const replayTask = () => {
            AudioManager.playSfx(this, 'sfx_ui_tap');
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
            AudioManager.playSfx(this, 'sfx_ui_tap');
            if (nextOrderTask) {
                this.scene.start('BattleScene', { taskId: nextOrderTask.id });
            } else {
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

        const primaryBtn = createNineSliceButton({
            scene: this,
            x: 0,
            y: receiptH / 2 - 190,
            width: 512,
            height: 96,
            component: config.ui.components.primaryButton,
            label: primaryLabel,
            fontFamily: font,
            fontSize: Math.max(16, config.ui.components.primaryButton.fontSize - 3),
            onClick: result.victory ? (nextOrderTask ? goNextOrder : goBoard) : replayTask
        });
        receiptContainer.add(primaryBtn.container);

        const secondaryBtn = createNineSliceButton({
            scene: this,
            x: 0,
            y: receiptH / 2 - 82,
            width: 512,
            height: 82,
            component: config.ui.components.secondaryButton,
            label: secondaryLabel,
            fontFamily: font,
            fontSize: Math.max(15, config.ui.components.secondaryButton.fontSize - 1),
            onClick: result.victory ? (nextOrderTask ? goBoard : replayTask) : goBoard
        });
        receiptContainer.add(secondaryBtn.container);

        // Footer Note
        if (config.ui.copy.receiptFooter) {
            this.add
                .text(w / 2, h - 28 - safe.bottom, config.ui.copy.receiptFooter, {
                    fontFamily: bodyFont,
                    fontSize: '14px',
                    color: p.textLight,
                    align: 'center',
                    wordWrap: { width: w - 60 }
                })
                .setOrigin(0.5)
                .setDepth(5);
        }

        // Slide-in entrance animation (cross-fade only under Reduce Motion)
        receiptContainer.setAlpha(0);
        receiptContainer.y = reducedMotion ? receiptCenterY : receiptCenterY - 48;
        this.tweens.add({
            targets: receiptContainer,
            y: receiptCenterY,
            alpha: 1,
            duration: reducedMotion ? 120 : 220,
            ease: reducedMotion ? 'Quad.easeOut' : 'Back.easeOut'
        });
    }

    private drawDashedLine(
        parent: Phaser.GameObjects.Container,
        startX: number,
        y: number,
        width: number,
        colorHex: string
    ): void {
        const g = this.add.graphics();
        g.fillStyle(hexToNumber(colorHex), 1);
        for (let x = startX; x < startX + width; x += 16) {
            g.fillRect(x, y, 8, 3);
        }
        parent.add(g);
    }
}
