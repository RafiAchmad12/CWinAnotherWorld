import { GameObjects, Scene, Math as PhaserMath } from 'phaser';
import { formatCopy, hexToNumber } from '../config/ConfigLoader';
import { AudioManager } from '../systems/AudioManager';
import { GameStore } from '../systems/GameStore';
import type { GameConfig, TaskDef } from '../types/config';
import {
    createEntityDisplay,
    createNineSliceButton,
    createPanel,
    createUnitPortrait,
    fitInBox,
    playEntityAnim,
    prefersReducedMotion,
    resolveFontFamily,
    triggerHaptic,
    type ThemedButtonHandle
} from './ThemedUI';

/** Map geometry in texels of the floor art, which has its door on the left and is mirrored on odd floors. */
const TX = 4;
const WIDTH = 180;
const PITCH = 44;
const DOOR = { x: 8, y: 11 };
const STAIRS = { x: 60, y: 47 };
const LAMPS = [
    { x: 37, y: 20 },
    { x: 45, y: 16 },
    { x: 53, y: 12 }
];
const LANDING = { x: 58, y: 53 };
const DOORSTEP = { x: 30, y: 60 };
const STAIR_TOP = { x: 74, y: 55 };
const LABEL = { x: 4, y: 84 };
const HEADER_H = 128;
const PANEL_H = 268;

interface Floor {
    task: TaskDef;
    index: number;
    unlocked: boolean;
    done: boolean;
    door: GameObjects.Sprite;
    mirrored: boolean;
    y: number;
}

/** True when every piece of map art is loaded; otherwise callers keep the ticket list. */
export function canShowStageMap(scene: Scene, config: GameConfig): boolean {
    const m = config.ui.stageMap;
    return (
        config.ui.layout.orderBoard.view === 'stairs' &&
        config.tasks.length > 0 &&
        [m.door, m.floor, m.stairs, m.lampOn, m.lampOff].every((k) => k && scene.textures.exists(k)) &&
        scene.anims.exists(`${m.door}:open`)
    );
}

/** Descending staircase where each task is a door. Picking a door walks the hero there. */
export class StageMap {
    private readonly config = GameStore.getConfig();
    private readonly world: GameObjects.Container;
    private readonly floors: Floor[] = [];
    private readonly hero: GameObjects.Sprite;
    private readonly marker: GameObjects.Image;
    private readonly originX: number;
    private readonly topY: number;
    private readonly viewBottom: number;
    private readonly maxScroll: number;
    private panel?: GameObjects.Container;
    private cta?: ThemedButtonHandle;
    private selected = 0;
    private walking = false;
    private pendingEnter = false;
    private entering = false;
    private walkRun = 0;

    constructor(
        private readonly scene: Scene,
        private readonly onExit: () => void
    ) {
        const { config } = this;
        const w = scene.scale.width;
        const h = scene.scale.height;
        const safe = GameStore.getSafeInsets();
        this.originX = Math.round((w - WIDTH * TX) / 2);
        this.viewBottom = h - PANEL_H - safe.bottom;
        const mapH = ((config.tasks.length - 1) * PITCH + LABEL.y + 16) * TX;
        const viewTop = HEADER_H + safe.top;
        this.topY = viewTop + Math.max(0, Math.round((this.viewBottom - viewTop - mapH) / 2));
        this.maxScroll = Math.max(0, this.topY + mapH - this.viewBottom);

        this.world = scene.add.container(0, 0).setDepth(2);
        config.tasks.forEach((task, i) => this.buildFloor(task, i));
        const next = this.floors.find((f) => f.unlocked && !f.done) ?? this.floors[0];
        this.selected = next.index;

        const start = this.at(next, LANDING);
        this.hero = createEntityDisplay(scene, start.x, start.y, config.hero.spriteKey, 132, 132, !prefersReducedMotion());
        const sheet = config.assets.spritesheets[this.hero.texture.key];
        if (sheet?.anchorY && sheet.displayScale) {
            this.hero.setOrigin(0.5, sheet.anchorY).setScale(3);
        } else {
            this.hero.setOrigin(0.5, 1);
        }
        this.hero.setFlipX(!next.mirrored);
        this.marker = scene.add.image(0, 0, config.ui.icons.buff).setFlipY(true);
        fitInBox(this.marker, 40, 40);
        this.world.add([this.hero, this.marker]);
        this.placeMarker();
        if (!prefersReducedMotion()) {
            scene.tweens.add({ targets: this.marker, scaleY: this.marker.scaleY * 0.8, duration: 420, yoyo: true, repeat: -1 });
        }

        this.buildHeader(w, safe.top);
        this.buildPanel();
        this.scrollTo(next, 0);
        this.bindInput();
    }

    private at(floor: Floor, p: { x: number; y: number }): { x: number; y: number } {
        return {
            x: this.originX + (floor.mirrored ? WIDTH - p.x : p.x) * TX,
            y: floor.y + p.y * TX
        };
    }

    private place(key: string, floor: { mirrored: boolean; y: number }, p: { x: number; y: number }): GameObjects.Image {
        const img = this.scene.add.image(0, 0, key).setOrigin(0).setScale(TX).setFlipX(floor.mirrored);
        img.setPosition(this.originX + (floor.mirrored ? WIDTH - p.x - img.width : p.x) * TX, floor.y + p.y * TX);
        this.world.add(img);
        return img;
    }

    private buildFloor(task: TaskDef, index: number): void {
        const { scene, config } = this;
        const map = config.ui.stageMap;
        const p = config.theme.palette;
        const spot = { mirrored: index % 2 === 1, y: this.topY + index * PITCH * TX };
        const unlocked = GameStore.isTaskUnlocked(task, index);
        const done = GameStore.isTaskCompleted(task.id);

        this.place(map.floor, spot, { x: 0, y: 0 });
        LAMPS.forEach((lamp, i) => this.place(unlocked && i < task.difficulty ? map.lampOn : map.lampOff, spot, lamp));
        if (index < config.tasks.length - 1) this.place(map.stairs, spot, STAIRS);

        const door = scene.add.sprite(0, 0, map.door, 0).setOrigin(0).setScale(TX).setFlipX(spot.mirrored);
        door.setPosition(this.originX + (spot.mirrored ? WIDTH - DOOR.x - door.width : DOOR.x) * TX, spot.y + DOOR.y * TX);
        this.world.add(door);
        door.play(`${map.door}:${!unlocked ? 'locked' : done ? 'cleared' : 'idle'}`);
        if (prefersReducedMotion()) door.anims.pause();

        const floor: Floor = { task, index, unlocked, done, door, y: spot.y, mirrored: spot.mirrored };
        this.floors.push(floor);

        const icon = createEntityDisplay(scene, 0, 0, task.menuIconKey, 48, 48, false);
        const left = this.at(floor, LABEL).x + (floor.mirrored ? -232 : 0);
        const labelY = floor.y + (LABEL.y + 7) * TX;
        icon.setPosition(left + 24, labelY);
        const name = scene.add
            .text(left + 56, labelY, task.menuName, {
                fontFamily: resolveFontFamily(config),
                fontSize: '22px',
                fontStyle: 'bold',
                color: p.textLight,
                stroke: p.ink,
                strokeThickness: 5,
                lineSpacing: -4,
                wordWrap: { width: 176 }
            })
            .setOrigin(0, 0.5);
        this.world.add([icon, name]);
        if (!unlocked) {
            icon.setAlpha(0.45);
            name.setAlpha(0.6);
        }
        if (done) {
            const check = scene.add.image(door.x + door.displayWidth / 2, door.y + 14, config.ui.icons.check);
            fitInBox(check, 48, 48);
            this.world.add(check);
        }
    }

    private buildHeader(w: number, safeTop: number): void {
        const { scene, config } = this;
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const cy = 68 + safeTop;
        scene.add.rectangle(w / 2, (HEADER_H + safeTop) / 2, w, HEADER_H + safeTop, hexToNumber(p.bgDark), 0.88).setDepth(18);
        const iconButton = (x: number, iconKey: string, onClick: () => void) => {
            const btn = createNineSliceButton({
                scene, x, y: cy, width: 80, height: 80, component: config.ui.components.hudButton, label: '',
                fontFamily: font, iconKey, iconSize: 48, focusColorHex: p.accent, onClick
            });
            btn.icon?.setX(0);
            btn.container.setDepth(21);
            return btn;
        };
        iconButton(76, config.ui.icons.back, () => {
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            this.onExit();
        });
        const soundKey = () => (GameStore.isSoundEnabled() ? config.ui.icons.soundOn : config.ui.icons.soundOff);
        const sound = iconButton(w - 76, soundKey(), () => {
            AudioManager.unlock();
            GameStore.toggleSound();
            AudioManager.syncSoundState(scene, config);
            AudioManager.playSfx(scene, 'sfx_ui_toggle');
            sound.icon?.setTexture(soundKey());
        });
        const done = this.floors.filter((f) => f.done).length;
        scene.add
            .text(w / 2, cy - 18, config.ui.copy.taskBoardTitle, {
                fontFamily: font, fontSize: '36px', fontStyle: 'bold', color: p.accent, stroke: p.ink, strokeThickness: 8
            })
            .setOrigin(0.5)
            .setDepth(21);
        scene.add
            .text(w / 2, cy + 24, formatCopy(config.ui.copy.taskProgressFormat, { done, total: this.floors.length }), {
                fontFamily: font, fontSize: '24px', fontStyle: 'bold', color: p.textLight
            })
            .setOrigin(0.5)
            .setDepth(21);
    }

    private buildPanel(): void {
        const { scene, config } = this;
        const p = config.theme.palette;
        const copy = config.ui.copy;
        const font = resolveFontFamily(config);
        const w = scene.scale.width;
        const safe = GameStore.getSafeInsets();
        const floor = this.floors[this.selected];
        const { task } = floor;
        const cy = scene.scale.height - safe.bottom - PANEL_H / 2;
        this.panel?.destroy(true);
        this.cta?.container.destroy(true);

        const enemy = config.enemies.find((e) => e.id === (task.waves[0]?.enemyId ?? task.enemyId)) ?? config.enemies[0];
        const best = GameStore.getBestTaskResult(task.id);
        const panel = scene.add.container(0, 0).setDepth(20);
        panel.add([
            scene.add.rectangle(w / 2, cy + safe.bottom / 2, w, PANEL_H + safe.bottom, hexToNumber(p.bgDark), 0.94),
            createPanel(scene, w / 2, cy, 688, PANEL_H - 20, config.ui.components.panel)
        ]);
        const iconBox = scene.add.rectangle(102, cy - 54, 112, 112, hexToNumber(p.bgStageBottom)).setStrokeStyle(4, hexToNumber(p.ink));
        const icon = createEntityDisplay(scene, 102, cy - 54, task.menuIconKey, 96, 96, !prefersReducedMotion());
        const name = scene.add
            .text(178, cy - 82, task.menuName, {
                fontFamily: font, fontSize: '34px', fontStyle: 'bold', color: p.textPrimary
            })
            .setOrigin(0, 0.5);
        if (name.width > 330) name.setScale(330 / name.width);
        const foe = scene.add
            .text(178, cy - 44, formatCopy(copy.taskEnemyFormat, { enemyName: enemy.name }), {
                fontFamily: font, fontSize: '24px', fontStyle: 'bold', color: p.textMuted
            })
            .setOrigin(0, 0.5);
        const score = scene.add
            .text(
                178,
                cy - 10,
                best
                    ? formatCopy(copy.bestScoreFormat, { score: best.score })
                    : `${task.rewardPoints} ${copy.receiptLabels.scoreUnit}`,
                { fontFamily: font, fontSize: '24px', fontStyle: 'bold', color: p.primaryDark }
            )
            .setOrigin(0, 0.5);
        const foeArt = createUnitPortrait(scene, 592, cy - 62, enemy.spriteKey, 116, config, !prefersReducedMotion());
        panel.add([iconBox, icon, name, foe, score, foeArt]);
        this.panel = panel;

        this.cta = createNineSliceButton({
            scene, x: w / 2, y: cy + 66, width: 632, height: 96,
            component: floor.unlocked ? config.ui.components.primaryButton : config.ui.components.secondaryButton,
            label: !floor.unlocked ? copy.taskCtaLocked : floor.done ? copy.taskCtaReplay : copy.taskCtaPlay,
            fontFamily: font, focusColorHex: p.accent,
            onClick: () => this.enter()
        });
        this.cta.container.setDepth(22);
    }

    private placeMarker(): void {
        const spot = this.at(this.floors[this.selected], DOORSTEP);
        this.marker.setPosition(spot.x, spot.y - 40);
    }

    private scrollTo(floor: Floor, duration: number): void {
        if (this.maxScroll <= 0) return;
        const y = -PhaserMath.Clamp(floor.y - this.topY - PITCH * TX, 0, this.maxScroll);
        this.scene.tweens.add({ targets: this.world, y, duration });
    }

    private select(index: number): void {
        if (this.entering || !this.floors[index]) return;
        if (index === this.selected) {
            this.enter();
            return;
        }
        const from = this.selected;
        this.selected = index;
        this.pendingEnter = false;
        AudioManager.playSfx(this.scene, 'sfx_ui_tap');
        triggerHaptic(this.config, 8);
        this.placeMarker();
        this.buildPanel();
        this.scrollTo(this.floors[index], 260);
        this.walk(from, index);
    }

    /** Runs landing to landing over every stair in between. */
    private walk(from: number, to: number): void {
        const run = ++this.walkRun;
        const { scene, hero } = this;
        const step = Math.sign(to - from);
        const path: { x: number; y: number }[] = [];
        for (let i = from; i !== to; i += step) {
            const upper = this.floors[step > 0 ? i : i - 1];
            const lower = this.floors[step > 0 ? i + 1 : i];
            const legs = [this.at(upper, STAIR_TOP), this.at(lower, LANDING)];
            path.push(...(step > 0 ? legs : [this.at(upper, STAIR_TOP), this.at(upper, LANDING)]));
        }
        scene.tweens.killTweensOf(hero);
        if (prefersReducedMotion()) {
            const end = this.at(this.floors[to], LANDING);
            hero.setPosition(end.x, end.y).setFlipX(!this.floors[to].mirrored);
            return;
        }
        this.walking = true;
        playEntityAnim(scene, hero, this.config.hero.spriteKey, 'walk');
        const legMs = Math.max(90, Math.min(210, 900 / path.length));
        const next = () => {
            if (run !== this.walkRun) return;
            const target = path.shift();
            if (!target) {
                this.walking = false;
                playEntityAnim(scene, hero, this.config.hero.spriteKey, 'idle');
                hero.setFlipX(!this.floors[to].mirrored);
                if (this.pendingEnter) this.openDoor();
                return;
            }
            if (Math.abs(target.x - hero.x) > 4) hero.setFlipX(target.x < hero.x);
            scene.tweens.add({ targets: hero, x: target.x, y: target.y, duration: legMs, onComplete: next });
        };
        next();
    }

    private enter(): void {
        const floor = this.floors[this.selected];
        if (this.entering) return;
        if (!floor.unlocked) {
            AudioManager.playSfx(this.scene, 'sfx_block');
            this.scene.tweens.add({ targets: floor.door, x: floor.door.x + 6, duration: 45, yoyo: true, repeat: 2 });
            return;
        }
        this.entering = true;
        AudioManager.unlock();
        triggerHaptic(this.config, 14);
        if (this.walking) {
            this.pendingEnter = true;
            return;
        }
        this.openDoor();
    }

    /** Door swings, hero steps through and the camera follows into the light. */
    private openDoor(): void {
        const { scene, hero } = this;
        const floor = this.floors[this.selected];
        const go = () => {
            if (scene.scene.isActive()) scene.scene.start('BattleScene', { taskId: floor.task.id });
        };
        AudioManager.playSfx(scene, 'sfx_portal');
        if (prefersReducedMotion()) {
            go();
            return;
        }
        floor.door.play(`${this.config.ui.stageMap.door}:open`);
        playEntityAnim(scene, hero, this.config.hero.spriteKey, 'walk');
        const step = this.at(floor, DOORSTEP);
        hero.setFlipX(!floor.mirrored);
        this.marker.setVisible(false);
        scene.tweens.add({ targets: hero, x: step.x, y: step.y - 12, duration: 330 });
        scene.tweens.add({ targets: hero, alpha: 0, scale: hero.scale * 0.8, y: step.y - 36, delay: 330, duration: 200 });
        const cam = scene.cameras.main;
        cam.pan(floor.door.x + floor.door.displayWidth / 2, floor.door.y + this.world.y + 110, 620, 'Cubic.easeIn');
        cam.zoomTo(3.4, 620, 'Cubic.easeIn');
        const glow = hexToNumber(this.config.ui.layout.title.portalGlowColor);
        scene.time.delayedCall(420, () => {
            if (scene.scene.isActive()) cam.fade(200, (glow >> 16) & 255, (glow >> 8) & 255, glow & 255);
        });
        scene.time.delayedCall(640, go);
    }

    private bindInput(): void {
        const { scene } = this;
        let startY = 0;
        let startWorldY = 0;
        let moved = 0;
        const inMap = (y: number) => y > HEADER_H + GameStore.getSafeInsets().top && y < this.viewBottom;
        const down = (ptr: Phaser.Input.Pointer) => {
            startY = ptr.y;
            startWorldY = this.world.y;
            moved = 0;
        };
        const move = (ptr: Phaser.Input.Pointer) => {
            if (!ptr.isDown || this.entering || !inMap(startY)) return;
            moved = Math.max(moved, Math.abs(ptr.y - startY));
            if (this.maxScroll > 0) this.world.y = PhaserMath.Clamp(startWorldY + ptr.y - startY, -this.maxScroll, 0);
        };
        const up = (ptr: Phaser.Input.Pointer) => {
            if (moved > 14 || !inMap(startY) || !inMap(ptr.y)) return;
            // A door owns its side of the map from its arch down to its label
            const y = ptr.y - this.world.y;
            const hit = this.floors.find((f) => {
                const onSide = f.mirrored ? ptr.x > scene.scale.width / 2 : ptr.x <= scene.scale.width / 2;
                return onSide && y >= f.y + (DOOR.y - 1) * TX && y < f.y + (DOOR.y - 1 + PITCH * 2) * TX;
            });
            if (hit) this.select(hit.index);
        };
        const wheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => {
            if (!this.entering) this.world.y = PhaserMath.Clamp(this.world.y - dy * 0.6, -this.maxScroll, 0);
        };
        const key = (ev: KeyboardEvent) => {
            if (this.entering) return;
            if (ev.key === 'Escape') this.onExit();
            else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
                ev.preventDefault();
                const next = PhaserMath.Clamp(this.selected + (ev.key === 'ArrowDown' ? 1 : -1), 0, this.floors.length - 1);
                if (next !== this.selected) this.select(next);
            } else if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                this.enter();
            }
        };
        scene.input.on('pointerdown', down);
        scene.input.on('pointermove', move);
        scene.input.on('pointerup', up);
        scene.input.on('wheel', wheel);
        scene.input.keyboard?.on('keydown', key);
        scene.events.once('shutdown', () => {
            this.walkRun++;
            scene.input.off('pointerdown', down);
            scene.input.off('pointermove', move);
            scene.input.off('pointerup', up);
            scene.input.off('wheel', wheel);
            scene.input.keyboard?.off('keydown', key);
        });
    }
}
