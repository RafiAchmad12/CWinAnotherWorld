import type { GameObjects, Scene } from 'phaser';
import { hexToNumber } from '../../config/ConfigLoader';
import { prefersReducedMotion } from '../../graphics/ThemedUI';
import { GameStore } from '../../systems/GameStore';
import type { StageAmbientFxType } from '../../types/config';

interface AmbientMote {
    sprite: GameObjects.Image;
    vx: number;
    vy: number;
    phase: number;
    baseAlpha: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    pulseSpeed: number;
    spinSpeed: number;
}

/** Drifting motes that give each place its mood. They live as long as the stage they are added to. */
export class AmbientFx {
    private readonly motes: AmbientMote[] = [];

    constructor(
        scene: Scene,
        parent: GameObjects.Container,
        area: { width: number; top: number; height: number },
        bgKey: string,
        chosen?: StageAmbientFxType
    ) {
        const { width: w, top: stageTop, height: stageH } = area;
        let mode: StageAmbientFxType = chosen ?? 'steam';
        if (!chosen) {
            if (bgKey.includes('forest')) mode = 'fireflies';
            else if (bgKey.includes('barren')) mode = 'dust';
            else if (bgKey.includes('meadow')) mode = 'breeze';
            else if (bgKey.includes('volcano')) mode = 'embers';
        }
        if (mode === 'none') return;

        const p = GameStore.getConfig().theme.palette;
                const minY = stageTop + 28;
        const maxY = stageTop + Math.round(stageH * 0.72);
        const ambientLayer = scene.add.container(0, 0);
        parent.add(ambientLayer);

        // Subtle atmospheric sunbeams on forest/meadow stages for distinct biome mood
        if ((mode === 'fireflies' || mode === 'breeze') && scene.textures.exists('fx_light_shaft')) {
            const beamColor = hexToNumber(mode === 'fireflies' ? p.secondary : p.accent);
            for (let b = 0; b < 2; b++) {
                const beam = scene.add
                    .image(160 + b * 360, stageTop + stageH * 0.36, 'fx_light_shaft')
                    .setTint(beamColor)
                    .setDisplaySize(130, stageH * 0.74)
                    .setAngle(mode === 'fireflies' ? -12 : 10)
                    .setAlpha(mode === 'fireflies' ? 0.14 : 0.12);
                ambientLayer.add(beam);
            }
        }

        const pickFxTex = (preferred: string): string =>
            scene.textures.exists(preferred) ? preferred : 'fx_pixel_particle';
        const moteCount = 8;

        for (let i = 0; i < moteCount; i++) {
            const x = 44 + ((i * 94) % (w - 88));
            const y = minY + ((i * 61) % Math.max(40, maxY - minY));
            let texKey = pickFxTex('fx_puff');
            let color = hexToNumber(p.secondary);
            let scale = 0.9;
            let vx = 4;
            let vy = -18;
            let baseAlpha = 0.38;
            let pulseSpeed = 2.0;
            let spinSpeed = 0;

            if (mode === 'fireflies') {
                texKey = pickFxTex('fx_spark');
                color = hexToNumber(i % 2 === 0 ? p.accent : p.hpBarHero);
                scale = 1.15;
                vx = i % 2 === 0 ? 12 : -12;
                vy = -8;
                baseAlpha = 0.82;
                pulseSpeed = 2.8;
            } else if (mode === 'dust') {
                texKey = 'fx_pixel_particle';
                color = hexToNumber(i % 2 === 0 ? p.accent : p.primary);
                scale = 1.45;
                vx = 38 + (i % 3) * 10;
                vy = -4;
                baseAlpha = 0.45;
                pulseSpeed = 1.5;
            } else if (mode === 'breeze') {
                texKey = pickFxTex('fx_leaf');
                color = hexToNumber(i % 2 === 0 ? p.hpBarHero : p.accent);
                scale = 1.25;
                vx = -(38 + (i % 3) * 12);
                vy = 18;
                baseAlpha = 0.78;
                pulseSpeed = 0;
                spinSpeed = 75;
            } else if (mode === 'embers') {
                texKey = pickFxTex('fx_ember');
                color = hexToNumber(i % 2 === 0 ? p.accent : p.hpBarEnemy);
                scale = i % 2 === 0 ? 1.65 : 1.2;
                vx = i % 2 === 0 ? 12 : -12;
                vy = -(30 + (i % 3) * 12);
                baseAlpha = 0.88;
                pulseSpeed = 3.4;
            }

            const sprite = scene.add
                .image(x, y, texKey)
                .setTint(color)
                .setScale(scale)
                .setAlpha(baseAlpha);
            ambientLayer.add(sprite);
            this.motes.push({
                sprite,
                vx,
                vy,
                phase: i * 1.1,
                baseAlpha,
                minX: -16,
                maxX: w + 16,
                minY,
                maxY,
                pulseSpeed,
                spinSpeed
            });
        }
    }

    public update(time: number, delta: number): void {
        if (this.motes.length === 0 || prefersReducedMotion()) return;
        const dt = Math.min(0.05, delta * 0.001);
        const t = time * 0.001;
        for (let i = 0; i < this.motes.length; i++) {
            const m = this.motes[i];
            const s = m.sprite;
            s.x += m.vx * dt;
            s.y += m.vy * dt;
            if (m.spinSpeed !== 0) {
                s.angle += m.spinSpeed * dt;
            }
            if (m.pulseSpeed > 0) {
                s.alpha = m.baseAlpha * (0.45 + 0.55 * Math.sin(t * m.pulseSpeed + m.phase));
            }
            if (s.x < m.minX) s.x = m.maxX;
            else if (s.x > m.maxX) s.x = m.minX;
            if (s.y < m.minY) s.y = m.maxY;
            else if (s.y > m.maxY) s.y = m.minY;
        }
    }
}
