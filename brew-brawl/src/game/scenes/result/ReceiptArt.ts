import { Textures, type GameObjects, type Scene } from 'phaser';
import { hexToNumber } from '../../config/ConfigLoader';

const BACKDROP_KEY = '__receipt_backdrop';
const PAPER_KEY = '__receipt_paper';
/** Logical pixels per drawn pixel: coarse enough to stay small, and it suits the pixel art. */
const BACKDROP_TEXEL = 5;
const PAPER_TEXEL = 2;
/** Room around the paper for its teeth and shadow, in drawn pixels. */
const PAD = 6;

/** Draws once into a small texture that lives as long as this visit to the scene. */
function bake(
    scene: Scene,
    key: string,
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D) => void
): string | null {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const texture = scene.textures.createCanvas(key, width, height);
    if (!texture) return null;
    try {
        texture.context.imageSmoothingEnabled = false;
        draw(texture.context);
        texture.refresh();
    } catch {
        // Art from another domain may not be copied
        scene.textures.remove(key);
        return null;
    }
    texture.setFilter(Textures.FilterMode.NEAREST);
    scene.events.once('shutdown', () => scene.textures.remove(key));
    return key;
}

/**
 * The level's own place, darkened, with soft edges: one picture instead of three full-screen
 * layers, which is what slow phones struggle with. Null when the place has no picture.
 */
export function addReceiptBackdrop(
    scene: Scene,
    placeKey: string,
    dimHex: string,
    dim: number,
    edges: number
): GameObjects.Image | null {
    if (!scene.textures.exists(placeKey)) return null;
    const { width: w, height: h } = scene.scale;
    const cw = Math.ceil(w / BACKDROP_TEXEL);
    const ch = Math.ceil(h / BACKDROP_TEXEL);
    const place = scene.textures.get(placeKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const key = bake(scene, BACKDROP_KEY, cw, ch, (ctx) => {
        const cover = Math.max(cw / place.width, ch / place.height);
        const dw = Math.ceil(place.width * cover);
        const dh = Math.ceil(place.height * cover);
        ctx.drawImage(place, Math.round((cw - dw) / 2), Math.round((ch - dh) / 2), dw, dh);
        ctx.globalAlpha = dim;
        ctx.fillStyle = dimHex;
        ctx.fillRect(0, 0, cw, ch);
        if (scene.textures.exists('fx_vignette')) {
            ctx.globalAlpha = edges;
            ctx.drawImage(scene.textures.get('fx_vignette').getSourceImage() as HTMLCanvasElement, 0, 0, cw, ch);
        }
    });
    return key ? scene.add.image(w / 2, h / 2, key).setDisplaySize(w, h) : null;
}

export interface PaperOptions {
    width: number;
    height: number;
    inkHex: string;
    paperHex: string;
    shadeHex: string;
    /** Heights of the dashed lines, measured from the middle of the paper. */
    dashes: number[];
    dashInset: number;
}

/** Thermal paper with torn edges and its dashed lines, centred on (0, 0). */
export function addReceiptPaper(scene: Scene, o: PaperOptions): GameObjects.Image | null {
    const w = Math.round(o.width / PAPER_TEXEL);
    const h = Math.round(o.height / PAPER_TEXEL);
    const toothW = 9;
    const toothH = 5;
    const key = bake(scene, PAPER_KEY, w + PAD * 2, h + PAD * 2, (ctx) => {
        const rect = (hex: string, alpha: number, x: number, y: number, rw: number, rh: number) => {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = hex;
            ctx.fillRect(PAD + x, PAD + y, rw, rh);
        };
        rect(o.inkHex, 0.45, 4, 5, w, h);
        rect(o.paperHex, 1, 0, 0, w, h);
        for (let y = 14; y < h - 10; y += 14) rect(o.shadeHex, 0.24, 5, y, w - 10, 1);
        rect(o.shadeHex, 0.55, 2, h - 8, w - 4, 8);
        rect(o.inkHex, 1, 0, 0, 2, h);
        rect(o.inkHex, 1, w - 2, 0, 2, h);
        // Torn edges, one column at a time: paper up to the slope, two pixels of ink on it
        for (let x = 0; x < w; x++) {
            const inTooth = x % toothW;
            const rise = Math.round((1 - Math.abs(inTooth - (toothW - 1) / 2) / ((toothW - 1) / 2)) * (toothH - 1));
            rect(o.paperHex, 1, x, -rise, 1, rise);
            rect(o.inkHex, 1, x, -rise - 1, 1, 2);
            rect(o.paperHex, 1, x, h, 1, rise);
            rect(o.inkHex, 1, x, h + rise - 1, 1, 2);
        }
        const inset = Math.round(o.dashInset / PAPER_TEXEL);
        for (const dash of o.dashes) {
            const y = Math.round((dash + o.height / 2) / PAPER_TEXEL);
            for (let x = inset; x < w - inset; x += 8) rect(o.inkHex, 1, x, y, 4, 2);
        }
    });
    return key ? scene.add.image(0, 0, key).setScale(PAPER_TEXEL) : null;
}

/** Dashed line for papers that bring their own art. */
export function addDashedLine(scene: Scene, x0: number, y: number, width: number, colorHex: string): GameObjects.Graphics {
    const g = scene.add.graphics();
    g.fillStyle(hexToNumber(colorHex), 1);
    for (let x = x0; x < x0 + width; x += 16) g.fillRect(x, y, 8, 4);
    return g;
}
