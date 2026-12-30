import type { GameObjects, Scene } from 'phaser';
import type { PickBox } from '../types/game';

/** Remembers which component every drawn object belongs to, so the Studio can point back at its editor. */
const tags = new WeakMap<GameObjects.GameObject, string>();

/** `ref` is `kind:id`, for example `slot:title.logo`, `card:card_slash` or `task:task_latte`. */
export function tagComponent(ref: string, ...objects: GameObjects.GameObject[]): void {
    for (const object of objects) tags.set(object, ref);
}

type Drawn = GameObjects.Sprite & { list?: GameObjects.GameObject[]; depth: number };
interface Box {
    x: number;
    y: number;
    r: number;
    b: number;
}

const trimCache = new WeakMap<object, Box>();

/** The part of a frame that has visible pixels, as fractions of the frame. */
function visiblePart(sprite: Drawn): Box {
    const frame = sprite.frame;
    const cached = trimCache.get(frame);
    if (cached) return cached;
    const full: Box = { x: 0, y: 0, r: 1, b: 1 };
    let part = full;
    const w = frame.cutWidth;
    const h = frame.cutHeight;
    if (w > 0 && h > 0 && w * h < 400_000) {
        try {
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
                ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, w, h, 0, 0, w, h);
                const data = ctx.getImageData(0, 0, w, h).data;
                const seen = { x: w, y: h, r: 0, b: 0 };
                for (let i = 3; i < data.length; i += 4) {
                    if (data[i] < 24) continue;
                    const px = ((i - 3) / 4) % w;
                    const py = Math.floor((i - 3) / 4 / w);
                    seen.x = Math.min(seen.x, px);
                    seen.y = Math.min(seen.y, py);
                    seen.r = Math.max(seen.r, px + 1);
                    seen.b = Math.max(seen.b, py + 1);
                }
                const { x, y, realWidth: rw, realHeight: rh } = frame;
                if (seen.r > 0) part = { x: (x + seen.x) / rw, y: (y + seen.y) / rh, r: (x + seen.r) / rw, b: (y + seen.b) / rh };
            }
        } catch {
            // Pictures from another domain cannot be read; use the whole frame
        }
    }
    trimCache.set(frame, part);
    return part;
}

function join(a: Box | null, b: Box | null): Box | null {
    if (!a || !b) return a ?? b;
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) };
}

/** Finds every tagged component on a scene, bottom to top, in fractions of the screen. */
export function collectPickBoxes(scene: Scene): PickBox[] {
    const { width, height } = scene.scale;
    const cam = scene.cameras.main;
    const found = new Map<string, Box>();

    const visit = (node: Drawn, ref: string | undefined): void => {
        if (!node.visible || node.alpha < 0.02) return;
        const own = tags.get(node) ?? ref;
        if (node.list) {
            for (const child of node.list) visit(child as Drawn, own);
            return;
        }
        if (!own || typeof node.getBounds !== 'function') return;
        const rect = node.getBounds();
        if (rect.width <= 0 || rect.height <= 0) return;
        let box: Box = { x: rect.x, y: rect.y, r: rect.right, b: rect.bottom };
        if (node.frame && node.type !== 'Text' && Math.abs(node.angle) < 1) {
            const part = visiblePart(node);
            const flip = Boolean(node.flipX) !== node.scaleX < 0;
            const [left, right] = flip ? [1 - part.r, 1 - part.x] : [part.x, part.r];
            box = {
                x: rect.x + rect.width * left,
                r: rect.x + rect.width * right,
                y: rect.y + rect.height * part.y,
                b: rect.y + rect.height * part.b
            };
        }
        const view = cam.worldView;
        box = {
            x: Math.max(0, ((box.x - view.x) * cam.zoom) / width),
            r: Math.min(1, ((box.r - view.x) * cam.zoom) / width),
            y: Math.max(0, ((box.y - view.y) * cam.zoom) / height),
            b: Math.min(1, ((box.b - view.y) * cam.zoom) / height)
        };
        if (box.r <= box.x || box.b <= box.y) return;
        // Dim layers and tap catchers fill the screen; they are not what someone points at
        if (box.r - box.x > 0.98 && box.b - box.y > 0.8) return;
        const merged = join(found.get(own) ?? null, box);
        // Insert again so the order follows the topmost piece
        found.delete(own);
        if (merged) found.set(own, merged);
    };

    const roots = [...scene.children.list] as Drawn[];
    roots.sort((a, b) => a.depth - b.depth).forEach((node) => visit(node, undefined));
    return [...found].map(([ref, b]) => ({ ref, x: b.x, y: b.y, w: b.r - b.x, h: b.b - b.y }));
}
