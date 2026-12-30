import { Math as PhaserMath, TintModes, type Scene } from 'phaser';
import { hexToNumber } from '../../config/ConfigLoader';
import {
    createEntityDisplay,
    createPanel,
    playVfxSheet,
    prefersReducedMotion,
    resolveBodyFontFamily,
    resolveFontFamily,
    triggerHaptic
} from '../../graphics/ThemedUI';
import { AudioManager } from '../../systems/AudioManager';
import { GameStore } from '../../systems/GameStore';
import type { EnemyDef, TaskDef } from '../../types/config';
import type { BattleVfx } from './BattleVfx';

interface PayoffOptions {
    task: TaskDef;
    enemyDef: EnemyDef;
    /** Where the beaten enemy stands. */
    from: { x: number; y: number };
    centerY: number;
    onDone: () => void;
}

/** Drop -> brew -> serve. Tapping anywhere jumps straight to the end. */
export function playBrewPayoff(scene: Scene, vfx: BattleVfx, opts: PayoffOptions): void {
    const { task, enemyDef, from, centerY: cy, onDone } = opts;
    const config = GameStore.getConfig();
    const p = config.theme.palette;
    const copy = config.ui.copy;
    const font = resolveFontFamily(config);
    const reducedMotion = prefersReducedMotion();
    const w = scene.scale.width || config.render.logicalWidth;
    const h = scene.scale.height || config.render.logicalHeight;
    // Beats are shares of the configured length so the pacing survives any setting
    const total = reducedMotion ? 900 : config.ui.layout.result.payoffMs;

    let finished = false;
    const finish = () => {
        if (finished || !scene.scene.isActive()) return;
        finished = true;
        onDone();
    };

    const blocker = scene.add
        .rectangle(w / 2, h / 2, w, h, hexToNumber(p.bgDark), 0)
        .setDepth(50)
        .setInteractive();
    scene.tweens.add({ targets: blocker, fillAlpha: 0.72, delay: total * 0.12, duration: total * 0.14 });
    scene.time.delayedCall(250, () => blocker.once('pointerdown', finish));

    const stage = scene.add.container(w / 2, cy).setDepth(52).setAlpha(0);
    const panel = createPanel(scene, 0, 0, 480, 400, config.ui.components.panel);
    const title = scene.add
        .text(0, -148, copy.brewingLabel, {
            fontFamily: font,
            fontSize: '34px',
            fontStyle: 'bold',
            color: p.primaryDark
        })
        .setOrigin(0.5);
    const menu = createEntityDisplay(scene, 0, -14, task.menuIconKey, 192, 192, false);
    const silhouette = createEntityDisplay(scene, 0, -14, task.menuIconKey, 192, 192, false)
        .setTint(hexToNumber(p.textMuted))
        .setTintMode(TintModes.FILL)
        .setAlpha(0.35);
    menu.setVisible(false);
    const barW = 340;
    const barBg = scene.add
        .rectangle(0, 122, barW + 8, 34, hexToNumber(p.bgDark))
        .setStrokeStyle(4, hexToNumber(p.ink));
    const barFill = scene.add
        .rectangle(-barW / 2, 122, barW, 26, hexToNumber(p.primary))
        .setOrigin(0, 0.5)
        .setScale(0, 1);
    const caption = scene.add
        .text(0, 122, task.menuName, {
            fontFamily: font,
            fontSize: '30px',
            fontStyle: 'bold',
            color: p.textPrimary,
            align: 'center',
            wordWrap: { width: 430 }
        })
        .setOrigin(0.5)
        .setVisible(false);
    stage.add([panel, title, silhouette, menu, barBg, barFill, caption]);

    const skip = scene.add
        .text(w / 2, cy + 250, copy.skipHint, {
            fontFamily: resolveBodyFontFamily(config),
            fontSize: '22px',
            fontStyle: 'bold',
            color: p.textLight
        })
        .setOrigin(0.5)
        .setDepth(52)
        .setAlpha(0);
    scene.tweens.add({ targets: [stage, skip], alpha: 1, delay: total * 0.14, duration: total * 0.1 });

    // The ingredient arcs from the beaten enemy into the dish
    const dropKey =
        enemyDef.dropIconKey && scene.textures.exists(enemyDef.dropIconKey)
            ? enemyDef.dropIconKey
            : enemyDef.spriteKey;
    const drop = createEntityDisplay(scene, from.x, from.y, dropKey, 96, 96, !reducedMotion).setDepth(54);
    const dropFrom = { x: drop.x, y: drop.y };
    const flight = { t: 0 };
    scene.tweens.add({
        targets: flight,
        t: 1,
        delay: total * 0.16,
        duration: total * 0.26,
        ease: 'Sine.easeInOut',
        onUpdate: () => {
            drop.x = PhaserMath.Linear(dropFrom.x, w / 2, flight.t);
            drop.y = PhaserMath.Linear(dropFrom.y, cy - 14, flight.t) - Math.sin(flight.t * Math.PI) * 130;
        },
        onComplete: () => {
            drop.destroy();
            AudioManager.playSfx(scene, 'sfx_heal');
            if (!reducedMotion) {
                vfx.layer.setDepth(55);
                playVfxSheet(scene, vfx.layer, config, config.ui.vfx.steam, w / 2, cy - 14, { scale: 1.4 });
            }
            scene.tweens.add({
                targets: barFill,
                scaleX: 1,
                duration: total * 0.24,
                ease: 'Quad.easeInOut',
                onComplete: () => {
                    title.setText(copy.servedLabel).setColor(p.success);
                    silhouette.setVisible(false);
                    barBg.setVisible(false);
                    barFill.setVisible(false);
                    caption.setVisible(true);
                    menu.setVisible(true);
                    const idleKey = `${task.menuIconKey}:idle`;
                    if (!reducedMotion) {
                        if (scene.anims.exists(idleKey)) menu.play(idleKey);
                        scene.tweens.add({
                            targets: menu,
                            scale: { from: menu.scale * 0.7, to: menu.scale },
                            duration: 220,
                            ease: 'Back.easeOut'
                        });
                    }
                    vfx.particles(w / 2, cy - 14, p.accent, 14, 'fx_star');
                    triggerHaptic(config, [18, 24, 30]);
                    AudioManager.playSfx(scene, 'sfx_victory');
                    scene.time.delayedCall(total * 0.34, finish);
                }
            });
        }
    });
}
