import { type GameObjects, Math as PhaserMath, type Scene } from 'phaser';
import { hexToNumber } from '../../config/ConfigLoader';
import { playVfxSheet, prefersReducedMotion, resolveFontFamily } from '../../graphics/ThemedUI';
import { GameStore } from '../../systems/GameStore';

/** Ground line of a unit, relative to the centre of its container. */
export const UNIT_FOOT_Y = 76;

/** Short-lived battle effects. Each one uses its sprite sheet when there is one, else drawn shapes. */
export class BattleVfx {
    constructor(
        private readonly scene: Scene,
        public readonly layer: GameObjects.Container
    ) {}

    public floatingText(x: number, y: number, text: string, colorHex: string, scaleBoost = 1): void {
        const config = GameStore.getConfig();
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const reducedMotion = prefersReducedMotion();

        const floatTxt = this.scene.add
            .text(x, y, text, {
                fontFamily: font,
                fontSize: `${Math.round(34 * scaleBoost)}px`,
                fontStyle: 'bold',
                color: colorHex,
                stroke: p.ink,
                strokeThickness: 8
            })
            .setOrigin(0.5);
        this.layer.add(floatTxt);

        if (reducedMotion) {
            this.scene.tweens.add({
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
        this.scene.tweens.add({
            targets: floatTxt,
            scale: 1.22,
            duration: 90,
            ease: 'Back.easeOut',
            onComplete: () => {
                if (!floatTxt.scene) return;
                this.scene.tweens.add({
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

    public particles(
        x: number,
        y: number,
        colorHex: string,
        count = 6,
        preferredTex = 'fx_pixel_particle'
    ): void {
        if (prefersReducedMotion()) return;
        const texKey = this.scene.textures.exists(preferredTex) ? preferredTex : 'fx_pixel_particle';
        const tint = hexToNumber(colorHex);
        for (let i = 0; i < count; i++) {
            const angle = ((Math.PI * 2) / count) * i + Math.random() * 0.35;
            const dist = 38 + Math.random() * 48;
            const part = this.scene.add.image(x, y, texKey).setTint(tint).setScale(1.5);
            this.layer.add(part);

            this.scene.tweens.add({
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

    public cardTrail(
        fromX: number,
        fromY: number,
        toX: number,
        toY: number,
        colorHex: string
    ): void {
        if (prefersReducedMotion()) return;
        const texKey = this.scene.textures.exists('fx_spark') ? 'fx_spark' : 'fx_pixel_particle';
        const tint = hexToNumber(colorHex);
        for (let i = 0; i < 4; i++) {
            const t = (i + 1) / 5;
            const mx = PhaserMath.Linear(fromX, toX, t) + (Math.random() - 0.5) * 18;
            const my = PhaserMath.Linear(fromY, toY, t) - Math.sin(t * Math.PI) * 32;
            const mote = this.scene.add.image(mx, my, texKey).setTint(tint).setScale(1.25).setAlpha(0);
            this.layer.add(mote);
            this.scene.tweens.add({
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

    public slash(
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
        if (playVfxSheet(this.scene, this.layer, config, vfxKey ?? vfx.slash, x, y, { flipX, scale: isHeavy ? 1.25 : 1 })) {
            playVfxSheet(this.scene, this.layer, config, vfx.impact, x, y, { scale: isHeavy ? 0.9 : 0.8 });
            if (isHeavy) playVfxSheet(this.scene, this.layer, config, vfx.heavy, x, y + UNIT_FOOT_Y - 90, { scale: 1.15 });
            return;
        }
        const tint = hexToNumber(colorHex);

        if (this.scene.textures.exists('fx_slash')) {
            const slash = this.scene.add
                .image(x, y - 6, 'fx_slash')
                .setTint(tint)
                .setFlipX(!facingRight)
                .setAngle(facingRight ? -24 : 24)
                .setScale(isHeavy ? 2.4 : 1.85)
                .setAlpha(0.95);
            this.layer.add(slash);
            this.scene.tweens.add({
                targets: slash,
                angle: facingRight ? 28 : -28,
                scale: isHeavy ? 2.85 : 2.2,
                alpha: 0,
                duration: isHeavy ? 220 : 175,
                ease: 'Cubic.easeOut',
                onComplete: () => slash.destroy()
            });
        }

        if (this.scene.textures.exists('fx_ring')) {
            const ring = this.scene.add
                .image(x, y, 'fx_ring')
                .setTint(tint)
                .setScale(0.75)
                .setAlpha(0.85);
            this.layer.add(ring);
            this.scene.tweens.add({
                targets: ring,
                scale: isHeavy ? 3.4 : 2.5,
                alpha: 0,
                duration: isHeavy ? 260 : 210,
                ease: 'Cubic.easeOut',
                onComplete: () => ring.destroy()
            });
        }
    }

    public shield(x: number, y: number, colorHex: string): void {
        if (prefersReducedMotion()) return;
        const config = GameStore.getConfig();
        if (playVfxSheet(this.scene, this.layer, config, config.ui.vfx.shield, x, y, { scale: 1.15 })) return;
        const tint = hexToNumber(colorHex);
        if (this.scene.textures.exists('fx_shield')) {
            const emblem = this.scene.add.image(x, y - 10, 'fx_shield').setTint(tint).setScale(2.0).setAlpha(0.95);
            this.layer.add(emblem);
            this.scene.tweens.add({
                targets: emblem,
                y: y - 34,
                scale: 2.8,
                alpha: 0,
                duration: 290,
                ease: 'Cubic.easeOut',
                onComplete: () => emblem.destroy()
            });
        }
        if (this.scene.textures.exists('fx_ring')) {
            const ring = this.scene.add.image(x, y, 'fx_ring').setTint(tint).setScale(1.1).setAlpha(0.8);
            this.layer.add(ring);
            this.scene.tweens.add({
                targets: ring,
                scale: 3.1,
                alpha: 0,
                duration: 280,
                ease: 'Cubic.easeOut',
                onComplete: () => ring.destroy()
            });
        }
        this.particles(x, y, colorHex, 7, 'fx_spark');
    }

    public heal(x: number, y: number, colorHex: string): void {
        if (prefersReducedMotion()) return;
        const config = GameStore.getConfig();
        if (playVfxSheet(this.scene, this.layer, config, config.ui.vfx.heal, x, y, { scale: 1.15 })) return;
        const tint = hexToNumber(colorHex);
        const plusKey = this.scene.textures.exists('fx_plus') ? 'fx_plus' : 'fx_pixel_particle';
        for (let i = 0; i < 6; i++) {
            const px = x + (i - 2.5) * 24;
            const py = y + 26 + (i % 2) * 14;
            const plus = this.scene.add.image(px, py, plusKey).setTint(tint).setScale(1.5).setAlpha(0.95);
            this.layer.add(plus);
            this.scene.tweens.add({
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
        if (this.scene.textures.exists('fx_glow')) {
            const glow = this.scene.add.image(x, y, 'fx_glow').setTint(tint).setDisplaySize(190, 190).setAlpha(0.5);
            this.layer.add(glow);
            this.scene.tweens.add({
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

    public buff(x: number, y: number, colorHex: string): void {
        if (prefersReducedMotion()) return;
        const config = GameStore.getConfig();
        if (playVfxSheet(this.scene, this.layer, config, config.ui.vfx.buff, x, y, { scale: 1.15 })) return;
        const tint = hexToNumber(colorHex);
        if (this.scene.textures.exists('fx_ring')) {
            const ring = this.scene.add.image(x, y, 'fx_ring').setTint(tint).setScale(0.9).setAlpha(0.9);
            this.layer.add(ring);
            this.scene.tweens.add({
                targets: ring,
                scale: 3.3,
                alpha: 0,
                duration: 300,
                ease: 'Cubic.easeOut',
                onComplete: () => ring.destroy()
            });
        }
        this.particles(x, y - 12, colorHex, 9, 'fx_star');
    }
}
