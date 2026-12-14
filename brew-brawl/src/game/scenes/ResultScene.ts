import { Scene } from 'phaser';
import { hexToNumber } from '../config/ConfigLoader';
import {
    createEntityDisplay,
    createNineSliceButton,
    createPanel,
    createPixelSceneBackdrop,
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
        const w = config.render.logicalWidth;
        const h = config.render.logicalHeight;
        const font = resolveFontFamily(config);
        const task = GameStore.getTaskById(result.taskId) ?? config.tasks[0];
        const firstEnemy =
            config.enemies.find((e) => e.id === task.waves[0].enemyId) ?? config.enemies[0];

        this.cameras.main.setBackgroundColor(config.render.backgroundColor);

        // Backdrop + dark dim overlay
        createPixelSceneBackdrop(this, 'bg_battle', config);
        this.add.rectangle(w / 2, h / 2, w, h, hexToNumber(p.bgDark), 0.85).setDepth(1);

        // Receipt Container (slides down smoothly)
        const receiptContainer = this.add.container(w / 2, h / 2 - 40).setDepth(5);
        const receiptW = 612;
        const receiptH = 970;
        const receiptPaper = createPanel(
            this,
            0,
            0,
            receiptW,
            receiptH,
            config.ui.components.receiptPaper
        );
        receiptContainer.add(receiptPaper);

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

        // Receipt Rows
        const labels = config.ui.copy.receiptLabels;
        const rows: Array<[string, string]> = [
            [labels.menu, result.menuName],
            [labels.monster, result.enemyNames.join(' + ')],
            [labels.turns, `${result.turns} ${labels.turnUnit}`],
            [labels.hpLeft, `${result.heroHpRemaining}/${result.heroMaxHp}`]
        ];
        if (result.totalWaves > 1) {
            rows.splice(2, 0, [labels.waves, `${result.wavesCleared}/${result.totalWaves}`]);
        }
        if (result.victory) {
            rows.push([labels.score, `${result.score} ${labels.scoreUnit}`]);
        }

        let rowY = rowsTopY + 34;
        const rowSpacing = rows.length > 5 ? 40 : 46;
        for (const [key, val] of rows) {
            const left = this.add
                .text(-receiptW / 2 + 44, rowY, key, {
                    fontFamily: font,
                    fontSize: '19px',
                    fontStyle: 'bold',
                    color: p.textMuted
                })
                .setOrigin(0, 0.5);
            const right = this.add
                .text(receiptW / 2 - 44, rowY, val, {
                    fontFamily: font,
                    fontSize: '19px',
                    fontStyle: 'bold',
                    color: p.textPrimary,
                    align: 'right'
                })
                .setOrigin(1, 0.5);
            receiptContainer.add([left, right]);
            rowY += rowSpacing;
        }

        this.drawDashedLine(receiptContainer, -receiptW / 2 + 36, rowY + 6, receiptW - 72, p.ink);

        // Rank Badge & Comment
        const rankY = Math.min(rowY + 50, receiptH / 2 - 294);
        const rankTxt = this.add
            .text(0, rankY, result.rankTitle, {
                fontFamily: font,
                fontSize: '21px',
                fontStyle: 'bold',
                color: p.ink
            })
            .setOrigin(0.5);
        const rankBox = this.add
            .rectangle(0, rankY, Math.max(360, Math.min(540, rankTxt.width + 52)), 54, hexToNumber(p.accent))
            .setStrokeStyle(4, hexToNumber(p.ink));
        receiptContainer.add([rankBox, rankTxt]);

        const commentStr = result.victory && result.receiptNote ? `${result.rankComment}\n"${result.receiptNote}"` : result.rankComment;
        const commentTxt = this.add
            .text(0, rankY + 56, commentStr, {
                fontFamily: font,
                fontSize: '16px',
                color: p.textMuted,
                align: 'center',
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

        const primaryLabel = result.victory
            ? config.ui.copy.nextTaskButton
            : config.ui.copy.retryButton;
        const secondaryLabel = result.victory
            ? config.ui.copy.retryButton
            : config.ui.copy.backToBoardButton;

        const primaryBtn = createNineSliceButton({
            scene: this,
            x: 0,
            y: receiptH / 2 - 178,
            width: 500,
            height: 76,
            component: config.ui.components.primaryButton,
            label: primaryLabel,
            fontFamily: font,
            fontSize: 20,
            onClick: result.victory ? goBoard : replayTask
        });
        receiptContainer.add(primaryBtn.container);

        const secondaryBtn = createNineSliceButton({
            scene: this,
            x: 0,
            y: receiptH / 2 - 86,
            width: 500,
            height: 68,
            component: config.ui.components.secondaryButton,
            label: secondaryLabel,
            fontFamily: font,
            fontSize: 18,
            onClick: result.victory ? replayTask : goBoard
        });
        receiptContainer.add(secondaryBtn.container);

        // Footer Note
        if (config.ui.copy.receiptFooter) {
            this.add
                .text(w / 2, h - 42, config.ui.copy.receiptFooter, {
                    fontFamily: font,
                    fontSize: '14px',
                    color: p.textLight,
                    align: 'center',
                    wordWrap: { width: w - 60 }
                })
                .setOrigin(0.5)
                .setDepth(5);
        }

        // Slide-in entrance animation
        receiptContainer.setAlpha(0);
        receiptContainer.y = h / 2 - 110;
        this.tweens.add({
            targets: receiptContainer,
            y: h / 2 - 40,
            alpha: 1,
            duration: 320,
            ease: 'Back.easeOut'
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
