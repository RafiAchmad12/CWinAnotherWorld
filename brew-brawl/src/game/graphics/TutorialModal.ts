import { GameObjects, Scene } from 'phaser';
import { hexToNumber } from '../config/ConfigLoader';
import { AudioManager } from '../systems/AudioManager';
import type { GameConfig } from '../types/config';
import {
    createEntityDisplay,
    createNineSliceButton,
    createPanel,
    resolveBodyFontFamily,
    resolveFontFamily
} from './ThemedUI';

export interface TutorialModalHandle {
    close: () => void;
}

interface TutorialSlide {
    title: string;
    body: string;
    tip: string;
    renderVisual: (scene: Scene, container: GameObjects.Container, config: GameConfig, font: string) => void;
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
    inkHex: string
): void {
    const box = scene.add
        .rectangle(x, y, size + 24, size + 24, hexToNumber(fallbackColorHex))
        .setStrokeStyle(4, hexToNumber(inkHex));
    container.add(box);

    if (textureKey && scene.textures.exists(textureKey)) {
        const img = scene.add.image(x, y, textureKey).setDisplaySize(size, size);
        container.add(img);
    } else {
        const lbl = scene.add
            .text(x, y, fallbackText, {
                fontFamily: font,
                fontSize: '20px',
                fontStyle: 'bold',
                color: inkHex
            })
            .setOrigin(0.5);
        container.add(lbl);
    }
}

function buildTutorialSlides(config: GameConfig): TutorialSlide[] {
    const tutSlides = config.ui.copy.tutorialUi.slides;
    return [
        {
            title: tutSlides[0]?.title ?? '1. PILIH PESANAN',
            body: tutSlides[0]?.body ?? '',
            tip: tutSlides[0]?.tip ?? '',
            renderVisual: (scene, container, cfg, font) => {
                const p = cfg.theme.palette;
                const task = cfg.tasks[0];
                const enemy = cfg.enemies[0];

                const heroBox = scene.add
                    .rectangle(-145, 0, 128, 128, hexToNumber(p.bgStage))
                    .setStrokeStyle(4, hexToNumber(p.ink));
                const heroSprite = createEntityDisplay(scene, -145, -4, cfg.hero.spriteKey, 86, 86, true);

                const arrowTxt = scene.add
                    .text(-46, 0, 'vs', {
                        fontFamily: font,
                        fontSize: '24px',
                        fontStyle: 'bold',
                        color: p.accent,
                        stroke: p.ink,
                        strokeThickness: 6
                    })
                    .setOrigin(0.5);

                const enemyBox = scene.add
                    .rectangle(52, 0, 128, 128, hexToNumber(p.bgStage))
                    .setStrokeStyle(4, hexToNumber(p.ink));
                const enemySprite = createEntityDisplay(
                    scene,
                    52,
                    -4,
                    enemy?.spriteKey ?? cfg.hero.spriteKey,
                    86,
                    86,
                    true
                );

                const dropArrow = scene.add
                    .text(136, 0, '->', {
                        fontFamily: font,
                        fontSize: '24px',
                        fontStyle: 'bold',
                        color: p.textLight,
                        stroke: p.ink,
                        strokeThickness: 6
                    })
                    .setOrigin(0.5);

                container.add([heroBox, heroSprite, arrowTxt, enemyBox, enemySprite, dropArrow]);

                addIconOrBadge(
                    scene,
                    container,
                    206,
                    0,
                    task?.menuIconKey ?? '',
                    64,
                    'MENU',
                    p.accent,
                    font,
                    p.ink
                );
            }
        },
        {
            title: tutSlides[1]?.title ?? '2. ENERGI & KARTU',
            body: tutSlides[1]?.body ?? '',
            tip: tutSlides[1]?.tip ?? '',
            renderVisual: (scene, container, cfg, font) => {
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
                    { x: -186, key: atkCard?.iconKey ?? icons.energy, code: 'SRG', label: vLabels.attack, color: p.cardAttack },
                    { x: -62, key: defCard?.iconKey ?? icons.shield, code: 'PRS', label: vLabels.block, color: p.cardDefend },
                    { x: 62, key: healCard?.iconKey ?? icons.energy, code: 'PLH', label: vLabels.heal, color: p.cardUtility },
                    { x: 186, key: buffCard?.iconKey ?? icons.buff, code: '2x', label: vLabels.buff, color: p.cardBuff }
                ];

                const bodyFont = resolveBodyFontFamily(cfg);
                items.forEach((item, idx) => {
                    const itemGroup = scene.add.container(item.x, 0);
                    addIconOrBadge(scene, itemGroup, 0, -26, item.key, 52, item.code, item.color, font, p.ink);
                    const lbl = scene.add
                        .text(0, 42, item.label, {
                            fontFamily: bodyFont,
                            fontSize: '15px',
                            fontStyle: 'bold',
                            color: p.textPrimary,
                            align: 'center'
                        })
                        .setOrigin(0.5);
                    itemGroup.add(lbl);
                    container.add(itemGroup);
                    scene.tweens.add({
                        targets: itemGroup,
                        y: -6,
                        duration: 750,
                        yoyo: true,
                        repeat: -1,
                        ease: 'Sine.easeInOut',
                        delay: idx * 140
                    });
                });
            }
        },
        {
            title: tutSlides[2]?.title ?? '3. BACA NIAT LAWAN',
            body: tutSlides[2]?.body ?? '',
            tip: tutSlides[2]?.tip ?? '',
            renderVisual: (scene, container, cfg, font) => {
                const p = cfg.theme.palette;
                const icons = cfg.ui.icons;
                const vLabels = cfg.ui.copy.tutorialUi.visualLabels;
                const intents: Array<{ x: number; key: string; code: string; label: string; color: string }> = [
                    { x: -160, key: icons.intentAttack, code: 'SRG', label: vLabels.intentAttack, color: p.danger },
                    { x: 0, key: icons.intentHeavy, code: 'BRT', label: vLabels.intentHeavy, color: p.accent },
                    { x: 160, key: icons.intentBlock, code: 'PRS', label: vLabels.intentBlock, color: p.shieldBar }
                ];

                const bodyFont = resolveBodyFontFamily(cfg);
                intents.forEach((intent, idx) => {
                    const intentGroup = scene.add.container(intent.x, 0);
                    addIconOrBadge(
                        scene,
                        intentGroup,
                        0,
                        -26,
                        intent.key,
                        56,
                        intent.code,
                        intent.color,
                        font,
                        p.ink
                    );
                    const lbl = scene.add
                        .text(0, 44, intent.label, {
                            fontFamily: bodyFont,
                            fontSize: '15px',
                            fontStyle: 'bold',
                            color: p.textPrimary,
                            align: 'center'
                        })
                        .setOrigin(0.5);
                    intentGroup.add(lbl);
                    container.add(intentGroup);
                    scene.tweens.add({
                        targets: intentGroup,
                        y: -5,
                        duration: 820,
                        yoyo: true,
                        repeat: -1,
                        ease: 'Sine.easeInOut',
                        delay: idx * 170
                    });
                });
            }
        },
        {
            title: tutSlides[3]?.title ?? '4. SELESAIKAN & SAJIKAN!',
            body: tutSlides[3]?.body ?? '',
            tip: tutSlides[3]?.tip ?? '',
            renderVisual: (scene, container, cfg, font) => {
                const p = cfg.theme.palette;
                const icons = cfg.ui.icons;
                addIconOrBadge(scene, container, -120, -10, icons.starFilled, 64, 'SKOR', p.accent, font, p.ink);
                addIconOrBadge(scene, container, 0, -10, icons.check, 64, 'OK', p.success, font, p.ink);
                addIconOrBadge(
                    scene,
                    container,
                    120,
                    -10,
                    cfg.tasks[0]?.menuIconKey ?? '',
                    64,
                    'SAJI',
                    p.secondary,
                    font,
                    p.ink
                );

                const caption = scene.add
                    .text(0, 58, cfg.meta.gameTitle, {
                        fontFamily: font,
                        fontSize: '17px',
                        fontStyle: 'bold',
                        color: p.primaryDark
                    })
                    .setOrigin(0.5);
                container.add(caption);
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

    let currentIdx = 0;
    let closed = false;

    const root = scene.add.container(0, 0).setDepth(50);

    // Full-screen dim backdrop that blocks clicks behind the modal
    const backdrop = scene.add
        .rectangle(w / 2, h / 2, w, h, hexToNumber(p.bgDark), 0.86)
        .setInteractive();
    root.add(backdrop);

    const modalW = 656;
    const modalH = 820;
    const modalX = w / 2;
    const modalY = h / 2;

    const panel = createPanel(scene, modalX, modalY, modalW, modalH, config.ui.components.panel);
    root.add(panel);

    // Header
    const headerY = modalY - modalH / 2 + 54;
    const headerTitle = scene.add
        .text(modalX - modalW / 2 + 36, headerY, tutUi.headerTitle, {
            fontFamily: font,
            fontSize: '24px',
            fontStyle: 'bold',
            color: p.primaryDark
        })
        .setOrigin(0, 0.5);

    const stepBadge = scene.add
        .rectangle(modalX + modalW / 2 - 136, headerY, 72, 40, hexToNumber(p.accent))
        .setStrokeStyle(3, hexToNumber(p.ink));
    const stepText = scene.add
        .text(modalX + modalW / 2 - 136, headerY, `1/${slides.length}`, {
            fontFamily: font,
            fontSize: '17px',
            fontStyle: 'bold',
            color: p.ink
        })
        .setOrigin(0.5);

    const closeBtn = createNineSliceButton({
        scene,
        x: modalX + modalW / 2 - 54,
        y: headerY,
        width: 68,
        height: 56,
        component: config.ui.components.hudButton,
        label: 'X',
        fontFamily: font,
        fontSize: 22,
        onClick: () => {
            AudioManager.unlock();
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            close();
        }
    });

    const dividerTop = scene.add.rectangle(modalX, headerY + 42, modalW - 64, 4, hexToNumber(p.ink));

    // Visual showcase box
    const visualY = modalY - 120;
    const visualBg = scene.add
        .rectangle(modalX, visualY, modalW - 72, 230, hexToNumber(p.secondary))
        .setStrokeStyle(4, hexToNumber(p.ink));
    const visualContent = scene.add.container(modalX, visualY);

    // Text content
    const slideTitle = scene.add
        .text(modalX, modalY + 46, '', {
            fontFamily: font,
            fontSize: '23px',
            fontStyle: 'bold',
            color: p.primaryDark,
            align: 'center',
            wordWrap: { width: modalW - 80 }
        })
        .setOrigin(0.5);

    const slideBody = scene.add
        .text(modalX, modalY + 132, '', {
            fontFamily: bodyFont,
            fontSize: '21px',
            color: p.textPrimary,
            align: 'center',
            lineSpacing: 6,
            wordWrap: { width: modalW - 88 }
        })
        .setOrigin(0.5);

    const tipBox = scene.add
        .rectangle(modalX, modalY + 236, modalW - 80, 68, hexToNumber(p.ink), 0.1)
        .setStrokeStyle(2, hexToNumber(p.ink));
    const slideTip = scene.add
        .text(modalX, modalY + 236, '', {
            fontFamily: bodyFont,
            fontSize: '17px',
            fontStyle: 'bold',
            color: p.textMuted,
            align: 'center',
            wordWrap: { width: modalW - 108 }
        })
        .setOrigin(0.5);

    // Step dots
    const dotsY = modalY + 298;
    const dots: GameObjects.Rectangle[] = slides.map((_, idx) => {
        const dx = modalX + (idx - (slides.length - 1) / 2) * 28;
        return scene.add
            .rectangle(dx, dotsY, 14, 14, hexToNumber(p.textMuted))
            .setStrokeStyle(2, hexToNumber(p.ink));
    });

    // Footer buttons
    const footerY = modalY + modalH / 2 - 58;
    const prevBtn = createNineSliceButton({
        scene,
        x: modalX - 150,
        y: footerY,
        width: 244,
        height: 76,
        component: config.ui.components.secondaryButton,
        label: tutUi.prevButton,
        fontFamily: font,
        fontSize: Math.max(15, config.ui.components.secondaryButton.fontSize - 1),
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
        x: modalX + 150,
        y: footerY,
        width: 244,
        height: 76,
        component: config.ui.components.primaryButton,
        label: tutUi.nextButton,
        fontFamily: font,
        fontSize: Math.max(15, config.ui.components.primaryButton.fontSize - 6),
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

    root.add([
        headerTitle,
        stepBadge,
        stepText,
        closeBtn.container,
        dividerTop,
        visualBg,
        visualContent,
        slideTitle,
        slideBody,
        tipBox,
        slideTip,
        ...dots,
        prevBtn.container,
        nextBtn.container
    ]);

    const renderSlide = (): void => {
        const slide = slides[currentIdx];
        stepText.setText(`${currentIdx + 1}/${slides.length}`);
        slideTitle.setText(slide.title);
        slideBody.setText(slide.body);
        slideTip.setText(`${tutUi.tipPrefix}${slide.tip}`);

        visualContent.removeAll(true);
        slide.renderVisual(scene, visualContent, config, font);

        dots.forEach((dot, idx) => {
            dot.setFillStyle(hexToNumber(idx === currentIdx ? p.accent : p.secondary));
            dot.setScale(idx === currentIdx ? 1.25 : 1);
        });

        prevBtn.setEnabled(currentIdx > 0);
        nextBtn.setLabel(currentIdx >= slides.length - 1 ? tutUi.doneButton : tutUi.nextButton);
    };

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
            close();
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
