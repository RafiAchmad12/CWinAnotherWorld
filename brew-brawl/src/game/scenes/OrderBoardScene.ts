import { Cameras, GameObjects, Scene } from 'phaser';
import { formatCopy, hexToNumber } from '../config/ConfigLoader';
import {
    createEntityDisplay,
    createNineSliceButton,
    createPanel,
    createPixelSceneBackdrop,
    fadeInScene,
    resolveBodyFontFamily,
    resolveFontFamily
} from '../graphics/ThemedUI';
import { AudioManager } from '../systems/AudioManager';
import { GameStore } from '../systems/GameStore';
import type { TaskDef } from '../types/config';

export class OrderBoardScene extends Scene {
    private listContainer!: GameObjects.Container;
    private listCam?: Cameras.Scene2D.Camera;
    private scrollThumb?: GameObjects.Rectangle;
    private scrollTrackTop = 0;
    private scrollThumbRange = 0;
    private listTopBound = 186;
    private listBottomBound = 1146;
    private scrollY = 0;
    private maxScroll = 0;
    private isDragging = false;
    private dragDistance = 0;
    private dragStartY = 0;
    private dragStartScrollY = 0;
    private lastPointerY = 0;
    private lastMoveTime = 0;
    private scrollVelocity = 0;

    constructor() {
        super('OrderBoardScene');
    }

    public create(): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;
        const safe = GameStore.getSafeInsets();
        const font = resolveFontFamily(config);

        this.cameras.main.setBackgroundColor(config.render.backgroundColor);
        fadeInScene(this, config, 180);
        AudioManager.startBgm(this, 'bgm_board', config);

        const listTop = 186 + safe.top;
        const listBottom = h - 134 - safe.bottom;
        const viewportHeight = Math.max(240, listBottom - listTop);
        this.listTopBound = listTop;
        this.listBottomBound = listBottom;
        this.scrollY = 0;
        this.isDragging = false;
        this.dragDistance = 0;
        this.scrollVelocity = 0;

        // 1. Backdrop
        createPixelSceneBackdrop(this, 'bg_board', config);

        // 2. Header Backdrop Strip & Panel
        this.add
            .rectangle(w / 2, listTop / 2, w, listTop, hexToNumber(p.bgStage))
            .setDepth(18);
        this.add.rectangle(w / 2, listTop - 2, w, 4, hexToNumber(p.ink)).setDepth(19);

        const headerY = 94 + safe.top;
        createPanel(this, w / 2, headerY, 668, 136, config.ui.components.panel).setDepth(20);

        this.add
            .text(56, headerY, config.ui.copy.taskBoardTitle, {
                fontFamily: font,
                fontSize: '26px',
                fontStyle: 'bold',
                color: p.primaryDark,
                wordWrap: { width: 420 }
            })
            .setOrigin(0, 0.5)
            .setDepth(21);

        const doneCount = config.tasks.filter((t) => GameStore.isTaskCompleted(t.id)).length;
        const progressStr = formatCopy(config.ui.copy.taskProgressFormat, {
            done: doneCount,
            total: config.tasks.length
        });

        this.add
            .rectangle(594, headerY, 174, 56, hexToNumber(p.accent))
            .setStrokeStyle(4, hexToNumber(p.ink))
            .setDepth(21);
        this.add
            .text(594, headerY, progressStr, {
                fontFamily: font,
                fontSize: '17px',
                fontStyle: 'bold',
                color: p.ink
            })
            .setOrigin(0.5)
            .setDepth(22);

        // 3. Footer Backdrop, Navigation & Sound Toggle
        const footerH = h - listBottom;
        this.add
            .rectangle(w / 2, listBottom + footerH / 2, w, footerH, hexToNumber(p.primaryDark))
            .setDepth(18);
        this.add.rectangle(w / 2, listBottom + 2, w, 4, hexToNumber(p.ink)).setDepth(19);

        const footerY = h - 66 - safe.bottom;
        const backBtn = createNineSliceButton({
            scene: this,
            x: 152,
            y: footerY,
            width: 240,
            height: 84,
            component: config.ui.components.secondaryButton,
            label: config.ui.copy.backToTitleButton,
            fontFamily: font,
            fontSize: Math.max(14, config.ui.components.secondaryButton.fontSize - 2),
            onClick: () => {
                AudioManager.playSfx(this, 'sfx_ui_tap');
                this.scene.start('TitleScene');
            }
        });
        backBtn.container.setDepth(21);

        const soundLabel = () =>
            GameStore.isSoundEnabled() ? config.ui.copy.soundOnLabel : config.ui.copy.soundOffLabel;
        const soundIconKey = () =>
            GameStore.isSoundEnabled() ? config.ui.icons.soundOn : config.ui.icons.soundOff;

        const soundBtn = createNineSliceButton({
            scene: this,
            x: w - 152,
            y: footerY,
            width: 240,
            height: 84,
            component: config.ui.components.secondaryButton,
            label: soundLabel(),
            fontFamily: font,
            fontSize: Math.max(14, config.ui.components.secondaryButton.fontSize - 2),
            iconKey: soundIconKey(),
            iconSize: 24,
            onClick: () => {
                AudioManager.unlock();
                GameStore.toggleSound();
                AudioManager.syncSoundState(this, config);
                AudioManager.playSfx(this, 'sfx_ui_tap');
                soundBtn.setLabel(soundLabel());
                if (soundBtn.icon) {
                    soundBtn.icon.setTexture(soundIconKey());
                }
            }
        });
        soundBtn.container.setDepth(21);

        // 4. Scrollable Dynamic Order List (hardware-clipped via dedicated Camera viewport)
        const cardH = 196;
        const cardGap = 20;
        let currentY = cardH / 2 + 12;

        // Pre-build scrollbar chrome before creating listContainer
        const estimatedTotal = config.tasks.length * (cardH + cardGap);
        this.maxScroll = Math.max(0, estimatedTotal - cardGap + 14 - viewportHeight);
        this.scrollThumb = undefined;

        if (this.maxScroll > 0) {
            const trackX = w - 16;
            const trackHeight = viewportHeight - 16;
            const thumbHeight = Math.max(56, Math.round((viewportHeight / estimatedTotal) * trackHeight));
            this.scrollTrackTop = listTop + 8 + thumbHeight / 2;
            this.scrollThumbRange = Math.max(1, trackHeight - thumbHeight);

            this.add
                .rectangle(trackX, listTop + viewportHeight / 2, 10, trackHeight, hexToNumber(p.ink), 0.35)
                .setDepth(14);
            this.scrollThumb = this.add
                .rectangle(trackX, this.scrollTrackTop, 10, thumbHeight, hexToNumber(p.accent))
                .setStrokeStyle(2, hexToNumber(p.ink))
                .setDepth(15);

            // Subtle two-step bottom fade edge above footer
            this.add
                .rectangle(w / 2, listBottom - 18, w, 16, hexToNumber(p.bgStage), 0.16)
                .setDepth(16);
            this.add
                .rectangle(w / 2, listBottom - 6, w, 12, hexToNumber(p.bgStage), 0.34)
                .setDepth(16);
        }

        const chromeObjects = [...this.children.list];

        this.listContainer = this.add.container(0, 0).setDepth(2);
        config.tasks.forEach((task, idx) => {
            const cardContainer = this.buildOrderTicket(task, idx, w / 2 - 8, currentY, cardH);
            this.listContainer.add(cardContainer);
            currentY += cardH + cardGap;
        });

        const totalContentHeight = Math.max(0, currentY - cardGap + 14);
        this.maxScroll = Math.max(0, totalContentHeight - viewportHeight);

        this.cameras.main.ignore(this.listContainer);
        this.listCam = this.cameras.add(0, listTop, w, viewportHeight);
        this.listCam.setScroll(0, 0);
        this.listCam.ignore(chromeObjects);

        // Scroll support (wheel + touch drag)
        const onWheel = (_pointer: unknown, _objs: unknown, _dx: number, dy: number) => {
            if (this.maxScroll <= 0) return;
            this.applyScroll(this.scrollY + dy * 0.6);
        };

        const onPointerDown = (pointer: Phaser.Input.Pointer) => {
            if (pointer.y < this.listTopBound || pointer.y > this.listBottomBound) return;
            this.isDragging = true;
            this.dragDistance = 0;
            this.dragStartY = pointer.y;
            this.lastPointerY = pointer.y;
            this.lastMoveTime = performance.now();
            this.scrollVelocity = 0;
            this.dragStartScrollY = this.scrollY;
        };

        const onPointerMove = (pointer: Phaser.Input.Pointer) => {
            if (!this.isDragging || !pointer.isDown || this.maxScroll <= 0) return;
            const deltaY = pointer.y - this.dragStartY;
            this.dragDistance = Math.max(this.dragDistance, Math.abs(deltaY));
            const now = performance.now();
            const dt = Math.max(8, now - this.lastMoveTime);
            this.scrollVelocity = ((this.lastPointerY - pointer.y) / dt) * 16.67;
            this.lastPointerY = pointer.y;
            this.lastMoveTime = now;
            this.applyScroll(this.dragStartScrollY - deltaY);
        };

        const stopDrag = () => {
            if (!this.isDragging) return;
            this.isDragging = false;
            if (performance.now() - this.lastMoveTime > 90) {
                this.scrollVelocity = 0;
            }
        };

        this.input.on('wheel', onWheel);
        this.input.on('pointerdown', onPointerDown);
        this.input.on('pointermove', onPointerMove);
        this.input.on('pointerup', stopDrag);
        this.input.on('pointercancel', stopDrag);
        this.input.on('gameout', stopDrag);

        const onKeyDown = (ev: KeyboardEvent) => {
            if (ev.key === 'Escape') {
                AudioManager.playSfx(this, 'sfx_ui_tap');
                this.scene.start('TitleScene');
            } else if (ev.key === 'ArrowDown' && this.maxScroll > 0) {
                this.applyScroll(this.scrollY + 120);
            } else if (ev.key === 'ArrowUp' && this.maxScroll > 0) {
                this.applyScroll(this.scrollY - 120);
            }
        };
        this.input.keyboard?.on('keydown', onKeyDown);

        this.events.once('shutdown', () => {
            this.input.off('wheel', onWheel);
            this.input.off('pointerdown', onPointerDown);
            this.input.off('pointermove', onPointerMove);
            this.input.off('pointerup', stopDrag);
            this.input.off('pointercancel', stopDrag);
            this.input.off('gameout', stopDrag);
            this.input.keyboard?.off('keydown', onKeyDown);
            if (this.listCam) {
                this.cameras.remove(this.listCam);
                this.listCam = undefined;
            }
            this.scrollThumb = undefined;
            this.isDragging = false;
            this.scrollVelocity = 0;
        });
    }

    public update(_time: number, delta: number): void {
        if (this.isDragging || this.maxScroll <= 0) return;
        if (Math.abs(this.scrollVelocity) < 0.25) {
            this.scrollVelocity = 0;
            return;
        }
        const frameScale = Math.min(2.5, delta / 16.67);
        const prevScroll = this.scrollY;
        this.applyScroll(this.scrollY + this.scrollVelocity * frameScale);
        if (this.scrollY === prevScroll) {
            this.scrollVelocity = 0;
            return;
        }
        this.scrollVelocity *= Math.pow(0.92, frameScale);
    }

    private applyScroll(nextScroll: number): void {
        this.scrollY = Math.max(0, Math.min(this.maxScroll, nextScroll));
        if (this.listCam) {
            this.listCam.scrollY = this.scrollY;
        }
        if (this.scrollThumb && this.maxScroll > 0) {
            const ratio = this.scrollY / this.maxScroll;
            this.scrollThumb.y = this.scrollTrackTop + ratio * this.scrollThumbRange;
        }
    }

    private buildOrderTicket(
        task: TaskDef,
        index: number,
        centerX: number,
        centerY: number,
        height: number
    ): GameObjects.Container {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const bodyFont = resolveBodyFontFamily(config);
        const isDone = GameStore.isTaskCompleted(task.id);
        const isUnlocked = GameStore.isTaskUnlocked(task, index);

        const firstWave = task.waves[0];
        const enemy = config.enemies.find((e) => e.id === firstWave.enemyId) ?? config.enemies[0];
        const totalHp = task.waves.reduce((sum, w) => {
            const e = config.enemies.find((en) => en.id === w.enemyId) ?? config.enemies[0];
            return sum + Math.max(1, Math.round(e.maxHp * w.hpMultiplier));
        }, 0);

        const container = this.add.container(centerX, centerY);
        const ticketWidth = 644;
        const panelBg = createPanel(this, 0, 0, ticketWidth, height, config.ui.components.panel);

        if (isDone) {
            panelBg.setTint(hexToNumber(p.ticketDoneTint));
        } else if (!isUnlocked) {
            panelBg.setTint(hexToNumber(p.ticketLockedTint));
            container.setAlpha(0.75);
        }
        container.add(panelBg);

        // Left menu icon box
        const minimal = config.ui.layout.orderBoard.minimalTickets;
        const iconBox = this.add
            .rectangle(-248, 0, 112, 112, hexToNumber(p.secondary))
            .setStrokeStyle(4, hexToNumber(p.ink));
        const menuSprite = this.add.image(-248, 0, task.menuIconKey).setDisplaySize(86, 86);
        container.add([iconBox, menuSprite]);

        if (minimal) {
            // Minimal icon-first ticket: Menu Icon | Title + Stars | Enemy Mini-Sprite | Big Play CTA
            const titleTxt = this.add
                .text(-174, -22, `${task.menuName}`, {
                    fontFamily: font,
                    fontSize: '21px',
                    fontStyle: 'bold',
                    color: p.textPrimary,
                    wordWrap: { width: 236 }
                })
                .setOrigin(0, 0.5);
            container.add(titleTxt);

            if (config.ui.layout.orderBoard.showDifficultyStars) {
                const maxStars = Math.max(3, task.difficulty);
                for (let s = 0; s < maxStars; s++) {
                    const starKey =
                        s < task.difficulty ? config.ui.icons.starFilled : config.ui.icons.starEmpty;
                    const starImg = this.add
                        .image(-160 + s * 28, 30, starKey)
                        .setDisplaySize(24, 24);
                    container.add(starImg);
                }
            }

            if (config.ui.layout.orderBoard.showEnemyPreview) {
                const enemyBadge = this.add
                    .rectangle(106, 0, 74, 74, hexToNumber(p.bgStage), 0.16)
                    .setStrokeStyle(3, hexToNumber(p.ink));
                const previewSprite = createEntityDisplay(this, 106, 0, enemy.spriteKey, 60, 60, false);
                container.add([enemyBadge, previewSprite]);
            }
        } else {
            // Full detailed ticket layout (legacy / Dev Studio toggle)
            const titlePrefix = `#${task.levelNumber} `;
            const titleTxt = this.add
                .text(-174, -44, `${titlePrefix}${task.menuName}`, {
                    fontFamily: font,
                    fontSize: '22px',
                    fontStyle: 'bold',
                    color: p.textPrimary,
                    wordWrap: { width: 326 }
                })
                .setOrigin(0, 0.5);
            container.add(titleTxt);

            if (config.ui.layout.orderBoard.showEnemyPreview) {
                const previewSprite = createEntityDisplay(this, -158, 2, enemy.spriteKey, 36, 36, false);
                const enemyLabel = formatCopy(config.ui.copy.taskEnemyFormat, { enemyName: enemy.name });
                const waveSuffix =
                    task.waves.length > 1
                        ? ` • ${formatCopy(config.ui.copy.taskWaveFormat, { waves: task.waves.length })}`
                        : '';
                const enemyTxt = this.add
                    .text(-132, 2, `${enemyLabel}${waveSuffix}`, {
                        fontFamily: bodyFont,
                        fontSize: '16px',
                        fontStyle: 'bold',
                        color: p.textMuted,
                        wordWrap: { width: 280 }
                    })
                    .setOrigin(0, 0.5);
                container.add([previewSprite, enemyTxt]);
            }

            // Difficulty Stars + Enemy HP + Optional Reward Points
            let metaX = -174;
            if (config.ui.layout.orderBoard.showDifficultyStars) {
                const maxStars = Math.max(3, task.difficulty);
                for (let s = 0; s < maxStars; s++) {
                    const starKey =
                        s < task.difficulty ? config.ui.icons.starFilled : config.ui.icons.starEmpty;
                    const starImg = this.add.image(metaX + 12 + s * 24, 44, starKey).setDisplaySize(22, 22);
                    container.add(starImg);
                }
                metaX += maxStars * 24 + 10;
            }

            const hpStr = formatCopy(config.ui.copy.taskHpFormat, { maxHp: totalHp });
            const bestRes = isDone ? GameStore.getBestTaskResult(task.id) : undefined;
            const ptsStr = bestRes
                ? ` • ${bestRes.score} ${config.ui.copy.receiptLabels.scoreUnit}`
                : config.ui.layout.orderBoard.showRewardPoints && task.rewardPoints > 0
                  ? ` • ${task.rewardPoints} ${config.ui.copy.receiptLabels.scoreUnit}`
                  : '';
            const metaTxt = this.add
                .text(metaX, 44, `${hpStr}${ptsStr}`, {
                    fontFamily: font,
                    fontSize: '16px',
                    fontStyle: 'bold',
                    color: p.primaryDark,
                    wordWrap: { width: Math.max(120, 154 - metaX) }
                })
                .setOrigin(0, 0.5);
            container.add(metaTxt);
        }

        // Right CTA Pill (Unified 9-slice tactile button matching game-wide button language)
        const ctaLabel = !isUnlocked
            ? config.ui.copy.taskCtaLocked
            : isDone
              ? config.ui.copy.taskCtaReplay
              : config.ui.copy.taskCtaPlay;

        const ctaBtn = createNineSliceButton({
            scene: this,
            x: 236,
            y: isDone ? 18 : 0,
            width: 152,
            height: isDone ? 74 : 84,
            component: isDone || !isUnlocked
                ? config.ui.components.secondaryButton
                : config.ui.components.primaryButton,
            label: ctaLabel,
            fontFamily: font,
            fontSize: Math.max(14, (isDone || !isUnlocked ? config.ui.components.secondaryButton.fontSize : config.ui.components.primaryButton.fontSize) - (isDone || !isUnlocked ? 2 : 5)),
            onClick: () => {
                if (!isUnlocked || this.dragDistance > 12) return;
                const ptr = this.input.activePointer;
                if (ptr.y < this.listTopBound || ptr.y > this.listBottomBound) return;
                AudioManager.unlock();
                AudioManager.playSfx(this, 'sfx_ui_tap');
                this.scene.start('BattleScene', { taskId: task.id });
            }
        });
        if (!isUnlocked) {
            ctaBtn.setEnabled(false);
        } else if (isDone) {
            ctaBtn.setTintColor(p.success);
            ctaBtn.labelText.setColor(p.ink);
        }
        container.add(ctaBtn.container);

        if (isDone) {
            const doneBadgeBg = this.add
                .rectangle(236, -54, 136, 28, hexToNumber(p.success))
                .setStrokeStyle(2, hexToNumber(p.ink));
            const checkImg = this.add.image(186, -54, config.ui.icons.check).setDisplaySize(18, 18);
            const doneBadgeTxt = this.add
                .text(246, -54, config.ui.copy.taskCtaDone, {
                    fontFamily: font,
                    fontSize: '14px',
                    fontStyle: 'bold',
                    color: p.ink
                })
                .setOrigin(0.5);
            container.add([doneBadgeBg, checkImg, doneBadgeTxt]);
        }

        if (isUnlocked) {
            container.setSize(ticketWidth, height);
            container.setInteractive({ useHandCursor: true });

            container.on('pointerup', (pointer: Phaser.Input.Pointer) => {
                if (this.dragDistance > 12) return;
                if (pointer.y < this.listTopBound || pointer.y > this.listBottomBound) return;
                AudioManager.unlock();
                AudioManager.playSfx(this, 'sfx_ui_tap');
                this.scene.start('BattleScene', { taskId: task.id });
            });
        }

        return container;
    }
}
