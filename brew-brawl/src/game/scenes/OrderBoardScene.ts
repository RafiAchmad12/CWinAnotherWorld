import { Cameras, GameObjects, Scene } from 'phaser';
import { formatCopy, hexToNumber } from '../config/ConfigLoader';
import {
    createAtmosphereVignette,
    createBeveledBadge,
    createUnitPortrait,
    createFocusRing,
    createNineSliceButton,
    createPanel,
    createPixelSceneBackdrop,
    fadeInScene,
    pickReadableTextColor,
    onTap,
    prefersReducedMotion,
    resolveBodyFontFamily,
    resolveFontFamily,
    shiftColorNumber,
    triggerHaptic
} from '../graphics/ThemedUI';
import { addDecorations } from '../graphics/ComponentSlots';
import { canShowStageMap, StageMap } from '../graphics/StageMap';
import { AudioManager } from '../systems/AudioManager';
import { GameStore } from '../systems/GameStore';
import { musicHeat } from '../systems/MusicDirector';
import type { TaskDef } from '../types/config';

interface TicketEntry {
    task: TaskDef;
    index: number;
    unlocked: boolean;
    centerY: number;
    isRecommended: boolean;
    /** Built when the ticket first scrolls into view, so long lists open fast. */
    view?: { container: GameObjects.Container; focusRing: GameObjects.Graphics };
}

const TICKET_HEIGHT = 196;

export class OrderBoardScene extends Scene {
    private listContainer!: GameObjects.Container;
    private listCam?: Cameras.Scene2D.Camera;
    private scrollThumb?: GameObjects.Rectangle;
    private topFadeEdge?: GameObjects.Rectangle;
    private bottomFadeEdge?: GameObjects.Rectangle;
    private scrollTrackTop = 0;
    private scrollThumbRange = 0;
    private listTopBound = 186;
    private listBottomBound = 1146;
    private viewportHeight = 800;
    private scrollY = 0;
    private maxScroll = 0;
    private isDragging = false;
    private dragDistance = 0;
    private dragStartY = 0;
    private dragStartScrollY = 0;
    private lastPointerY = 0;
    private lastMoveTime = 0;
    private scrollVelocity = 0;
    private isLaunching = false;
    private stageMap?: StageMap;
    private ticketEntries: TicketEntry[] = [];
    private focusedTicketIdx = -1;

    constructor() {
        super('OrderBoardScene');
    }

    /** Level the player is looking at; kept when the Studio reloads this scene. */
    public focusTaskId?: string;

    public init(data?: { focusTaskId?: string }): void {
        this.focusTaskId = data?.focusTaskId;
    }

    public create(): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;
        const safe = GameStore.getSafeInsets();
        const font = resolveFontFamily(config);
        const bodyFont = resolveBodyFontFamily(config);
        const reducedMotion = prefersReducedMotion();

        this.cameras.main.setBackgroundColor(config.render.backgroundColor);
        fadeInScene(this, config, 150);
        const next = config.tasks.find((t) => !GameStore.isTaskCompleted(t.id)) ?? config.tasks[0];
        AudioManager.setMusicHeat(musicHeat(config, next));
        AudioManager.startBgm(this, config.ui.sceneAssets.boardBgm, config);
        const { boardBg } = config.ui.sceneAssets;

        this.maxScroll = 0;
        this.isLaunching = false;
        this.stageMap = undefined;
        if (canShowStageMap(this, config)) {
            createPixelSceneBackdrop(this, boardBg, config);
            this.stageMap = new StageMap(this, {
                startTaskId: this.focusTaskId,
                onExit: () => this.scene.start('TitleScene'),
                onSelect: (taskId) => (this.focusTaskId = taskId)
            });
            addDecorations(this, config, 'board');
            return;
        }

        const listTop = 186 + safe.top;
        const listBottom = h - 134 - safe.bottom;
        const viewportHeight = Math.max(240, listBottom - listTop);
        this.listTopBound = listTop;
        this.listBottomBound = listBottom;
        this.viewportHeight = viewportHeight;
        this.scrollY = 0;
        this.isDragging = false;
        this.dragDistance = 0;
        this.scrollVelocity = 0;
        this.ticketEntries = [];
        this.focusedTicketIdx = -1;

        // 1. Backdrop + subtle atmosphere vignette
        createPixelSceneBackdrop(this, boardBg, config);
        createAtmosphereVignette(this, 13, 0.2);

        // 2. Header Backdrop Strip & Panel
        this.add
            .rectangle(w / 2, listTop / 2, w, listTop, hexToNumber(p.bgStage))
            .setDepth(18);
        this.add.rectangle(w / 2, listTop - 2, w, 4, hexToNumber(p.ink)).setDepth(19);

        const headerY = 94 + safe.top;
        this.add
            .rectangle(w / 2 + 4, headerY + 5, 668, 136, hexToNumber(p.ink), 0.35)
            .setDepth(19.5);
        createPanel(this, w / 2, headerY, 668, 136, config.ui.components.panel).setDepth(20);

        const hasHint = Boolean(config.ui.copy.taskBoardHint.trim());
        this.add
            .text(56, hasHint ? headerY - 16 : headerY, config.ui.copy.taskBoardTitle, {
                fontFamily: font,
                fontSize: '26px',
                fontStyle: 'bold',
                color: p.primaryDark,
                wordWrap: { width: 420 }
            })
            .setOrigin(0, 0.5)
            .setDepth(21);

        if (hasHint) {
            this.add
                .text(56, headerY + 20, config.ui.copy.taskBoardHint, {
                    fontFamily: bodyFont,
                    fontSize: '15px',
                    fontStyle: 'bold',
                    color: p.textMuted,
                    wordWrap: { width: 420 }
                })
                .setOrigin(0, 0.5)
                .setDepth(21);
        }

        const doneCount = config.tasks.filter((t) => GameStore.isTaskCompleted(t.id)).length;
        const allDone = config.tasks.length > 0 && doneCount >= config.tasks.length;
        const progressStr = formatCopy(config.ui.copy.taskProgressFormat, {
            done: doneCount,
            total: config.tasks.length
        });
        const progFill = allDone ? p.success : p.accent;
        const progBadge = createBeveledBadge({
            scene: this,
            x: 590,
            y: headerY,
            width: 168,
            height: 58,
            fillHex: progFill,
            inkHex: p.ink,
            text: progressStr,
            textColorHex: pickReadableTextColor(progFill, p.textLight, p.ink),
            fontFamily: font,
            fontSize: 18,
            iconKey: allDone ? config.ui.icons.check : config.ui.icons.starFilled,
            iconSize: 22,
            shadowOffset: 3
        });
        progBadge.container.setDepth(22);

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
            focusColorHex: p.accent,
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
            focusColorHex: p.accent,
            onClick: () => {
                AudioManager.unlock();
                GameStore.toggleSound();
                AudioManager.syncSoundState(this, config);
                AudioManager.playSfx(this, 'sfx_ui_toggle');
                soundBtn.setLabel(soundLabel());
                if (soundBtn.icon) {
                    soundBtn.icon.setTexture(soundIconKey());
                }
            }
        });
        soundBtn.container.setDepth(21);

        // 4. Scrollable Dynamic Order List (hardware-clipped via dedicated Camera viewport)
        const cardH = TICKET_HEIGHT;
        const cardGap = 20;
        let currentY = cardH / 2 + 16;

        // Pre-build scrollbar chrome before creating listContainer
        const estimatedTotal = config.tasks.length * (cardH + cardGap) + 16;
        this.maxScroll = Math.max(0, estimatedTotal - cardGap + 14 - viewportHeight);
        this.scrollThumb = undefined;
        this.topFadeEdge = undefined;
        this.bottomFadeEdge = undefined;

        if (this.maxScroll > 0) {
            const trackX = w - 15;
            const trackHeight = viewportHeight - 20;
            const thumbHeight = Math.max(56, Math.round((viewportHeight / estimatedTotal) * trackHeight));
            this.scrollTrackTop = listTop + 10 + thumbHeight / 2;
            this.scrollThumbRange = Math.max(1, trackHeight - thumbHeight);

            this.add
                .rectangle(trackX, listTop + viewportHeight / 2, 10, trackHeight, hexToNumber(p.ink), 0.42)
                .setStrokeStyle(2, hexToNumber(p.ink))
                .setDepth(14);
            this.scrollThumb = this.add
                .rectangle(trackX, this.scrollTrackTop, 10, thumbHeight, hexToNumber(p.accent))
                .setStrokeStyle(2, hexToNumber(p.ink))
                .setDepth(15);

            // Dynamic top & bottom scroll-edge depth indicators
            this.topFadeEdge = this.add
                .rectangle(w / 2, listTop + 8, w, 16, hexToNumber(p.ink), 0.28)
                .setDepth(16)
                .setVisible(false);
            this.bottomFadeEdge = this.add
                .rectangle(w / 2, listBottom - 8, w, 16, hexToNumber(p.ink), 0.28)
                .setDepth(16)
                .setVisible(true);
        }

        const chromeObjects = [...this.children.list];

        this.listContainer = this.add.container(0, 0).setDepth(2);

        if (config.tasks.length === 0) {
            const emptyPanel = createPanel(this, w / 2, viewportHeight / 2, 560, 180, config.ui.components.panel);
            const emptyText = this.add
                .text(w / 2, viewportHeight / 2, config.ui.copy.emptyPileText, {
                    fontFamily: font,
                    fontSize: '20px',
                    fontStyle: 'bold',
                    color: p.textMuted,
                    align: 'center'
                })
                .setOrigin(0.5);
            this.listContainer.add([emptyPanel, emptyText]);
        } else {
            // Identify the first unlocked, uncompleted task as the "Up Next" featured ticket
            const nextRecommendedId = config.tasks.find(
                (t, i) => !GameStore.isTaskCompleted(t.id) && GameStore.isTaskUnlocked(t, i)
            )?.id;

            config.tasks.forEach((task, idx) => {
                this.ticketEntries.push({
                    task,
                    index: idx,
                    unlocked: GameStore.isTaskUnlocked(task, idx),
                    centerY: currentY,
                    isRecommended: task.id === nextRecommendedId
                });
                currentY += cardH + cardGap;
            });
        }

        const totalContentHeight = Math.max(0, currentY - cardGap + 18);
        this.maxScroll = Math.max(0, totalContentHeight - viewportHeight);

        this.syncVisibleTickets();
        if (!reducedMotion) {
            // Subtle staggered entrance on first load
            this.ticketEntries.slice(0, 5).forEach((entry, idx) => {
                const container = entry.view?.container;
                if (!container) return;
                container.setAlpha(0).setX(w / 2 - 28);
                this.tweens.add({
                    targets: container,
                    x: w / 2 - 8,
                    alpha: entry.unlocked ? 1 : 0.78,
                    delay: idx * 35,
                    duration: 170,
                    ease: 'Cubic.easeOut'
                });
            });
        }
        addDecorations(this, config, 'board');

        this.cameras.main.ignore(this.listContainer);
        this.listCam = this.cameras.add(0, listTop, w, viewportHeight);
        this.listCam.setScroll(0, 0);
        this.listCam.ignore(chromeObjects);

        // Scroll support (wheel + touch drag)
        const onWheel = (_pointer: unknown, _objs: unknown, _dx: number, dy: number) => {
            if (this.maxScroll <= 0) return;
            this.applyScroll(this.scrollY + dy * 0.65);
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
        this.input.on('gameout', stopDrag);

        const moveFocus = (delta: number) => {
            const unlocked = this.ticketEntries.filter((e) => e.unlocked);
            if (unlocked.length === 0) return;
            if (this.focusedTicketIdx < 0) {
                this.setFocusedTicket(unlocked[0].index);
                return;
            }
            const curPos = unlocked.findIndex((e) => e.index === this.focusedTicketIdx);
            const nextPos = Math.max(0, Math.min(unlocked.length - 1, (curPos < 0 ? 0 : curPos) + delta));
            this.setFocusedTicket(unlocked[nextPos].index);
        };

        const onKeyDown = (ev: KeyboardEvent) => {
            if (ev.key === 'Escape') {
                AudioManager.playSfx(this, 'sfx_ui_tap');
                this.scene.start('TitleScene');
            } else if (ev.key === 'ArrowDown') {
                ev.preventDefault();
                AudioManager.playSfx(this, 'sfx_ui_tap');
                moveFocus(1);
            } else if (ev.key === 'ArrowUp') {
                ev.preventDefault();
                AudioManager.playSfx(this, 'sfx_ui_tap');
                moveFocus(-1);
            } else if ((ev.key === 'Enter' || ev.key === ' ') && this.focusedTicketIdx >= 0) {
                ev.preventDefault();
                const focused = this.ticketEntries[this.focusedTicketIdx];
                if (focused?.unlocked && focused.view) {
                    this.launchOrder(focused.task, focused.view.container);
                }
            }
        };
        this.input.keyboard?.on('keydown', onKeyDown);

        this.events.once('shutdown', () => {
            this.input.off('wheel', onWheel);
            this.input.off('pointerdown', onPointerDown);
            this.input.off('pointermove', onPointerMove);
            this.input.off('pointerup', stopDrag);
            this.input.off('gameout', stopDrag);
            this.input.keyboard?.off('keydown', onKeyDown);
            if (this.listCam) {
                this.cameras.remove(this.listCam);
                this.listCam = undefined;
            }
            this.scrollThumb = undefined;
            this.topFadeEdge = undefined;
            this.bottomFadeEdge = undefined;
            this.ticketEntries = [];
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

    private setFocusedTicket(index: number): void {
        this.focusedTicketIdx = index;
        for (const entry of this.ticketEntries) {
            entry.view?.focusRing.setVisible(entry.index === index);
        }
        const focused = this.ticketEntries[index];
        if (!focused || this.maxScroll <= 0) return;
        const margin = 124;
        if (focused.centerY - margin < this.scrollY) {
            this.applyScroll(focused.centerY - margin);
        } else if (focused.centerY + margin > this.scrollY + this.viewportHeight) {
            this.applyScroll(focused.centerY + margin - this.viewportHeight);
        }
    }

    private syncVisibleTickets(): void {
        const margin = 220;
        const keep = margin + this.viewportHeight;
        for (const entry of this.ticketEntries) {
            const within = (reach: number) =>
                entry.centerY > this.scrollY - reach && entry.centerY < this.scrollY + this.viewportHeight + reach;
            const inView = within(margin);
            // Far tickets are let go: hundreds of levels must not all stay in memory
            if (entry.view && !within(keep)) {
                entry.view.container.destroy(true);
                entry.view = undefined;
            }
            if (inView && !entry.view) {
                entry.view = this.buildOrderTicket(entry, this.scale.width / 2 - 8, TICKET_HEIGHT);
                entry.view.focusRing.setVisible(entry.index === this.focusedTicketIdx);
                this.listContainer.add(entry.view.container);
            }
            entry.view?.container.setVisible(inView);
        }
    }

    private applyScroll(nextScroll: number): void {
        this.scrollY = Math.max(0, Math.min(this.maxScroll, nextScroll));
        this.syncVisibleTickets();
        if (this.listCam) {
            this.listCam.scrollY = this.scrollY;
        }
        if (this.scrollThumb && this.maxScroll > 0) {
            const ratio = this.scrollY / this.maxScroll;
            this.scrollThumb.y = this.scrollTrackTop + ratio * this.scrollThumbRange;
        }
        if (this.topFadeEdge) {
            this.topFadeEdge.setVisible(this.scrollY > 8);
        }
        if (this.bottomFadeEdge) {
            this.bottomFadeEdge.setVisible(this.scrollY < this.maxScroll - 8);
        }
    }

    /** True once a level was chosen and its opening animation runs. */
    public isBusy(): boolean {
        return this.isLaunching || Boolean(this.stageMap?.entering);
    }

    private launchOrder(task: TaskDef, ticketContainer: GameObjects.Container): void {
        if (this.isLaunching) return;
        this.isLaunching = true;
        const config = GameStore.getConfig();
        AudioManager.unlock();
        AudioManager.playSfx(this, 'sfx_whoosh');
        triggerHaptic(config, 14);

        if (prefersReducedMotion()) {
            this.scene.start('BattleScene', { taskId: task.id });
            return;
        }

        this.tweens.add({
            targets: ticketContainer,
            scaleX: 1.03,
            scaleY: 0.96,
            duration: 95,
            ease: 'Quad.easeOut',
            onComplete: () => {
                if (!this.scene.isActive()) return;
                this.scene.start('BattleScene', { taskId: task.id });
            }
        });
    }

    private drawPixelPadlock(
        x: number,
        y: number,
        bodyColor: number,
        inkColor: number
    ): GameObjects.Graphics {
        const g = this.add.graphics();
        // Shackle
        g.fillStyle(inkColor, 1);
        g.fillRect(x - 9, y - 14, 18, 12);
        g.fillStyle(bodyColor, 1);
        g.fillRect(x - 6, y - 11, 12, 9);
        g.fillStyle(inkColor, 1);
        g.fillRect(x - 3, y - 8, 6, 6);
        // Body
        g.fillStyle(inkColor, 1);
        g.fillRect(x - 13, y - 3, 26, 20);
        g.fillStyle(bodyColor, 1);
        g.fillRect(x - 10, y, 20, 14);
        // Keyhole
        g.fillStyle(inkColor, 1);
        g.fillRect(x - 2, y + 4, 4, 7);
        return g;
    }

    private buildOrderTicket(entry: TicketEntry, centerX: number, height: number): NonNullable<TicketEntry['view']> {
        const { task, index, centerY, isRecommended } = entry;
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
        const inkNum = hexToNumber(p.ink);

        // Grounded drop shadow under ticket
        const ticketShadow = this.add.rectangle(4, 6, ticketWidth, height, inkNum, 0.36);
        const panelBg = createPanel(this, 0, 0, ticketWidth, height, config.ui.components.panel);

        if (isDone) {
            panelBg.setTint(hexToNumber(p.ticketDoneTint));
        } else if (!isUnlocked) {
            panelBg.setTint(hexToNumber(p.ticketLockedTint));
            container.setAlpha(0.78);
        }
        container.add([ticketShadow, panelBg]);

        // Status accent stripe along left inner rim (unmistakable state coding: gold / green / muted)
        const stripeColorHex = !isUnlocked
            ? p.textMuted
            : isDone
              ? p.success
              : isRecommended
                ? p.accent
                : p.primary;
        const statusStripe = this.add
            .rectangle(-ticketWidth / 2 + 13, 0, 10, height - 28, hexToNumber(stripeColorHex))
            .setStrokeStyle(2, inkNum);
        container.add(statusStripe);

        // Keyboard focus ring
        const focusRing = createFocusRing(this, ticketWidth, height, p.accent, p.ink);
        container.add(focusRing);

        // Left menu icon box with inner bevel + top shine
        const minimal = config.ui.layout.orderBoard.minimalTickets;
        const iconFillNum = hexToNumber(p.secondary);
        const iconShadow = this.add.rectangle(-242, 4, 112, 112, inkNum, 0.25);
        const iconBox = this.add.rectangle(-246, 0, 112, 112, iconFillNum).setStrokeStyle(4, inkNum);
        const iconHi = this.add.rectangle(-246, -50, 102, 5, shiftColorNumber(iconFillNum, 0.38), 0.72);
        const menuSprite = this.add.image(-246, 0, task.menuIconKey).setDisplaySize(86, 86);
        if (!isUnlocked) {
            menuSprite.setAlpha(0.55);
        }
        container.add([iconShadow, iconBox, iconHi, menuSprite]);

        // Subtle order number tag on top-left corner of icon frame
        const numFill = isDone ? p.success : isUnlocked ? p.accent : p.textMuted;
        const numBadge = this.add
            .rectangle(-286, -42, 40, 26, hexToNumber(numFill))
            .setStrokeStyle(3, inkNum);
        const numTxt = this.add
            .text(-286, -42, `#${task.levelNumber}`, {
                fontFamily: font,
                fontSize: '13px',
                fontStyle: 'bold',
                color: pickReadableTextColor(numFill, p.textLight, p.ink)
            })
            .setOrigin(0.5);
        container.add([numBadge, numTxt]);

        if (!isUnlocked) {
            const padlock = this.drawPixelPadlock(-246, 4, hexToNumber(p.secondary), inkNum);
            container.add(padlock);
        }

        const bestRes = isDone ? GameStore.getBestTaskResult(task.id) : undefined;

        if (minimal) {
            // Minimal icon-first ticket: Menu Icon | Title + Stars (+ Best Score) | Enemy Mini-Sprite | Big Play CTA
            const titleTxt = this.add
                .text(-172, -26, `${task.menuName}`, {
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
                    const starImg = this.add.image(-158 + s * 28, 22, starKey).setDisplaySize(24, 24);
                    container.add(starImg);
                }
            }

            if (bestRes) {
                const bestTxt = this.add
                    .text(-172, 56, `${bestRes.score} ${config.ui.copy.receiptLabels.scoreUnit}`, {
                        fontFamily: font,
                        fontSize: '15px',
                        fontStyle: 'bold',
                        color: p.primaryDark
                    })
                    .setOrigin(0, 0.5);
                container.add(bestTxt);
            } else if (task.waves.length > 1) {
                const waveTxt = this.add
                    .text(-172, 56, formatCopy(config.ui.copy.taskWaveFormat, { waves: task.waves.length }), {
                        fontFamily: bodyFont,
                        fontSize: '15px',
                        fontStyle: 'bold',
                        color: p.textMuted
                    })
                    .setOrigin(0, 0.5);
                container.add(waveTxt);
            }

            if (config.ui.layout.orderBoard.showEnemyPreview) {
                const enemyBadge = this.add
                    .rectangle(104, 0, 78, 78, hexToNumber(p.bgStage), 0.16)
                    .setStrokeStyle(3, inkNum);
                const previewSprite = createUnitPortrait(this, 104, 0, enemy.spriteKey, 62, config, false);
                if (!isUnlocked) {
                    previewSprite.setAlpha(0.5);
                }
                container.add([enemyBadge, previewSprite]);
            }
        } else {
            // Full detailed ticket layout (legacy / Studio toggle)
            const titleTxt = this.add
                .text(-172, -44, `#${task.levelNumber} ${task.menuName}`, {
                    fontFamily: font,
                    fontSize: '22px',
                    fontStyle: 'bold',
                    color: p.textPrimary,
                    wordWrap: { width: 326 }
                })
                .setOrigin(0, 0.5);
            container.add(titleTxt);

            if (config.ui.layout.orderBoard.showEnemyPreview) {
                const previewSprite = createUnitPortrait(this, -156, 2, enemy.spriteKey, 36, config, false);
                const enemyLabel = formatCopy(config.ui.copy.taskEnemyFormat, { enemyName: enemy.name });
                const waveSuffix =
                    task.waves.length > 1
                        ? ` • ${formatCopy(config.ui.copy.taskWaveFormat, { waves: task.waves.length })}`
                        : '';
                const enemyTxt = this.add
                    .text(-130, 2, `${enemyLabel}${waveSuffix}`, {
                        fontFamily: bodyFont,
                        fontSize: '16px',
                        fontStyle: 'bold',
                        color: p.textMuted,
                        wordWrap: { width: 280 }
                    })
                    .setOrigin(0, 0.5);
                container.add([previewSprite, enemyTxt]);
            }

            let metaX = -172;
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
            x: 234,
            y: isDone ? 18 : 0,
            width: 152,
            height: isDone ? 74 : 84,
            component:
                isDone || !isUnlocked
                    ? config.ui.components.secondaryButton
                    : config.ui.components.primaryButton,
            label: ctaLabel,
            fontFamily: font,
            fontSize: Math.max(
                14,
                (isDone || !isUnlocked
                    ? config.ui.components.secondaryButton.fontSize
                    : config.ui.components.primaryButton.fontSize) -
                    (isDone || !isUnlocked ? 2 : 5)
            ),
            focusColorHex: p.accent,
            onClick: () => {
                if (!isUnlocked) {
                    AudioManager.playSfx(this, 'sfx_denied');
                    return;
                }
                if (this.dragDistance > 12) return;
                const ptr = this.input.activePointer;
                if (ptr.y < this.listTopBound || ptr.y > this.listBottomBound) return;
                this.launchOrder(task, container);
            }
        });
        if (!isUnlocked) {
            ctaBtn.setEnabled(false);
        } else if (isDone) {
            ctaBtn.setTintColor(p.success);
            ctaBtn.labelText.setColor(pickReadableTextColor(p.success, p.textLight, p.ink));
        }
        container.add(ctaBtn.container);

        if (isDone) {
            const doneBadge = createBeveledBadge({
                scene: this,
                x: 234,
                y: -52,
                width: 140,
                height: 32,
                fillHex: p.success,
                inkHex: p.ink,
                text: config.ui.copy.taskCtaDone,
                textColorHex: pickReadableTextColor(p.success, p.textLight, p.ink),
                fontFamily: font,
                fontSize: 14,
                iconKey: config.ui.icons.check,
                iconSize: 18,
                shadowOffset: 2
            });
            container.add(doneBadge.container);
        }

        container.setSize(ticketWidth, height);
        container.setInteractive({ useHandCursor: isUnlocked });

        if (isUnlocked) {
            container.on('pointerover', (pointer: Phaser.Input.Pointer) => {
                if (pointer.wasTouch || this.isDragging) return;
                focusRing.setVisible(true);
            });
            container.on('pointerout', () => {
                if (this.focusedTicketIdx !== index) {
                    focusRing.setVisible(false);
                }
            });
            onTap(container, (pointer) => {
                if (this.dragDistance > 12) return;
                if (pointer.y < this.listTopBound || pointer.y > this.listBottomBound) return;
                this.launchOrder(task, container);
            });
        } else {
            onTap(container, () => {
                if (this.dragDistance > 12) return;
                AudioManager.playSfx(this, 'sfx_denied');
                if (!prefersReducedMotion()) {
                    this.tweens.add({
                        targets: container,
                        x: centerX + 5,
                        duration: 45,
                        yoyo: true,
                        repeat: 2
                    });
                }
            });
        }

        return { container, focusRing };
    }
}
