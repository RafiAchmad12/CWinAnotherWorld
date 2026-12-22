import { GameObjects, Scene } from 'phaser';
import { hexToNumber } from '../config/ConfigLoader';
import { AudioManager } from '../systems/AudioManager';
import type { GameConfig } from '../types/config';
import {
    createBeveledBadge,
    createEntityDisplay,
    createNineSliceButton,
    createPanel,
    pickReadableTextColor,
    prefersReducedMotion,
    resolveBodyFontFamily,
    resolveFontFamily,
    shiftColorNumber
} from './ThemedUI';

export interface TutorialModalHandle {
    close: () => void;
}

interface TutorialSlide {
    title: string;
    body: string;
    tip: string;
    renderVisual: (
        scene: Scene,
        container: GameObjects.Container,
        config: GameConfig,
        font: string,
        reducedMotion: boolean
    ) => void;
}

function shortTagFromLabel(label: string, fallbackSymbol: string): string {
    const clean = label.replace(/\s+/g, ' ').trim();
    if (!clean) return fallbackSymbol;
    const firstWord = clean.split(' ')[0] ?? clean;
    return firstWord.slice(0, 4).toUpperCase();
}

function addIconOrBadge(
    scene: Scene,
    container: GameObjects.Container,
    x: number,
    y: number,
    textureKey: string,
    size: number,
    fallbackText: string,
    fallbackColorHex: string,
    font: string,
    inkHex: string,
    lightHex: string
): void {
    const boxSize = size + 26;
    const fillNum = hexToNumber(fallbackColorHex);
    const inkNum = hexToNumber(inkHex);

    const shadow = scene.add.rectangle(x + 3, y + 4, boxSize, boxSize, inkNum, 0.35);
    const box = scene.add.rectangle(x, y, boxSize, boxSize, fillNum).setStrokeStyle(4, inkNum);
    const hiStrip = scene.add
        .rectangle(x, y - boxSize / 2 + 5, boxSize - 10, 4, shiftColorNumber(fillNum, 0.34), 0.7)
        .setOrigin(0.5);
    const loStrip = scene.add
        .rectangle(x, y + boxSize / 2 - 5, boxSize - 10, 4, shiftColorNumber(fillNum, -0.28), 0.55)
        .setOrigin(0.5);

    container.add([shadow, box, hiStrip, loStrip]);

    if (textureKey && scene.textures.exists(textureKey)) {
        const img = scene.add.image(x, y, textureKey).setDisplaySize(size, size);
        container.add(img);
    } else {
        const textColor = pickReadableTextColor(fallbackColorHex, lightHex, inkHex);
        const lbl = scene.add
            .text(x, y, fallbackText, {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: textColor
            })
            .setOrigin(0.5);
        container.add(lbl);
    }
}

function buildTutorialSlides(config: GameConfig): TutorialSlide[] {
    const tutSlides = config.ui.copy.tutorialUi.slides;
    return [
        {
            title: tutSlides[0]?.title ?? '',
            body: tutSlides[0]?.body ?? '',
            tip: tutSlides[0]?.tip ?? '',
            renderVisual: (scene, container, cfg, font) => {
                const p = cfg.theme.palette;
                const task = cfg.tasks[0];
                const enemy = cfg.enemies[0];
                const inkNum = hexToNumber(p.ink);
                const stageNum = hexToNumber(p.bgStage);

                const heroShadow = scene.add.rectangle(-146, 4, 126, 126, inkNum, 0.35);
                const heroBox = scene.add
                    .rectangle(-150, 0, 126, 126, stageNum)
                    .setStrokeStyle(4, inkNum);
                const heroFloor = scene.add.rectangle(-150, 44, 118, 28, hexToNumber(p.bgFloor), 0.9);
                const heroSprite = createEntityDisplay(scene, -150, -4, cfg.hero.spriteKey, 86, 86, true);

                const vsTxt = scene.add
                    .text(-52, 0, '×', {
                        fontFamily: font,
                        fontSize: '30px',
                        fontStyle: 'bold',
                        color: p.accent,
                        stroke: p.ink,
                        strokeThickness: 6
                    })
                    .setOrigin(0.5);

                const enemyShadow = scene.add.rectangle(50, 4, 126, 126, inkNum, 0.35);
                const enemyBox = scene.add
                    .rectangle(46, 0, 126, 126, stageNum)
                    .setStrokeStyle(4, inkNum);
                const enemyFloor = scene.add.rectangle(46, 44, 118, 28, hexToNumber(p.bgFloor), 0.9);
                const enemySprite = createEntityDisplay(
                    scene,
                    46,
                    -4,
                    enemy?.spriteKey ?? cfg.hero.spriteKey,
                    86,
                    86,
                    true
                );

                const dropArrow = scene.add
                    .text(132, 0, '»', {
                        fontFamily: font,
                        fontSize: '30px',
                        fontStyle: 'bold',
                        color: p.textLight,
                        stroke: p.ink,
                        strokeThickness: 6
                    })
                    .setOrigin(0.5);

                container.add([
                    heroShadow,
                    heroBox,
                    heroFloor,
                    heroSprite,
                    vsTxt,
                    enemyShadow,
                    enemyBox,
                    enemyFloor,
                    enemySprite,
                    dropArrow
                ]);

                addIconOrBadge(
                    scene,
                    container,
                    206,
                    0,
                    task?.menuIconKey ?? '',
                    64,
                    shortTagFromLabel(cfg.ui.copy.receiptLabels.menu, '+'),
                    p.accent,
                    font,
                    p.ink,
                    p.textLight
                );
            }
        },
        {
            title: tutSlides[1]?.title ?? '',
            body: tutSlides[1]?.body ?? '',
            tip: tutSlides[1]?.tip ?? '',
            renderVisual: (scene, container, cfg, font, reducedMotion) => {
                const p = cfg.theme.palette;
                const icons = cfg.ui.icons;
                const vLabels = cfg.ui.copy.tutorialUi.visualLabels;
                const atkCard = cfg.cards.find((c) => c.category === 'ATTACK');
                const defCard = cfg.cards.find((c) => c.category === 'DEFEND');
                const healCard = cfg.cards.find((c) => c.effects.some((e) => e.type === 'HEAL'));
                const buffCard = cfg.cards.find((c) =>
                    c.effects.some((e) => e.type === 'BUFF_NEXT_ATTACK_MULTIPLIER')
                );
                const items: Array<{ x: number; key: string; code: string; label: string; color: string }> = [
                    {
                        x: -186,
                        key: atkCard?.iconKey ?? icons.energy,
                        code: shortTagFromLabel(vLabels.attack, '!'),
                        label: vLabels.attack,
                        color: p.cardAttack
                    },
                    {
                        x: -62,
                        key: defCard?.iconKey ?? icons.shield,
                        code: shortTagFromLabel(vLabels.block, '#'),
                        label: vLabels.block,
                        color: p.cardDefend
                    },
                    {
                        x: 62,
                        key: healCard?.iconKey ?? icons.energy,
                        code: shortTagFromLabel(vLabels.heal, '+'),
                        label: vLabels.heal,
                        color: p.cardUtility
                    },
                    {
                        x: 186,
                        key: buffCard?.iconKey ?? icons.buff,
                        code: shortTagFromLabel(vLabels.buff, '2x'),
                        label: vLabels.buff,
                        color: p.cardBuff
                    }
                ];

                const bodyFont = resolveBodyFontFamily(cfg);
                items.forEach((item, idx) => {
                    const itemGroup = scene.add.container(item.x, 0);
                    addIconOrBadge(
                        scene,
                        itemGroup,
                        0,
                        -28,
                        item.key,
                        52,
                        item.code,
                        item.color,
                        font,
                        p.ink,
                        p.textLight
                    );
                    const lbl = scene.add
                        .text(0, 44, item.label, {
                            fontFamily: bodyFont,
                            fontSize: '15px',
                            fontStyle: 'bold',
                            color: p.textPrimary,
                            align: 'center',
                            lineSpacing: 2
                        })
                        .setOrigin(0.5);
                    itemGroup.add(lbl);
                    container.add(itemGroup);

                    if (!reducedMotion) {
                        scene.tweens.add({
                            targets: itemGroup,
                            y: -5,
                            duration: 780,
                            yoyo: true,
                            repeat: -1,
                            ease: 'Sine.easeInOut',
                            delay: idx * 140
                        });
                    }
                });
            }
        },
        {
            title: tutSlides[2]?.title ?? '',
            body: tutSlides[2]?.body ?? '',
            tip: tutSlides[2]?.tip ?? '',
            renderVisual: (scene, container, cfg, font, reducedMotion) => {
                const p = cfg.theme.palette;
                const icons = cfg.ui.icons;
                const vLabels = cfg.ui.copy.tutorialUi.visualLabels;
                const tags = cfg.ui.copy.intentShortTags;
                const intents: Array<{ x: number; key: string; code: string; label: string; color: string }> = [
                    {
                        x: -162,
                        key: icons.intentAttack,
                        code: shortTagFromLabel(tags.ATTACK, '!'),
                        label: vLabels.intentAttack,
                        color: p.danger
                    },
                    {
                        x: 0,
                        key: icons.intentHeavy,
                        code: shortTagFromLabel(tags.HEAVY_ATTACK, '!!'),
                        label: vLabels.intentHeavy,
                        color: p.accent
                    },
                    {
                        x: 162,
                        key: icons.intentBlock,
                        code: shortTagFromLabel(tags.BLOCK, '#'),
                        label: vLabels.intentBlock,
                        color: p.shieldBar
                    }
                ];

                const bodyFont = resolveBodyFontFamily(cfg);
                intents.forEach((intent, idx) => {
                    const intentGroup = scene.add.container(intent.x, 0);
                    addIconOrBadge(
                        scene,
                        intentGroup,
                        0,
                        -28,
                        intent.key,
                        56,
                        intent.code,
                        intent.color,
                        font,
                        p.ink,
                        p.textLight
                    );
                    const lbl = scene.add
                        .text(0, 46, intent.label, {
                            fontFamily: bodyFont,
                            fontSize: '15px',
                            fontStyle: 'bold',
                            color: p.textPrimary,
                            align: 'center',
                            lineSpacing: 2
                        })
                        .setOrigin(0.5);
                    intentGroup.add(lbl);
                    container.add(intentGroup);

                    if (!reducedMotion) {
                        scene.tweens.add({
                            targets: intentGroup,
                            y: -5,
                            duration: 840,
                            yoyo: true,
                            repeat: -1,
                            ease: 'Sine.easeInOut',
                            delay: idx * 170
                        });
                    }
                });
            }
        },
        {
            title: tutSlides[3]?.title ?? '',
            body: tutSlides[3]?.body ?? '',
            tip: tutSlides[3]?.tip ?? '',
            renderVisual: (scene, container, cfg, font) => {
                const p = cfg.theme.palette;
                const icons = cfg.ui.icons;
                addIconOrBadge(
                    scene,
                    container,
                    -124,
                    -14,
                    icons.starFilled,
                    64,
                    shortTagFromLabel(cfg.ui.copy.receiptLabels.score, '★'),
                    p.accent,
                    font,
                    p.ink,
                    p.textLight
                );
                addIconOrBadge(
                    scene,
                    container,
                    0,
                    -14,
                    icons.check,
                    64,
                    '✓',
                    p.success,
                    font,
                    p.ink,
                    p.textLight
                );
                addIconOrBadge(
                    scene,
                    container,
                    124,
                    -14,
                    cfg.tasks[0]?.menuIconKey ?? '',
                    64,
                    shortTagFromLabel(cfg.ui.copy.receiptStampVictory, '★'),
                    p.secondary,
                    font,
                    p.ink,
                    p.textLight
                );

                const captionBadge = createBeveledBadge({
                    scene,
                    x: 0,
                    y: 66,
                    width: 280,
                    height: 40,
                    fillHex: p.panelBg,
                    inkHex: p.ink,
                    text: cfg.meta.gameTitle,
                    textColorHex: p.primaryDark,
                    fontFamily: font,
                    fontSize: 17,
                    shadowOffset: 3
                });
                container.add(captionBadge.container);
            }
        }
    ];
}

export function openTutorialModal(
    scene: Scene,
    config: GameConfig,
    onClose?: () => void
): TutorialModalHandle {
    const p = config.theme.palette;
    const w = scene.scale.width || config.render.logicalWidth;
    const h = scene.scale.height || config.render.logicalHeight;
    const font = resolveFontFamily(config);
    const bodyFont = resolveBodyFontFamily(config);
    const tutUi = config.ui.copy.tutorialUi;
    const slides = buildTutorialSlides(config);
    const reducedMotion = prefersReducedMotion();

    let currentIdx = 0;
    let closed = false;

    const root = scene.add.container(0, 0).setDepth(50);

    // Full-screen dim backdrop that blocks clicks behind the modal
    const backdrop = scene.add
        .rectangle(w / 2, h / 2, w, h, hexToNumber(p.bgDark), 0.86)
        .setInteractive();
    root.add(backdrop);

    const modalW = 656;
    const modalH = 836;
    const modalX = w / 2;
    const modalY = h / 2;

    const modalCard = scene.add.container(modalX, modalY);
    root.add(modalCard);

    const panelShadow = scene.add.rectangle(8, 10, modalW, modalH, hexToNumber(p.ink), 0.5);
    const panel = createPanel(scene, 0, 0, modalW, modalH, config.ui.components.panel);
    modalCard.add([panelShadow, panel]);

    // Header
    const headerY = -modalH / 2 + 54;
    const headerTitle = scene.add
        .text(-modalW / 2 + 38, headerY, tutUi.headerTitle, {
            fontFamily: font,
            fontSize: '24px',
            fontStyle: 'bold',
            color: p.primaryDark
        })
        .setOrigin(0, 0.5);

    const stepBadge = createBeveledBadge({
        scene,
        x: modalW / 2 - 140,
        y: headerY,
        width: 78,
        height: 42,
        fillHex: p.accent,
        inkHex: p.ink,
        text: `1/${slides.length}`,
        textColorHex: pickReadableTextColor(p.accent, p.textLight, p.ink),
        fontFamily: font,
        fontSize: 17,
        shadowOffset: 3
    });

    const closeBtn = createNineSliceButton({
        scene,
        x: modalW / 2 - 54,
        y: headerY,
        width: 68,
        height: 56,
        component: config.ui.components.hudButton,
        label: '×',
        fontFamily: font,
        fontSize: 28,
        focusColorHex: p.accent,
        onClick: () => {
            AudioManager.unlock();
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            close();
        }
    });

    // Double-line 16-bit header rule
    const dividerTop = scene.add.rectangle(0, headerY + 42, modalW - 64, 4, hexToNumber(p.ink));
    const dividerHi = scene.add.rectangle(0, headerY + 46, modalW - 64, 2, hexToNumber(p.accent), 0.45);

    // Visual showcase box with recessed inner bevel
    const visualY = -124;
    const visualW = modalW - 72;
    const visualH = 236;
    const visualBg = scene.add
        .rectangle(0, visualY, visualW, visualH, hexToNumber(p.secondary))
        .setStrokeStyle(4, hexToNumber(p.ink));
    const visualInnerTop = scene.add
        .rectangle(0, visualY - visualH / 2 + 5, visualW - 8, 5, hexToNumber(p.ink), 0.14)
        .setOrigin(0.5);
    const visualInnerBot = scene.add
        .rectangle(0, visualY + visualH / 2 - 4, visualW - 8, 4, 0xffffff, 0.35)
        .setOrigin(0.5);
    const visualContent = scene.add.container(0, visualY);

    // Text content
    const slideTitle = scene.add
        .text(0, 44, '', {
            fontFamily: font,
            fontSize: '24px',
            fontStyle: 'bold',
            color: p.primaryDark,
            align: 'center',
            wordWrap: { width: modalW - 80 }
        })
        .setOrigin(0.5);

    const slideBody = scene.add
        .text(0, 130, '', {
            fontFamily: bodyFont,
            fontSize: '21px',
            fontStyle: 'bold',
            color: p.textPrimary,
            align: 'center',
            lineSpacing: 6,
            wordWrap: { width: modalW - 88 }
        })
        .setOrigin(0.5);

    // Warm tip strip with accent bar on left
    const tipY = 236;
    const tipW = modalW - 80;
    const tipBox = scene.add
        .rectangle(0, tipY, tipW, 70, hexToNumber(p.secondary), 0.72)
        .setStrokeStyle(3, hexToNumber(p.ink));
    const tipAccentBar = scene.add.rectangle(-tipW / 2 + 6, tipY, 8, 62, hexToNumber(p.accent));
    const slideTip = scene.add
        .text(8, tipY, '', {
            fontFamily: bodyFont,
            fontSize: '17px',
            fontStyle: 'bold',
            color: p.textPrimary,
            align: 'center',
            wordWrap: { width: tipW - 44 }
        })
        .setOrigin(0.5);

    // Interactive step pills (tappable dots)
    const dotsY = 302;
    const dots: GameObjects.Rectangle[] = slides.map((_, idx) => {
        const dx = (idx - (slides.length - 1) / 2) * 34;
        const dot = scene.add
            .rectangle(dx, dotsY, 16, 16, hexToNumber(p.secondary))
            .setStrokeStyle(3, hexToNumber(p.ink))
            .setInteractive({ useHandCursor: true });
        dot.on('pointerup', () => {
            if (idx === currentIdx) return;
            AudioManager.unlock();
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            currentIdx = idx;
            renderSlide();
        });
        return dot;
    });

    // Footer buttons
    const footerY = modalH / 2 - 60;
    const prevBtn = createNineSliceButton({
        scene,
        x: -150,
        y: footerY,
        width: 244,
        height: 76,
        component: config.ui.components.secondaryButton,
        label: tutUi.prevButton,
        fontFamily: font,
        fontSize: Math.max(15, config.ui.components.secondaryButton.fontSize - 1),
        focusColorHex: p.accent,
        onClick: () => {
            if (currentIdx <= 0) return;
            AudioManager.unlock();
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            currentIdx -= 1;
            renderSlide();
        }
    });

    const nextBtn = createNineSliceButton({
        scene,
        x: 150,
        y: footerY,
        width: 244,
        height: 76,
        component: config.ui.components.primaryButton,
        label: tutUi.nextButton,
        fontFamily: font,
        fontSize: Math.max(15, config.ui.components.primaryButton.fontSize - 6),
        focusColorHex: p.accent,
        onClick: () => {
            AudioManager.unlock();
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            if (currentIdx >= slides.length - 1) {
                close();
            } else {
                currentIdx += 1;
                renderSlide();
            }
        }
    });

    modalCard.add([
        headerTitle,
        stepBadge.container,
        closeBtn.container,
        dividerTop,
        dividerHi,
        visualBg,
        visualInnerTop,
        visualInnerBot,
        visualContent,
        slideTitle,
        slideBody,
        tipBox,
        tipAccentBar,
        slideTip,
        ...dots,
        prevBtn.container,
        nextBtn.container
    ]);

    const renderSlide = (): void => {
        const slide = slides[currentIdx];
        stepBadge.setText(`${currentIdx + 1}/${slides.length}`);
        slideTitle.setText(slide.title);
        slideBody.setText(slide.body);
        slideTip.setText(`${tutUi.tipPrefix}${slide.tip}`);

        visualContent.removeAll(true);
        slide.renderVisual(scene, visualContent, config, font, reducedMotion);

        if (!reducedMotion) {
            visualContent.setAlpha(0);
            scene.tweens.add({
                targets: visualContent,
                alpha: 1,
                duration: 130,
                ease: 'Quad.easeOut'
            });
        }

        dots.forEach((dot, idx) => {
            const active = idx === currentIdx;
            dot.setFillStyle(hexToNumber(active ? p.accent : p.secondary));
            dot.setDisplaySize(active ? 28 : 14, 14);
        });

        prevBtn.setEnabled(currentIdx > 0);
        nextBtn.setLabel(currentIdx >= slides.length - 1 ? tutUi.doneButton : tutUi.nextButton);
    };

    // Modal entrance animation
    modalCard.setAlpha(0);
    if (!reducedMotion) {
        modalCard.setScale(0.92).setY(modalY + 24);
    }
    scene.tweens.add({
        targets: modalCard,
        alpha: 1,
        scale: 1,
        y: modalY,
        duration: reducedMotion ? 90 : 180,
        ease: reducedMotion ? 'Quad.easeOut' : 'Back.easeOut'
    });

    // Mobile horizontal swipe navigation
    let swipeStartX = 0;
    let swipeStartY = 0;
    let isSwiping = false;
    const onSwipeDown = (pointer: Phaser.Input.Pointer) => {
        swipeStartX = pointer.x;
        swipeStartY = pointer.y;
        isSwiping = true;
    };
    const onSwipeUp = (pointer: Phaser.Input.Pointer) => {
        if (!isSwiping) return;
        isSwiping = false;
        const dx = pointer.x - swipeStartX;
        const dy = pointer.y - swipeStartY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            if (dx < 0 && currentIdx < slides.length - 1) {
                AudioManager.playSfx(scene, 'sfx_ui_tap');
                currentIdx += 1;
                renderSlide();
            } else if (dx > 0 && currentIdx > 0) {
                AudioManager.playSfx(scene, 'sfx_ui_tap');
                currentIdx -= 1;
                renderSlide();
            }
        }
    };
    scene.input.on('pointerdown', onSwipeDown);
    scene.input.on('pointerup', onSwipeUp);

    const onKeyDown = (ev: KeyboardEvent): void => {
        if (ev.key === 'Escape') {
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            close();
        } else if (ev.key === 'ArrowRight' && currentIdx < slides.length - 1) {
            ev.preventDefault();
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            currentIdx += 1;
            renderSlide();
        } else if (ev.key === 'ArrowLeft' && currentIdx > 0) {
            ev.preventDefault();
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            currentIdx -= 1;
            renderSlide();
        } else if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            if (currentIdx >= slides.length - 1) {
                close();
            } else {
                currentIdx += 1;
                renderSlide();
            }
        }
    };
    scene.input.keyboard?.on('keydown', onKeyDown);

    const close = (): void => {
        if (closed) return;
        closed = true;
        scene.events.off('shutdown', close);
        scene.input.off('pointerdown', onSwipeDown);
        scene.input.off('pointerup', onSwipeUp);
        scene.input.keyboard?.off('keydown', onKeyDown);
        root.destroy(true);
        onClose?.();
    };

    scene.events.once('shutdown', close);
    renderSlide();

    return { close };
}
