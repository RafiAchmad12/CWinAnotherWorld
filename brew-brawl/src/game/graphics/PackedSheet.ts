import type { Scene, Textures } from 'phaser';
import { assetUrl } from '../config/ConfigLoader';
import type { SpritesheetAssetConfig } from '../types/config';

/** `WxH|x,y,w,h,dx,dy|...` as written by `npm run assets`; null when it does not belong to this picture. */
function parsePacked(packed: string, width: number, height: number): number[][] | null {
    const [size, ...rows] = packed.split('|');
    if (size !== `${width}x${height}` || rows.length === 0) return null;
    const frames = rows.map((row) => row.split(',').map(Number));
    const fits = frames.every(
        ([x, y, w, h, ...rest]) => rest.length === 2 && rest.every((n) => n >= 0) && x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height
    );
    return fits ? frames : null;
}

/**
 * Cuts a packed picture into its frames. Each frame still reports its full size, so position,
 * origin and scale work as if the empty margins were there.
 */
function slicePacked(texture: Textures.Texture, sheet: SpritesheetAssetConfig): void {
    const { width, height } = texture.source[0];
    const frames = sheet.packed ? parsePacked(sheet.packed, width, height) : null;
    // Someone put an ordinary sheet in its place: the grid Phaser has already cut is right
    if (!frames) return;
    for (const name of texture.getFrameNames()) texture.remove(name);
    texture.frameTotal = 1;
    texture.firstFrame = '__BASE';
    frames.forEach(([x, y, w, h, dx, dy], i) => {
        texture.add(i, 0, x, y, w, h)?.setTrim(sheet.frameWidth, sheet.frameHeight, dx, dy, w, h);
    });
}

/** Queues a sheet, packed or with a plain grid. */
export function loadSheet(scene: Scene, key: string, sheet: SpritesheetAssetConfig): void {
    // Cut before anyone who waits for this file looks at it
    if (sheet.packed) {
        scene.load.once(`filecomplete-spritesheet-${key}`, () => slicePacked(scene.textures.get(key), sheet));
    }
    const { frameWidth, frameHeight } = sheet;
    scene.load.spritesheet(key, assetUrl(sheet.url), { frameWidth, frameHeight });
}
