import { GameObjects, Scene } from 'phaser';
import { hexToNumber } from '../config/ConfigLoader';
import {
    createAtmosphereVignette,
    createBeveledBadge,
    createEntityDisplay,
    createNineSliceButton,
    createPixelSceneBackdrop,
    fadeInScene,
    pickReadableTextColor,
    playEntityAnim,
    prefersReducedMotion,
    resolveBodyFontFamily,
    resolveFontFamily,
    setInteractiveWithMinHitArea,
    shiftColorNumber,
    triggerHaptic
} from '../graphics/ThemedUI';
import { openTutorialModal, type TutorialModalHandle } from '../graphics/TutorialModal';
import { AudioManager } from '../systems/AudioManager';
import { GameStore } from '../systems/GameStore';

export class TitleScene extends Scene {
    constructor() {
        super('TitleScene');
    }

    public create(): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const w = this.scale.width || config.render.logicalWidth;
        const h = this.scale.height || config.render.logicalHeight;
        const safe = GameStore.getSafeInsets();
        const stageOffsetY = Math.round((h - 1280) * 0.44);
        const font = resolveFontFamily(config);
        const bodyFont = resolveBodyFontFamily(config);
        const titleLayout = config.ui.layout.title;
        const reducedMotion = prefersReducedMotion();

        this.cameras.main.setBackgroundColor(config.render.backgroundColor);
        fadeInScene(this, config, 140);
        AudioManager.startBgm(this, 'bgm_title', config);

        // 1. Cozy Night Pixel Café Environment Backdrop (undistorted 1:1 stage + seamless tall WebView floor/ceiling)
        if (this.textures.exists('bg_title')) {
            const fillG = this.add.graphics().setDepth(0);
            fillG.fillStyle(hexToNumber(p.bgStageTop), 1);
            fillG.fillRect(0, 0, w, Math.round(h * 0.65));
            fillG.fillStyle(hexToNumber(p.bgFloor), 1);
            fillG.fillRect(0, Math.round(h * 0.65), w, h);

            const bgImg = this.add.image(w / 2, 640 + stageOffsetY, 'bg_title').setDepth(1);
            const texW = Math.max(1, bgImg.width);
            const texH = Math.max(1, bgImg.height);
            const coverScale = Math.max(w / texW, 1280 / texH);
            bgImg.setDisplaySize(Math.round(texW * coverScale), Math.round(texH * coverScale));
        } else {
            createPixelSceneBackdrop(this, 'bg_title', config);
        }

        // Subtle warm cafe ambient glow & cozy 16-bit vignette framing
        if (this.textures.exists('fx_glow')) {
            const warmGlow = this.add
                .image(w * 0.72, 230 + stageOffsetY, 'fx_glow')
                .setTint(hexToNumber(p.accent))
                .setDisplaySize(340, 340)
                .setAlpha(0.18)
                .setDepth(1.5);
            if (!reducedMotion) {
                this.tweens.add({
                    targets: warmGlow,
                    alpha: 0.28,
                    scaleX: warmGlow.scaleX * 1.06,
                    scaleY: warmGlow.scaleY * 1.06,
                    duration: 2100,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            }
        }
        createAtmosphereVignette(this, 8, 0.24);

        // Top-right Sound Toggle for quick mute on mobile WebView
        const soundKey = () =>
            GameStore.isSoundEnabled() ? config.ui.icons.soundOn : config.ui.icons.soundOff;
        const soundBtn = createNineSliceButton({
            scene: this,
            x: w - 80,
            y: 68 + safe.top,
            width: 72,
            height: 72,
            component: config.ui.components.hudButton,
            label: '',
            fontFamily: font,
            iconKey: soundKey(),
            iconSize: 28,
            focusColorHex: p.accent,
            onClick: () => {
                AudioManager.unlock();
                GameStore.toggleSound();
                AudioManager.syncSoundState(this, config);
                AudioManager.playSfx(this, 'sfx_ui_toggle');
                if (soundBtn.icon) {
                    soundBtn.icon.setTexture(soundKey());
                }
            }
        });
        if (soundBtn.icon) soundBtn.icon.setX(0);
        soundBtn.container.setDepth(12);

        let activeTutorial: TutorialModalHandle | null = null;
        const openGuide = () => {
            if (activeTutorial) return;
            AudioManager.unlock();
            AudioManager.playSfx(this, 'sfx_ui_tap');
            activeTutorial = openTutorialModal(this, config, () => {
                activeTutorial = null;
            });
        };

        // Top-left "?" icon button when showGuideAsIcon is enabled (keeps bottom CTA single-focus)
        if (config.ui.layout.title.showGuideAsIcon) {
            const guideIconBtn = createNineSliceButton({
                scene: this,
                x: 80,
                y: 68 + safe.top,
                width: 72,
                height: 72,
                component: config.ui.components.hudButton,
                label: '?',
                fontFamily: font,
                fontSize: 26,
                focusColorHex: p.accent,
                onClick: openGuide
            });
            guideIconBtn.container.setDepth(12);
        }

        let isTransitioning = false;
        const enterAdventure = (viaPortal = false) => {
            if (isTransitioning || activeTutorial) return;
            isTransitioning = true;
            AudioManager.unlock();
            AudioManager.playSfx(this, viaPortal ? 'sfx_portal' : 'sfx_ui_tap');
            triggerHaptic(config, 14);

            const goNext = () => {
                if (config.ui.layout.orderBoard.enableOrderBoard) {
                    this.scene.start('OrderBoardScene');
                } else {
                    const firstTask = config.tasks[0];
                    this.scene.start('BattleScene', { taskId: firstTask.id });
                }
            };

            if (reducedMotion || !viaPortal) {
                goNext();
                return;
            }
            this.cameras.main.flash(110, 120, 190, 255, false);
            this.time.delayedCall(120, () => {
                if (!this.scene.isActive()) return;
                goNext();
            });
        };

        // 2. Brand Lockup + Clean Game Title Floating Above Environment
        const titleTopShift = safe.top + Math.max(0, Math.round(stageOffsetY * 0.28));
        const hasBrandLogo = this.textures.exists('brand_logo');
        let titleCenterY = 128 + titleTopShift;
        if (hasBrandLogo) {
            const logoImg = this.add.image(w / 2, 62 + titleTopShift, 'brand_logo').setDepth(6);
            const maxLogoW = 210;
            const maxLogoH = 54;
            const scale = Math.min(maxLogoW / Math.max(1, logoImg.width), maxLogoH / Math.max(1, logoImg.height));
            logoImg.setScale(scale);
            titleCenterY = 140 + titleTopShift;
        }

        const titleGroup = this.add.container(w / 2, titleCenterY).setDepth(6);
        const titleShadow = this.add
            .text(5, 7, config.meta.gameTitle, {
                fontFamily: font,
                fontSize: '62px',
                fontStyle: 'bold',
                color: p.primaryDark,
                stroke: p.ink,
                strokeThickness: 12,
                align: 'center',
                wordWrap: { width: 640 }
            })
            .setOrigin(0.5);

        const titleMain = this.add
            .text(0, 0, config.meta.gameTitle, {
                fontFamily: font,
                fontSize: '62px',
                fontStyle: 'bold',
                color: p.accent,
                stroke: p.ink,
                strokeThickness: 10,
                align: 'center',
                wordWrap: { width: 640 }
            })
            .setOrigin(0.5);
        titleGroup.add([titleShadow, titleMain]);

        const subLine = [config.meta.brandName.trim(), config.meta.subtitle].filter(Boolean).join(' • ');
        if (subLine) {
            const subBg = this.add
                .rectangle(0, 68, Math.min(580, Math.max(240, subLine.length * 13 + 48)), 34, hexToNumber(p.ink), 0.72)
                .setStrokeStyle(3, hexToNumber(p.primaryDark));
            const subTxt = this.add
                .text(0, 68, subLine, {
                    fontFamily: bodyFont,
                    fontSize: '18px',
                    fontStyle: 'bold',
                    color: p.textLight,
                    align: 'center',
                    wordWrap: { width: 560 }
                })
                .setOrigin(0.5);
            titleGroup.add([subBg, subTxt]);
        }

        titleGroup.setAlpha(0);
        if (!reducedMotion) {
            titleGroup.setY(titleCenterY - 12);
        }
        this.tweens.add({
            targets: titleGroup,
            y: titleCenterY,
            alpha: 1,
            duration: reducedMotion ? 100 : 220,
            ease: 'Quad.easeOut'
        });

        // 3. Dynamic Swirling Blue Isekai Portal (Left-Center Stage)
        const portalX = 224;
        const portalY = 548 + stageOffsetY;
        const portalColorHex = titleLayout.portalGlowColor;
        const portalColorNum = hexToNumber(portalColorHex);

        if (titleLayout.showPortalRing) {
            const portalFloorGlow = this.add
                .ellipse(portalX, portalY + 132, 236, 44, portalColorNum, 0.24)
                .setDepth(2);
            const outerAura = this.textures.exists('fx_glow')
                ? this.add
                      .image(portalX, portalY, 'fx_glow')
                      .setTint(portalColorNum)
                      .setDisplaySize(368, 404)
                      .setAlpha(0.32)
                      .setDepth(2)
                : this.add.ellipse(portalX, portalY, 326, 366, portalColorNum, 0.22).setDepth(2);
            const midAura = this.add
                .ellipse(portalX, portalY, 260, 302, portalColorNum, 0.3)
                .setDepth(2);

            if (!reducedMotion) {
                this.tweens.add({
                    targets: [outerAura, midAura, portalFloorGlow],
                    scaleX: '*=1.06',
                    scaleY: '*=1.05',
                    alpha: '+=0.14',
                    duration: 1350,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            }

            const portalKey = titleLayout.portalSheetKey;
            const spinAnim = `${portalKey}:spin`;
            let portalObj: GameObjects.Sprite | GameObjects.Container;

            if (portalKey && this.textures.exists(portalKey) && this.anims.exists(spinAnim)) {
                const portalSprite = this.add
                    .sprite(portalX, portalY, portalKey, '0')
                    .setDisplaySize(296, 296)
                    .setDepth(3);
                if (!reducedMotion) {
                    portalSprite.play(spinAnim);
                }
                portalObj = portalSprite;
            } else {
                const fallbackRing = this.add.container(portalX, portalY).setDepth(3);
                const rOuter = this.add
                    .ellipse(0, 0, 210, 256, portalColorNum, 0.5)
                    .setStrokeStyle(6, hexToNumber(p.ink));
                const rInner = this.add
                    .ellipse(0, 0, 148, 194, hexToNumber(p.textLight), 0.72)
                    .setStrokeStyle(4, portalColorNum);
                fallbackRing.add([rOuter, rInner]);
                portalObj = fallbackRing;
            }

            if (!reducedMotion) {
                this.tweens.add({
                    targets: portalObj,
                    y: portalY - 7,
                    duration: 1600,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            }

            // Portal itself is tappable to jump straight into the adventure
            const portalBaseScaleX = portalObj.scaleX;
            const portalBaseScaleY = portalObj.scaleY;
            portalObj.setInteractive({ useHandCursor: true });
            portalObj.on('pointerover', () => {
                portalObj.setScale(portalBaseScaleX * 1.04, portalBaseScaleY * 1.04);
            });
            portalObj.on('pointerout', () => {
                portalObj.setScale(portalBaseScaleX, portalBaseScaleY);
            });
            portalObj.on('pointerup', () => enterAdventure(true));

            if (config.ui.copy.portalTapHint) {
                const tapHint = createBeveledBadge({
                    scene: this,
                    x: portalX,
                    y: portalY + 154,
                    width: 176,
                    height: 38,
                    fillHex: p.ink,
                    inkHex: portalColorHex,
                    text: config.ui.copy.portalTapHint,
                    textColorHex: p.textLight,
                    fontFamily: font,
                    fontSize: 15,
                    shadowOffset: 3
                });
                tapHint.container.setDepth(6);
                setInteractiveWithMinHitArea(tapHint.container, 176, 38);
                tapHint.container.on('pointerup', () => enterAdventure(true));
                if (!reducedMotion) {
                    this.tweens.add({
                        targets: tapHint.container,
                        alpha: 0.78,
                        y: portalY + 150,
                        duration: 950,
                        yoyo: true,
                        repeat: -1,
                        ease: 'Sine.easeInOut'
                    });
                }
            }

            // Swirling & inward-pulled pixel sparkles around the portal (static constellation under reduced motion)
            const sparkleCount = Math.max(4, titleLayout.sparkleCount);
            const sparkTex = this.textures.exists('fx_spark') ? 'fx_spark' : 'fx_pixel_particle';
            for (let i = 0; i < sparkleCount; i++) {
                const startAngle = ((Math.PI * 2) / sparkleCount) * i;
                const radiusX = 115 + (i % 3) * 28;
                const radiusY = 148 + (i % 2) * 26;
                const sx = portalX + Math.cos(startAngle) * radiusX;
                const sy = portalY + Math.sin(startAngle) * radiusY;
                const moteColor = i % 2 === 0 ? hexToNumber(p.textLight) : portalColorNum;
                const mote = this.add
                    .image(sx, sy, sparkTex)
                    .setTint(moteColor)
                    .setScale(i % 3 === 0 ? 1.5 : 1.1)
                    .setDepth(4);

                if (!reducedMotion) {
                    this.tweens.add({
                        targets: mote,
                        x: portalX + Math.cos(startAngle + 0.55) * (radiusX * 0.42),
                        y: portalY + Math.sin(startAngle + 0.55) * (radiusY * 0.42),
                        alpha: 0.15,
                        scale: 0.5,
                        duration: 1200 + (i % 4) * 260,
                        repeat: -1,
                        ease: 'Cubic.easeIn',
                        delay: i * 160
                    });
                }
            }
        }

        // 4. Dynamic Interactive Mascot (Anchored at Counter Rim, Tap to Greet/Explain)
        const mascotCfg = titleLayout.mascot;
        const heroX = 528;
        const counterRimY = 704 + stageOffsetY;

        if (mascotCfg.enabled) {
            const overrideKey = mascotCfg.spriteKeyOverride;
            const hasPortrait = Boolean(config.hero.portraitKey && this.textures.exists(config.hero.portraitKey));
            let mascotKey = config.hero.spriteKey;
            if (overrideKey && this.textures.exists(overrideKey)) {
                mascotKey = overrideKey;
            } else if (mascotCfg.assetMode === 'portrait') {
                mascotKey = hasPortrait && config.hero.portraitKey ? config.hero.portraitKey : config.hero.spriteKey;
            } else if (mascotCfg.assetMode === 'spritesheet') {
                mascotKey = config.hero.spriteKey;
            } else {
                mascotKey = hasPortrait && config.hero.portraitKey ? config.hero.portraitKey : config.hero.spriteKey;
            }

            const hasIdleAnim = this.anims.exists(`${mascotKey}:idle`);
            const isPortraitTexture = !hasIdleAnim && hasPortrait && mascotKey === config.hero.portraitKey;

            const mascotContainer = this.add.container(heroX, counterRimY).setDepth(4);
            const mascotBobWrapper = this.add.container(0, 0);

            if (mascotCfg.showAura) {
                const auraColorNum = hexToNumber(mascotCfg.auraColor || p.accent);
                const auraGlow = this.textures.exists('fx_glow')
                    ? this.add
                          .image(0, -116, 'fx_glow')
                          .setTint(auraColorNum)
                          .setDisplaySize(270, 250)
                          .setAlpha(0.22)
                    : this.add.ellipse(0, -116, 244, 226, auraColorNum, 0.16);
                const counterShadow = this.add.ellipse(0, -8, 212, 26, hexToNumber(p.ink), 0.36);
                mascotContainer.add([auraGlow, counterShadow]);
                if (!reducedMotion) {
                    this.tweens.add({
                        targets: auraGlow,
                        alpha: 0.34,
                        scaleX: '*=1.06',
                        scaleY: '*=1.05',
                        duration: 1350,
                        yoyo: true,
                        repeat: -1,
                        ease: 'Sine.easeInOut'
                    });
                }
            }

            let mascotVisual: GameObjects.Image | GameObjects.Sprite;
            if (hasIdleAnim) {
                const spr = createEntityDisplay(this, 0, -108, mascotKey, 232, 232, !reducedMotion);
                mascotVisual = spr;
            } else if (isPortraitTexture) {
                const portraitImg = this.add.image(0, -120, mascotKey);
                const srcImg = portraitImg.texture.getSourceImage();
                const srcW = srcImg ? srcImg.width || 96 : 96;
                const srcH = srcImg ? srcImg.height || 96 : 96;
                const fitScale = Math.min(304 / Math.max(1, srcW), 304 / Math.max(1, srcH));
                portraitImg.setDisplaySize(Math.round(srcW * fitScale), Math.round(srcH * fitScale));
                if (mascotKey === 'hero_barista_portrait' && srcW > 0 && srcH > 0) {
                    portraitImg.setCrop(0, 0, srcW, Math.round(srcH * 0.79));
                }
                mascotVisual = portraitImg;
            } else {
                const img = this.add.image(0, -108, mascotKey);
                const srcImg = img.texture.getSourceImage();
                const srcW = srcImg ? srcImg.width || 64 : 64;
                const srcH = srcImg ? srcImg.height || 64 : 64;
                const fitScale = Math.min(220 / Math.max(1, srcW), 220 / Math.max(1, srcH));
                img.setDisplaySize(Math.round(srcW * fitScale), Math.round(srcH * fitScale));
                mascotVisual = img;
            }

            mascotBobWrapper.add(mascotVisual);
            mascotContainer.add(mascotBobWrapper);

            if (!reducedMotion && mascotCfg.idleBobPx > 0) {
                this.tweens.add({
                    targets: mascotBobWrapper,
                    y: -mascotCfg.idleBobPx,
                    scaleY: 1.024,
                    scaleX: 0.986,
                    duration: mascotCfg.idleBobMs,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            }

            // Two-state speech bubble: compact "..." idle hint -> expanded quote on tap
            const quotes =
                mascotCfg.quotes.length > 0
                    ? mascotCfg.quotes
                    : config.ui.copy.portalInviteQuote
                      ? [config.ui.copy.portalInviteQuote]
                      : [];
            let quoteIdx = 0;
            let isReacting = false;
            let collapseTimer: Phaser.Time.TimerEvent | undefined;
            let dotTimer: Phaser.Time.TimerEvent | undefined;

            const panelFillNum = hexToNumber(p.panelBg);
            const inkNum = hexToNumber(p.ink);

            const idleBubbleX = 502;
            const idleBubbleY = 368 + stageOffsetY;
            const idleBubble = this.add.container(idleBubbleX, idleBubbleY).setDepth(6);
            const idleShadow = this.add.rectangle(4, 4, 92, 42, inkNum, 0.42);
            const idleTail = this.add
                .rectangle(16, 22, 12, 12, panelFillNum)
                .setAngle(45)
                .setStrokeStyle(3, inkNum);
            const idleBg = this.add.rectangle(0, 0, 92, 42, panelFillNum).setStrokeStyle(4, inkNum);
            const idleHi = this.add
                .rectangle(0, -16, 82, 4, shiftColorNumber(panelFillNum, 0.4), 0.8)
                .setOrigin(0.5);
            const idleTxt = this.add
                .text(0, -1, mascotCfg.idleHintText, {
                    fontFamily: font,
                    fontSize: '20px',
                    fontStyle: 'bold',
                    color: p.textPrimary,
                    align: 'center'
                })
                .setOrigin(0.5);
            idleBubble.add([idleShadow, idleTail, idleBg, idleHi, idleTxt]);

            if (!reducedMotion) {
                this.tweens.add({
                    targets: idleBubble,
                    y: idleBubbleY - 5,
                    duration: 1050,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            }

            if (mascotCfg.idleHintText === '...' && !reducedMotion) {
                let dotStep = 3;
                dotTimer = this.time.addEvent({
                    delay: 460,
                    loop: true,
                    callback: () => {
                        if (!idleBubble.visible) return;
                        dotStep = (dotStep % 3) + 1;
                        idleTxt.setText('.'.repeat(dotStep));
                    }
                });
            }

            const expBubbleX = 492;
            const expBubbleY = 322 + stageOffsetY;
            const expBubble = this.add
                .container(expBubbleX, expBubbleY)
                .setDepth(7)
                .setVisible(false)
                .setAlpha(0)
                .setScale(reducedMotion ? 1 : 0.78);
            const expShadow = this.add.rectangle(4, 4, 324, 72, inkNum, 0.42);
            const expTail = this.add
                .rectangle(24, 38, 14, 14, panelFillNum)
                .setAngle(45)
                .setStrokeStyle(3, inkNum);
            const expBg = this.add.rectangle(0, 0, 324, 72, panelFillNum).setStrokeStyle(4, inkNum);
            const expHi = this.add
                .rectangle(0, -31, 314, 4, shiftColorNumber(panelFillNum, 0.4), 0.75)
                .setOrigin(0.5);
            const expTxt = this.add
                .text(0, -6, '', {
                    fontFamily: bodyFont,
                    fontSize: '16px',
                    fontStyle: 'bold',
                    color: p.textPrimary,
                    align: 'center',
                    lineSpacing: 3,
                    wordWrap: { width: 294 }
                })
                .setOrigin(0.5);
            const expPageTxt = this.add
                .text(146, 24, '', {
                    fontFamily: font,
                    fontSize: '14px',
                    fontStyle: 'bold',
                    color: p.textMuted
                })
                .setOrigin(1, 1);
            expBubble.add([expShadow, expTail, expBg, expHi, expTxt, expPageTxt]);

            const collapseBubble = () => {
                if (!expBubble.visible) return;
                this.tweens.killTweensOf(expBubble);
                this.tweens.add({
                    targets: expBubble,
                    scale: reducedMotion ? 1 : 0.82,
                    alpha: 0,
                    duration: reducedMotion ? 80 : 150,
                    ease: 'Quad.easeIn',
                    onComplete: () => {
                        expBubble.setVisible(false);
                        idleBubble.setVisible(true);
                    }
                });
            };

            const spawnMascotSparkles = () => {
                if (reducedMotion) return;
                const burstColor = hexToNumber(mascotCfg.auraColor || p.accent);
                const sparkKey = this.textures.exists('fx_star') ? 'fx_star' : 'fx_pixel_particle';
                for (let i = 0; i < 6; i++) {
                    const angle = ((Math.PI * 2) / 6) * i + 0.3;
                    const sx = heroX + Math.cos(angle) * 44;
                    const sy = counterRimY - 120 + Math.sin(angle) * 44;
                    const mote = this.add
                        .image(sx, sy, sparkKey)
                        .setTint(burstColor)
                        .setScale(1.4)
                        .setDepth(6);
                    this.tweens.add({
                        targets: mote,
                        x: sx + Math.cos(angle) * 56,
                        y: sy + Math.sin(angle) * 56 - 18,
                        alpha: 0,
                        scale: 0.4,
                        duration: 380,
                        ease: 'Quad.easeOut',
                        onComplete: () => mote.destroy()
                    });
                }
            };

            const onMascotTap = () => {
                if (!mascotCfg.interactive) return;
                AudioManager.unlock();
                AudioManager.playSfx(this, mascotCfg.tapSfxKey || 'sfx_ui_tap');
                triggerHaptic(config, 8);

                if (!reducedMotion && !isReacting) {
                    isReacting = true;
                    this.tweens.killTweensOf(mascotContainer);
                    mascotContainer.setScale(mascotCfg.tapBounceScale, 0.92);
                    this.tweens.add({
                        targets: mascotContainer,
                        scaleX: 1,
                        scaleY: 1,
                        duration: 240,
                        ease: 'Back.easeOut',
                        onComplete: () => {
                            isReacting = false;
                        }
                    });
                }

                mascotVisual.setTint(hexToNumber(mascotCfg.auraColor || p.accent));
                this.time.delayedCall(120, () => {
                    if (mascotVisual.scene) mascotVisual.clearTint();
                });

                if (hasIdleAnim && mascotVisual instanceof GameObjects.Sprite) {
                    playEntityAnim(this, mascotVisual, mascotKey, 'attack');
                }
                spawnMascotSparkles();

                if (quotes.length === 0) return;

                const currentNum = quoteIdx + 1;
                const nextQuote = quotes[quoteIdx];
                quoteIdx = (quoteIdx + 1) % quotes.length;

                idleBubble.setVisible(false);
                expTxt.setText(nextQuote);
                const boxH = Math.max(74, Math.round(expTxt.height + 36));
                expShadow.setSize(324, boxH);
                expBg.setSize(324, boxH);
                expHi.setY(-Math.round(boxH / 2) + 5);
                expTail.setY(Math.round(boxH / 2) + 2);
                expPageTxt.setText(quotes.length > 1 ? `${currentNum}/${quotes.length}` : '');
                expPageTxt.setPosition(148, Math.round(boxH / 2) - 6);

                expBubble.setVisible(true);
                this.tweens.killTweensOf(expBubble);
                expBubble.setScale(reducedMotion ? 1 : 0.78).setAlpha(0);
                this.tweens.add({
                    targets: expBubble,
                    scale: 1,
                    alpha: 1,
                    duration: reducedMotion ? 90 : 190,
                    ease: reducedMotion ? 'Quad.easeOut' : 'Back.easeOut'
                });

                if (collapseTimer) {
                    collapseTimer.remove(false);
                }
                if (mascotCfg.autoCollapseMs > 0) {
                    collapseTimer = this.time.delayedCall(mascotCfg.autoCollapseMs, collapseBubble);
                }
            };

            if (mascotCfg.interactive) {
                const mascotHit = this.add
                    .rectangle(heroX, counterRimY - 122, 260, 260, inkNum, 0)
                    .setDepth(5)
                    .setInteractive({ useHandCursor: true });
                mascotHit.on('pointerup', onMascotTap);

                idleBubble.setSize(96, 46);
                setInteractiveWithMinHitArea(idleBubble, 96, 46);
                idleBubble.on('pointerup', onMascotTap);

                expBubble.setSize(328, 96).setInteractive({ useHandCursor: true });
                expBubble.on('pointerup', onMascotTap);
            } else {
                idleBubble.setVisible(false);
            }

            // Cozy rising coffee steam puffs from counter cup
            if (mascotCfg.showAura && !reducedMotion) {
                const puffKey = this.textures.exists('fx_puff') ? 'fx_puff' : 'fx_pixel_particle';
                for (let i = 0; i < 3; i++) {
                    const steam = this.add
                        .image(660 + i * 7, 636 + stageOffsetY, puffKey)
                        .setTint(hexToNumber(p.secondary))
                        .setScale(0.75)
                        .setAlpha(0.55)
                        .setDepth(4);
                    this.tweens.add({
                        targets: steam,
                        x: steam.x + (i % 2 === 0 ? 8 : -8),
                        y: 590 + stageOffsetY,
                        scale: 1.15,
                        alpha: 0,
                        duration: 1750,
                        repeat: -1,
                        delay: i * 580
                    });
                }
            }

            this.events.once('shutdown', () => {
                if (collapseTimer) collapseTimer.remove(false);
                if (dotTimer) dotTimer.remove(false);
            });
        }

        // 5. Primary CTA Button (& optional secondary Tutorial Button when not using top icon)
        const bottomDockY = h - safe.bottom;
        const guideY = Math.max(1142 + stageOffsetY, bottomDockY - 126);
        const showBottomTutorial = !titleLayout.showGuideAsIcon;
        const tutorialY = titleLayout.showMicroGuide
            ? guideY - 140
            : Math.min(Math.max(1054, bottomDockY - 178), bottomDockY - 76);
        const ctaY = showBottomTutorial
            ? titleLayout.showMicroGuide
                ? tutorialY - 106
                : tutorialY - 114
            : titleLayout.showMicroGuide
              ? guideY - 134
              : Math.min(Math.max(1020, bottomDockY - 150), bottomDockY - 116);

        const startBtn = createNineSliceButton({
            scene: this,
            x: w / 2,
            y: ctaY,
            width: 548,
            height: titleLayout.showMicroGuide ? 96 : 112,
            component: config.ui.components.primaryButton,
            label: config.ui.copy.startButton,
            fontFamily: font,
            fontSize: config.ui.components.primaryButton.fontSize + 6,
            focusColorHex: p.accent,
            onClick: () => enterAdventure(false)
        });
        startBtn.container.setDepth(9).setAlpha(0);
        startBtn.container.y = reducedMotion ? ctaY : ctaY + 18;
        this.tweens.add({
            targets: startBtn.container,
            y: ctaY,
            alpha: 1,
            duration: reducedMotion ? 110 : 200,
            ease: reducedMotion ? 'Quad.easeOut' : 'Back.easeOut',
            onComplete: () => {
                if (reducedMotion) return;
                this.tweens.add({
                    targets: startBtn.container,
                    scale: 1.028,
                    duration: 980,
                    yoyo: true,
                    repeat: -1,
                    ease: 'Sine.easeInOut'
                });
            }
        });

        let tutorialBtn: ReturnType<typeof createNineSliceButton> | undefined;
        if (showBottomTutorial) {
            tutorialBtn = createNineSliceButton({
                scene: this,
                x: w / 2,
                y: tutorialY,
                width: titleLayout.showMicroGuide ? 316 : 352,
                height: titleLayout.showMicroGuide ? 74 : 82,
                component: config.ui.components.secondaryButton,
                label: config.ui.copy.tutorialButton,
                fontFamily: font,
                fontSize: config.ui.components.secondaryButton.fontSize + (titleLayout.showMicroGuide ? 1 : 3),
                focusColorHex: p.accent,
                onClick: openGuide
            });
            tutorialBtn.container.setDepth(9).setAlpha(0);
            tutorialBtn.container.y = reducedMotion ? tutorialY : tutorialY + 18;
            this.tweens.add({
                targets: tutorialBtn.container,
                y: tutorialY,
                alpha: 1,
                delay: reducedMotion ? 0 : 70,
                duration: reducedMotion ? 110 : 220,
                ease: reducedMotion ? 'Quad.easeOut' : 'Back.easeOut'
            });
        }

        // Keyboard focus parity (Tab/Arrows toggle focus ring; Enter/Space activates)
        let focusIndex = 0; // 0 = startBtn, 1 = tutorialBtn (if shown)
        let keyboardActive = false;
        const syncKeyboardFocus = () => {
            startBtn.setFocused(keyboardActive && focusIndex === 0);
            tutorialBtn?.setFocused(keyboardActive && focusIndex === 1);
        };

        const onKeyDown = (ev: KeyboardEvent) => {
            if (activeTutorial) return;
            if (ev.key === 'Tab' || ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
                ev.preventDefault();
                keyboardActive = true;
                if (tutorialBtn) {
                    focusIndex = focusIndex === 0 ? 1 : 0;
                } else {
                    focusIndex = 0;
                }
                syncKeyboardFocus();
            } else if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                if (keyboardActive && focusIndex === 1 && tutorialBtn) {
                    openGuide();
                } else {
                    enterAdventure(false);
                }
            } else if (ev.key === '?' || ev.key === 'h' || ev.key === 'H') {
                openGuide();
            }
        };
        this.input.keyboard?.on('keydown', onKeyDown);
        this.events.once('shutdown', () => {
            this.input.keyboard?.off('keydown', onKeyDown);
        });

        // 6. Micro Guide (3 Steps) cleanly integrated over wooden floor
        if (titleLayout.showMicroGuide && config.ui.copy.microGuide.length > 0) {
            this.add
                .rectangle(w / 2, guideY, 648, 128, hexToNumber(p.ink), 0.88)
                .setStrokeStyle(4, hexToNumber(p.primaryDark))
                .setDepth(4);

            const steps = config.ui.copy.microGuide.slice(0, 3);
            const colWidth = 608 / steps.length;
            const stepTextHex = pickReadableTextColor(p.accent, p.textLight, p.ink);
            steps.forEach((step, idx) => {
                const cx = w / 2 - 304 + colWidth * (idx + 0.5);
                const badge = createBeveledBadge({
                    scene: this,
                    x: cx,
                    y: guideY - 24,
                    width: 48,
                    height: 36,
                    fillHex: p.accent,
                    inkHex: p.ink,
                    text: step.step,
                    textColorHex: stepTextHex,
                    fontFamily: font,
                    fontSize: 18,
                    shadowOffset: 2
                });
                badge.container.setDepth(6);
                this.add
                    .text(cx, guideY + 26, step.label, {
                        fontFamily: bodyFont,
                        fontSize: '17px',
                        fontStyle: 'bold',
                        color: p.textLight,
                        align: 'center',
                        wordWrap: { width: colWidth - 14 }
                    })
                    .setOrigin(0.5)
                    .setDepth(6);
            });
        }
    }
}
