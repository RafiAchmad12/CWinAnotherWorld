import { GameObjects, Scene, Math as PhaserMath } from 'phaser';
import { formatCopy, hexToNumber } from '../config/ConfigLoader';
import { AudioManager } from '../systems/AudioManager';
import { GameStore } from '../systems/GameStore';
import { musicHeat } from '../systems/MusicDirector';
import type { GameConfig, MapPoint, StageMapAssets, TaskDef } from '../types/config';
import { applySlot, trackSlots } from './ComponentSlots';
import { tagComponent } from './StudioPick';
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

/** Floors this far below the top reach the full `depthDarken`. */
const DEEP_FLOORS = 20;
/** A longer walk starts from this many floors away instead of crossing the whole dungeon. */
const MAX_WALK_FLOORS = 3;

interface FloorView {
    root: GameObjects.Container;
    door: GameObjects.Sprite;
}

interface Floor {
    task: TaskDef;
    index: number;
    unlocked: boolean;
    done: boolean;
    mirrored: boolean;
    y: number;
    art: StageMapAssets;
    /** Only floors near the viewport are drawn, so the staircase can be any length. */
    view?: FloorView;
}

export interface StageMapOptions {
    startTaskId?: string;
    onExit: () => void;
    onSelect: (taskId: string) => void;
}

/** True when the shared door art is loaded; any other missing piece is simply left out. */
export function canShowStageMap(scene: Scene, config: GameConfig): boolean {
    const { door } = config.ui.stageMap.assets;
    return config.ui.layout.orderBoard.view === 'stairs' && Boolean(door) && scene.textures.exists(door);
}

/** Descending staircase where each task is a door. Picking a door walks the hero there. */
export class StageMap {
    private readonly config = GameStore.getConfig();
    private readonly geo = this.config.ui.stageMap.geometry;
    private readonly world: GameObjects.Container;
    private readonly floorLayer: GameObjects.Container;
    private readonly shade: GameObjects.Rectangle;
    private readonly floors: Floor[];
    private readonly hero: GameObjects.Sprite;
    private readonly marker: GameObjects.Image;
    private readonly originX: number;
    private readonly topY: number;
    private readonly viewTop: number;
    private readonly viewBottom: number;
    private readonly maxScroll: number;
    private backButton?: ThemedButtonHandle;
    private panelParts: GameObjects.GameObject[] = [];
    private selected = 0;
    private scrollTween?: Phaser.Tweens.Tween;
    private velocity = 0;
    private dragging = false;
    private walking = false;
    private pendingEnter = false;
    /** The hero is on the way into a door; the map no longer takes input. */
    public entering = false;
    private walkRun = 0;

    constructor(
        private readonly scene: Scene,
        private readonly options: StageMapOptions
    ) {
        const { config, geo } = this;
        const w = scene.scale.width;
        const h = scene.scale.height;
        const safe = GameStore.getSafeInsets();
        this.originX = Math.round((w - geo.width * geo.texelScale) / 2);
        this.viewBottom = h - geo.panelHeight - safe.bottom;
        const mapH = (config.tasks.length - 1) * this.pitchPx + this.floorSpan;
        this.viewTop = geo.headerHeight + safe.top;
        this.topY = this.viewTop + Math.max(0, Math.round((this.viewBottom - this.viewTop - mapH) / 2));
        this.maxScroll = Math.max(0, this.topY + mapH - this.viewBottom);

        this.shade = scene.add
            .rectangle(w / 2, h / 2, w, h, hexToNumber(config.theme.palette.bgDark))
            .setDepth(1.9)
            .setAlpha(0);
        this.floorLayer = scene.add.container(0, 0);
        this.world = scene.add.container(0, 0, [this.floorLayer]).setDepth(2);
        this.floors = config.tasks.map((task, index) => ({
            task,
            index,
            unlocked: GameStore.isTaskUnlocked(task, index),
            done: GameStore.isTaskCompleted(task.id),
            mirrored: index % 2 === 1,
            y: this.topY + index * this.pitchPx,
            art: this.resolveArt(task)
        }));
        const first =
            this.floors.find((f) => f.task.id === options.startTaskId) ??
            this.floors.find((f) => f.unlocked && !f.done) ??
            this.floors[0];
        this.selected = first.index;
        AudioManager.setMusicHeat(musicHeat(config, first.task));

        const start = this.at(first, geo.landing);
        this.hero = createEntityDisplay(scene, start.x, start.y, config.hero.spriteKey, 132, 132, !prefersReducedMotion());
        const sheet = config.assets.spritesheets[this.hero.texture.key];
        if (sheet?.anchorY && sheet.displayScale) {
            this.hero.setOrigin(0.5, sheet.anchorY).setScale(geo.heroScale);
        } else {
            this.hero.setOrigin(0.5, 1).setScale((this.hero.scale * geo.heroScale) / 3);
        }
        this.hero.setFlipX(!first.mirrored);
        this.marker = scene.add.image(0, 0, config.ui.icons.buff).setFlipY(true);
        fitInBox(this.marker, 40, 40);
        tagComponent('hero:', this.hero);
        this.world.add([this.hero, this.marker]);
        this.placeMarker();
        if (!prefersReducedMotion()) {
            scene.tweens.add({ targets: this.marker, scaleY: this.marker.scaleY * 0.8, duration: 420, yoyo: true, repeat: -1 });
        }

        this.buildHeader(w, safe.top);
        this.buildPanel();
        this.buildBackButton(w);
        this.setScroll(this.scrollFor(first));
        this.bindInput();
    }

    private get pitchPx(): number {
        return this.geo.pitch * this.geo.texelScale;
    }

    /** Height of one floor from the top of its art to the bottom of its label. */
    private get floorSpan(): number {
        return (this.geo.label.y + 16) * this.geo.texelScale;
    }

    /** The level's own map art where it is loaded, the shared art everywhere else. */
    private resolveArt(task: TaskDef): StageMapAssets {
        const art = { ...this.config.ui.stageMap.assets };
        for (const key of Object.keys(art) as (keyof StageMapAssets)[]) {
            const own = task.mapOverride?.[key];
            if (own && this.scene.textures.exists(own)) art[key] = own;
        }
        return art;
    }

    private setScroll(y: number): void {
        this.world.y = PhaserMath.Clamp(y, -this.maxScroll, 0);
        this.syncFloors();
        const depth = Math.min(1, -this.world.y / this.pitchPx / DEEP_FLOORS);
        this.shade.setAlpha(depth * this.geo.depthDarken);
        const sel = this.floors[this.selected];
        const top = sel.y + this.world.y;
        this.backButton?.container.setVisible(top + this.floorSpan < this.viewTop + 40 || top > this.viewBottom - 40);
    }

    private syncFloors(): void {
        const top = this.viewTop - this.world.y;
        const bottom = this.viewBottom - this.world.y;
        const within = (floor: Floor, reach: number) => floor.y + this.floorSpan > top - reach && floor.y < bottom + reach;
        let added = false;
        for (const floor of this.floors) {
            if (!floor.view && within(floor, this.pitchPx)) {
                floor.view = this.buildFloor(floor);
                added = true;
            } else if (floor.view && !within(floor, this.pitchPx * 2)) {
                // Let go later than built, so a small back-and-forth does not rebuild the same floor
                floor.view.root.destroy(true);
                floor.view = undefined;
            }
        }
        // Upper floors are drawn first so each stair overlaps the floor above it
        if (added) this.floorLayer.sort('depth');
    }

    private at(floor: Floor, p: MapPoint): MapPoint {
        return {
            x: this.originX + (floor.mirrored ? this.geo.width - p.x : p.x) * this.geo.texelScale,
            y: floor.y + p.y * this.geo.texelScale
        };
    }

    private place<T extends GameObjects.Image | GameObjects.Sprite>(img: T, floor: Floor, p: MapPoint): T {
        const { texelScale, width } = this.geo;
        img.setOrigin(0).setScale(texelScale).setFlipX(floor.mirrored);
        img.setPosition(
            this.originX + (floor.mirrored ? width - p.x - img.width : p.x) * texelScale,
            floor.y + p.y * texelScale
        );
        return img;
    }

    private buildFloor(floor: Floor): FloorView {
        const { scene, config, geo } = this;
        const { task, index, unlocked, done, art } = floor;
        const p = config.theme.palette;
        const root = scene.add.container(0, 0).setDepth(index);
        const piece = (key: string, at: MapPoint) => {
            if (key && scene.textures.exists(key)) root.add(this.place(scene.add.image(0, 0, key), floor, at));
        };

        piece(art.floor, { x: 0, y: 0 });
        geo.lamps.forEach((lamp, i) => piece(unlocked && i < task.difficulty ? art.lampOn : art.lampOff, lamp));
        if (index < this.floors.length - 1) piece(art.stairs, geo.stairs);

        const door = this.place(scene.add.sprite(0, 0, art.door, 0), floor, geo.door);
        root.add(door);
        const doorAnim = `${art.door}:${!unlocked ? 'locked' : done ? 'cleared' : 'idle'}`;
        if (scene.anims.exists(doorAnim)) {
            door.play(doorAnim);
            if (prefersReducedMotion()) door.anims.pause();
        } else if (!unlocked) {
            door.setTint(hexToNumber(p.ticketLockedTint));
        }

        const icon = createEntityDisplay(scene, 0, 0, task.menuIconKey, 48, 48, false);
        const left = this.at(floor, geo.label).x + (floor.mirrored ? -232 : 0);
        const labelY = floor.y + (geo.label.y + 7) * geo.texelScale;
        icon.setPosition(left + 24, labelY);
        const label = formatCopy(config.ui.copy.floorLabelFormat, { level: task.levelNumber, name: task.menuName });
        const name = scene.add
            .text(left + 56, labelY, label, {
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
        root.add([icon, name]);
        if (!unlocked) {
            icon.setAlpha(0.45);
            name.setAlpha(0.6);
        }
        if (done) {
            const check = scene.add.image(door.x + door.displayWidth / 2, door.y + 14, config.ui.icons.check);
            fitInBox(check, 48, 48);
            root.add(check);
        }
        tagComponent(`task:${task.id}`, root);
        this.floorLayer.add(root);
        return { root, door };
    }

    /** Leads back to the chosen door after scrolling far away from it. */
    private buildBackButton(w: number): void {
        const { config } = this;
        this.backButton = createNineSliceButton({
            scene: this.scene, x: w - 64, y: this.viewBottom - 60, width: 80, height: 80,
            component: config.ui.components.hudButton, label: '', fontFamily: resolveFontFamily(config),
            iconKey: config.ui.icons.buff,
            iconSize: 56, focusColorHex: config.theme.palette.accent,
            onClick: () => {
                AudioManager.playSfx(this.scene, 'sfx_ui_tap');
                this.scrollTo(this.floors[this.selected], 260);
            }
        });
        this.backButton.icon?.setX(0);
        this.backButton.container.setDepth(17).setVisible(false);
    }

    private buildHeader(w: number, safeTop: number): void {
        const { scene, config } = this;
        const p = config.theme.palette;
        const font = resolveFontFamily(config);
        const cy = 68 + safeTop;
        const slots = trackSlots(scene, config);
        scene.add.rectangle(w / 2, (this.viewTop) / 2, w, this.viewTop, hexToNumber(p.bgDark), 0.88).setDepth(18);
        slots.skip();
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
            this.options.onExit();
        });
        slots.take('board.back');
        const soundKey = () => (GameStore.isSoundEnabled() ? config.ui.icons.soundOn : config.ui.icons.soundOff);
        const sound = iconButton(w - 76, soundKey(), () => {
            AudioManager.unlock();
            GameStore.toggleSound();
            AudioManager.syncSoundState(scene, config);
            AudioManager.playSfx(scene, 'sfx_ui_toggle');
            sound.icon?.setTexture(soundKey());
        });
        slots.take('board.sound');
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
        slots.take('board.heading');
    }

    private buildPanel(): void {
        const { scene, config } = this;
        const PANEL_H = this.geo.panelHeight;
        const p = config.theme.palette;
        const copy = config.ui.copy;
        const font = resolveFontFamily(config);
        const w = scene.scale.width;
        const safe = GameStore.getSafeInsets();
        const floor = this.floors[this.selected];
        const { task } = floor;
        const cy = scene.scale.height - safe.bottom - PANEL_H / 2;
        this.panelParts.forEach((part) => part.destroy(true));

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

        const cta = createNineSliceButton({
            scene, x: w / 2, y: cy + 66, width: 632, height: 96,
            component: floor.unlocked ? config.ui.components.primaryButton : config.ui.components.secondaryButton,
            label: !floor.unlocked ? copy.taskCtaLocked : floor.done ? copy.taskCtaReplay : copy.taskCtaPlay,
            fontFamily: font, focusColorHex: p.accent,
            onClick: () => this.enter()
        });
        cta.container.setDepth(22);
        const wrap = applySlot(scene, config, 'board.panel', [panel, cta.container]);
        this.panelParts = wrap ? [wrap] : [panel, cta.container];
    }

    private placeMarker(): void {
        const spot = this.at(this.floors[this.selected], this.geo.doorstep);
        this.marker.setPosition(spot.x, spot.y - 40);
    }

    private scrollFor(floor: Floor): number {
        return PhaserMath.Clamp(this.topY + this.pitchPx - floor.y, -this.maxScroll, 0);
    }

    private scrollTo(floor: Floor, duration: number): void {
        const target = this.scrollFor(floor);
        this.velocity = 0;
        // Far away floors are skipped: only the last screenful scrolls by
        const reach = this.viewBottom - this.viewTop;
        this.setScroll(PhaserMath.Clamp(this.world.y, target - reach, target + reach));
        const proxy = { y: this.world.y };
        this.scrollTween?.stop();
        if (duration <= 0 || prefersReducedMotion()) {
            this.setScroll(target);
            return;
        }
        this.scrollTween = this.scene.tweens.add({
            targets: proxy, y: target, duration, ease: 'Sine.easeOut', onUpdate: () => this.setScroll(proxy.y)
        });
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
        this.options.onSelect(this.floors[index].task.id);
        AudioManager.setMusicHeat(musicHeat(this.config, this.floors[index].task));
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
        const { landing: LANDING, stairTop: STAIR_TOP } = this.geo;
        const step = Math.sign(to - from);
        const far = Math.abs(to - from) > MAX_WALK_FLOORS;
        if (far) from = to - step * MAX_WALK_FLOORS;
        const path: { x: number; y: number }[] = [];
        for (let i = from; i !== to; i += step) {
            const upper = this.floors[step > 0 ? i : i - 1];
            const lower = this.floors[step > 0 ? i + 1 : i];
            const legs = [this.at(upper, STAIR_TOP), this.at(lower, LANDING)];
            path.push(...(step > 0 ? legs : [this.at(upper, STAIR_TOP), this.at(upper, LANDING)]));
        }
        scene.tweens.killTweensOf(hero);
        if (far) {
            const near = this.at(this.floors[from], LANDING);
            hero.setPosition(near.x, near.y);
        }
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
            AudioManager.playSfx(scene, 'sfx_step');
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
            const root = floor.view?.root;
            if (root) this.scene.tweens.add({ targets: root, x: { from: 0, to: 6 }, duration: 45, yoyo: true, repeat: 2 });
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
        // The player may have scrolled away since choosing this door
        this.scrollTo(floor, 0);
        const door = floor.view?.door;
        if (!door || prefersReducedMotion()) {
            go();
            return;
        }
        if (scene.anims.exists(`${floor.art.door}:open`)) door.play(`${floor.art.door}:open`);
        playEntityAnim(scene, hero, this.config.hero.spriteKey, 'walk');
        const step = this.at(floor, this.geo.doorstep);
        hero.setFlipX(!floor.mirrored);
        this.marker.setVisible(false);
        scene.tweens.add({ targets: hero, x: step.x, y: step.y - 12, duration: 330 });
        scene.tweens.add({ targets: hero, alpha: 0, scale: hero.scale * 0.8, y: step.y - 36, delay: 330, duration: 200 });
        const cam = scene.cameras.main;
        cam.pan(door.x + door.displayWidth / 2, door.y + this.world.y + 110, 620, 'Cubic.easeIn');
        cam.zoomTo(this.geo.enterZoom, 620, 'Cubic.easeIn');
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
        let lastY = 0;
        let lastMove = 0;
        const inMap = (y: number) => y > this.viewTop && y < this.viewBottom;
        const down = (ptr: Phaser.Input.Pointer) => {
            startY = lastY = ptr.y;
            moved = 0;
            this.velocity = 0;
            this.dragging = inMap(ptr.y) && !this.entering;
            if (this.dragging) this.scrollTween?.stop();
            startWorldY = this.world.y;
        };
        const move = (ptr: Phaser.Input.Pointer) => {
            if (!this.dragging || !ptr.isDown || this.entering) return;
            moved = Math.max(moved, Math.abs(ptr.y - startY));
            const now = performance.now();
            this.velocity = ((ptr.y - lastY) / Math.max(8, now - lastMove)) * 16.67;
            lastY = ptr.y;
            lastMove = now;
            this.setScroll(startWorldY + ptr.y - startY);
        };
        const release = () => {
            this.dragging = false;
            if (moved <= 14 || performance.now() - lastMove > 90 || prefersReducedMotion()) this.velocity = 0;
        };
        const up = (ptr: Phaser.Input.Pointer, over: GameObjects.GameObject[]) => {
            release();
            if (ptr.wasCanceled || over.length > 0 || moved > 14 || !inMap(startY) || !inMap(ptr.y)) return;
            // A door owns its side of the map from its arch down to its label
            const row = (ptr.y - this.world.y - this.topY) / this.pitchPx - (this.geo.door.y - 1) / this.geo.pitch;
            const right = ptr.x > scene.scale.width / 2;
            const hit = this.floors.find((f) => f.mirrored === right && row >= f.index && row < f.index + 2);
            if (hit) this.select(hit.index);
        };
        const wheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => {
            if (this.entering) return;
            this.scrollTween?.stop();
            this.velocity = 0;
            this.setScroll(this.world.y - dy * 0.6);
        };
        const glide = (_t: number, delta: number) => {
            if (this.dragging || this.entering || Math.abs(this.velocity) < 0.35) return;
            const frames = Math.min(2.5, delta / 16.67);
            this.setScroll(this.world.y + this.velocity * frames);
            this.velocity *= Math.pow(0.94, frames);
        };
        const steps: Record<string, number> = {
            ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5, Home: -Infinity, End: Infinity
        };
        // Phaser replays its whole key queue when several presses land in one frame
        const handled = new WeakSet<KeyboardEvent>();
        const key = (ev: KeyboardEvent) => {
            if (this.entering || handled.has(ev)) return;
            handled.add(ev);
            if (ev.key === 'Escape') this.options.onExit();
            else if (steps[ev.key]) {
                ev.preventDefault();
                const next = PhaserMath.Clamp(this.selected + steps[ev.key], 0, this.floors.length - 1);
                if (next !== this.selected) this.select(next);
            } else if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                this.enter();
            }
        };
        scene.input.on('pointerdown', down);
        scene.input.on('pointermove', move);
        scene.input.on('pointerup', up);
        scene.input.on('gameout', release);
        scene.events.on('update', glide);
        scene.input.on('wheel', wheel);
        scene.input.keyboard?.on('keydown', key);
        scene.events.once('shutdown', () => {
            this.walkRun++;
            scene.input.off('pointerdown', down);
            scene.input.off('pointermove', move);
            scene.input.off('pointerup', up);
            scene.input.off('gameout', release);
            scene.events.off('update', glide);
            scene.input.off('wheel', wheel);
            scene.input.keyboard?.off('keydown', key);
        });
    }
}
