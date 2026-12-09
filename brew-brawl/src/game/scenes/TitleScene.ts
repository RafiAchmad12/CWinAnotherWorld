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

export class TitleScene extends Scene {
    constructor() {
        super('TitleScene');
    }

    public create(): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const w = config.render.logicalWidth;
        const h = config.render.logicalHeight;
        const font = resolveFontFamily(config);

        this.cameras.main.setBackgroundColor(config.render.backgroundColor);
        AudioManager.startBgm(this, 'bgm_title', config);

        // 1. Backdrop
        createPixelSceneBackdrop(this, 'bg_title', config);

        // 2. Floating Portal Sparkles
        const sparkleCount = config.ui.layout.title.sparkleCount;
        for (let i = 0; i < sparkleCount; i++) {
            const sx = 64 + ((i * 97) % (w - 128));
            const sy = 140 + ((i * 137) % (h - 380));
            const rect = this.add
                .rectangle(sx, sy, 14, 14, hexToNumber(p.accent))
                .setStrokeStyle(3, hexToNumber(p.ink));
            this.tweens.add({
                targets: rect,
                y: sy - 22,
                scale: 1.25,
                alpha: 0.45,
                duration: 1300 + (i % 4) * 320,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut',
                delay: i * 180
            });
        }

        // 3. Brand Header Badge Panel (with Balatro-style offset drop shadow)
        this.add
            .rectangle(w / 2 + 4, 218, 640, 260, hexToNumber(p.ink), 0.55)
            .setDepth(1);
        const badgePanel = createPanel(this, w / 2, 210, 640, 260, config.ui.components.panel);
        badgePanel.setDepth(2);

        const tagText = this.add
            .text(w / 2, 118, config.meta.brandTag.toUpperCase(), {
                fontFamily: font,
                fontSize: '17px',
                fontStyle: 'bold',
                color: p.ink
            })
            .setOrigin(0.5)
            .setDepth(4);
        this.add
            .rectangle(w / 2, 118, Math.max(250, Math.min(560, tagText.width + 54)), 40, hexToNumber(p.accent))
            .setStrokeStyle(4, hexToNumber(p.ink))
            .setDepth(3);

        this.add
            .text(w / 2, 182, config.meta.gameTitle, {
                fontFamily: font,
                fontSize: '46px',
                fontStyle: 'bold',
                color: p.primary,
                stroke: p.ink,
                strokeThickness: 8,
                align: 'center',
                wordWrap: { width: 580 }
            })
            .setOrigin(0.5)
            .setDepth(4);

        const subLine = [config.meta.brandName, config.meta.subtitle].filter(Boolean).join(' • ');
        this.add
            .text(w / 2, 240, subLine, {
                fontFamily: font,
                fontSize: '20px',
                fontStyle: 'bold',
                color: p.textPrimary,
                align: 'center'
            })
            .setOrigin(0.5)
            .setDepth(4);

        this.add
            .text(w / 2, 286, config.ui.copy.tagline, {
                fontFamily: font,
                fontSize: '18px',
                color: p.textMuted,
                align: 'center',
                wordWrap: { width: 580 }
            })
            .setOrigin(0.5)
            .setDepth(4);

        // 4. Center Portal + Hero Showcase
        const portalY = 585;
        if (config.ui.layout.title.showPortalRing) {
            const outerGlow = this.add
                .circle(w / 2, portalY, 154, hexToNumber(p.primary), 0.3)
                .setStrokeStyle(6, hexToNumber(p.ink));
            const midRing = this.add
                .circle(w / 2, portalY, 134, hexToNumber(p.primary))
                .setStrokeStyle(6, hexToNumber(p.ink));
            const innerRing = this.add.circle(w / 2, portalY, 100, hexToNumber(p.accent));

            this.tweens.add({
                targets: [outerGlow, midRing, innerRing],
                scale: 1.05,
                duration: 1200,
                yoyo: true,
                repeat: -1,
                ease: 'Sine.easeInOut'
            });
        }

        const heroSprite = createEntityDisplay(this, w / 2, portalY - 4, config.hero.spriteKey, 164, 164).setDepth(5);

        this.tweens.add({
            targets: heroSprite,
            y: portalY - 14,
            duration: 450,
            yoyo: true,
            repeat: -1,
            ease: 'Stepped',
            easeParams: [2]
        });

        const heroTag = [config.hero.name, config.hero.role].filter(Boolean).join(' — ');
        this.add
            .rectangle(w / 2, portalY + 178, 410, 46, hexToNumber(p.ink), 0.92)
            .setStrokeStyle(3, hexToNumber(p.accent))
            .setDepth(5);
        this.add
            .text(w / 2, portalY + 178, heroTag, {
                fontFamily: font,
                fontSize: '18px',
                fontStyle: 'bold',
                color: p.textLight
            })
            .setOrigin(0.5)
            .setDepth(6);

        // 5. Primary CTA Button
        const ctaY = config.ui.layout.title.showMicroGuide ? 920 : 980;
        const startBtn = createNineSliceButton({
            scene: this,
            x: w / 2,
            y: ctaY,
            width: 560,
            height: 102,
            component: config.ui.components.primaryButton,
            label: config.ui.copy.startButton,
            fontFamily: font,
            fontSize: 28,
            onClick: () => {
                AudioManager.unlock();
                AudioManager.playSfx(this, 'sfx_ui_tap');
                if (config.ui.layout.orderBoard.enableOrderBoard) {
                    this.scene.start('OrderBoardScene');
                } else {
                    const firstTask = config.tasks[0];
                    this.scene.start('BattleScene', { taskId: firstTask.id });
                }
            }
        });
        startBtn.container.setDepth(6);

        // 6. Micro Guide (3 Steps) cleanly integrated over wooden floor
        if (config.ui.layout.title.showMicroGuide && config.ui.copy.microGuide.length > 0) {
            const guideY = 1136;
            this.add
                .rectangle(w / 2, guideY, 648, 138, hexToNumber(p.ink), 0.88)
                .setStrokeStyle(4, hexToNumber(p.primaryDark))
                .setDepth(4);

            const steps = config.ui.copy.microGuide.slice(0, 3);
            const colWidth = 608 / steps.length;
            steps.forEach((step, idx) => {
                const cx = w / 2 - 304 + colWidth * (idx + 0.5);
                this.add
                    .rectangle(cx, guideY - 26, 46, 36, hexToNumber(p.accent))
                    .setStrokeStyle(3, hexToNumber(p.ink))
                    .setDepth(5);
                this.add
                    .text(cx, guideY - 26, step.step, {
                        fontFamily: font,
                        fontSize: '18px',
                        fontStyle: 'bold',
                        color: p.ink
                    })
                    .setOrigin(0.5)
                    .setDepth(6);
                this.add
                    .text(cx, guideY + 28, step.label, {
                        fontFamily: font,
                        fontSize: '18px',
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
