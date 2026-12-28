import { Scene, Textures } from 'phaser';
import { hexToNumber } from '../config/ConfigLoader';
import { getContrastRatio } from './ThemedUI';
import type {
    CardSheetConfig,
    GameConfig,
    NineSliceMargins,
    StageAmbientFxType,
    ThemePalette
} from '../types/config';
import {
    BUILTIN_PIXEL_SPRITES,
    createBlinkMatrix,
    darkenHex,
    generateDeterministicMatrix,
    hexToRgba,
    lightenHex,
    mixHex,
    parseHexRgb,
    renderShadedGridToContext,
    resolvePaletteMap,
    upscaleAndShadeMatrix,
    type ShadedPixelGrid
} from './PixelSpriteLibrary';

const GENERATED_REGISTRY_KEY = '__generatedTextureKeys';
const GENERATED_ANIMS_REGISTRY_KEY = '__generatedAnimKeys';

const BAYER_4X4: readonly number[][] = [
    [0 / 16, 8 / 16, 2 / 16, 10 / 16],
    [12 / 16, 4 / 16, 14 / 16, 6 / 16],
    [3 / 16, 11 / 16, 1 / 16, 9 / 16],
    [15 / 16, 7 / 16, 13 / 16, 5 / 16]
];

const BITMAP_FONT_5X7: Record<string, readonly string[]> = {
    A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
    B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
    C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
    D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
    E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
    F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
    G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
    H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
    I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
    J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
    K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
    L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
    M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
    N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
    O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
    P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
    Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
    R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
    T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
    U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
    V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
    W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
    X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
    Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
    Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
    '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
    '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
    '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
    '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
    '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
    '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
    '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
    '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
    '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
    '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
    '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100']
};

type BattleBiome = 'meadow' | 'forest' | 'barren' | 'volcano' | 'snow' | 'sea' | 'cafe';

function bayerAt(x: number, y: number): number {
    return BAYER_4X4[((y % 4) + 4) % 4][((x % 4) + 4) % 4];
}

function createCleanCanvas(scene: Scene, key: string, width: number, height: number): Textures.CanvasTexture | null {
    if (scene.textures.exists(key)) {
        scene.textures.remove(key);
    }
    return scene.textures.createCanvas(key, width, height);
}

function trackGeneratedKey(scene: Scene, key: string): void {
    const existing = (scene.registry.get(GENERATED_REGISTRY_KEY) as string[] | undefined) ?? [];
    if (!existing.includes(key)) {
        existing.push(key);
        scene.registry.set(GENERATED_REGISTRY_KEY, existing);
    }
}

function trackGeneratedAnim(scene: Scene, animKey: string): void {
    const existing = (scene.registry.get(GENERATED_ANIMS_REGISTRY_KEY) as string[] | undefined) ?? [];
    if (!existing.includes(animKey)) {
        existing.push(animKey);
        scene.registry.set(GENERATED_ANIMS_REGISTRY_KEY, existing);
    }
}

export function isGeneratedFallbackTexture(scene: Scene, key: string): boolean {
    const existing = (scene.registry.get(GENERATED_REGISTRY_KEY) as string[] | undefined) ?? [];
    return existing.includes(key);
}

export function clearGeneratedFallbackTextures(scene: Scene): void {
    const animKeys = (scene.registry.get(GENERATED_ANIMS_REGISTRY_KEY) as string[] | undefined) ?? [];
    for (const animKey of animKeys) {
        if (scene.anims.exists(animKey)) {
            scene.anims.remove(animKey);
        }
    }
    scene.registry.set(GENERATED_ANIMS_REGISTRY_KEY, []);

    const keys = (scene.registry.get(GENERATED_REGISTRY_KEY) as string[] | undefined) ?? [];
    for (const key of keys) {
        if (scene.textures.exists(key)) {
            scene.textures.remove(key);
        }
    }
    scene.registry.set(GENERATED_REGISTRY_KEY, []);
}

function createFxCanvas(
    scene: Scene,
    key: string,
    w: number,
    h: number,
    drawFn: (ctx: CanvasRenderingContext2D) => void
): void {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, w, h);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    drawFn(ctx);
    tex.refresh();
    tex.setFilter(Textures.FilterMode.NEAREST);
}

function drawPixelPattern(
    ctx: CanvasRenderingContext2D,
    rows: readonly string[],
    alphaMap: Record<string, number>,
    rgb = '255,255,255'
): void {
    for (let y = 0; y < rows.length; y++) {
        const row = rows[y];
        for (let x = 0; x < row.length; x++) {
            const a = alphaMap[row[x]];
            if (a && a > 0) {
                ctx.fillStyle = `rgba(${rgb},${a})`;
                ctx.fillRect(x, y, 1, 1);
            }
        }
    }
}

/**
 * Generates palette-independent white/alpha 16-bit FX textures once if missing,
 * using NEAREST filtering so scenes can tint them cleanly at runtime.
 */
export function ensureFxTextures(scene: Scene): void {
    // 1. fx_pixel_particle (8x8 soft-edged 6x6 pixel dot)
    createFxCanvas(scene, 'fx_pixel_particle', 8, 8, (ctx) => {
        drawPixelPattern(
            ctx,
            [
                '........',
                '..ssss..',
                '.sWWWWs.',
                '.sWWWWs.',
                '.sWWWWs.',
                '.sWWWWs.',
                '..ssss..',
                '........'
            ],
            { W: 1, s: 0.45 }
        );
    });

    // 2. fx_spark (12x12 crisp 4-point diamond twinkle)
    createFxCanvas(scene, 'fx_spark', 12, 12, (ctx) => {
        drawPixelPattern(
            ctx,
            [
                '.....m......',
                '.....m......',
                '.....W......',
                '....mWm.....',
                '...mWWWm....',
                'mmWWWWWWWmm.',
                '....mWWWm...',
                '.....mWm....',
                '.....W......',
                '.....m......',
                '.....m......',
                '............'
            ],
            { W: 1, m: 0.55 }
        );
    });

    // 3. fx_star (12x12 pixel 5-point star)
    createFxCanvas(scene, 'fx_star', 12, 12, (ctx) => {
        drawPixelPattern(
            ctx,
            [
                '.....m......',
                '.....W......',
                '....mWm.....',
                '....WWW.....',
                'mWWWWWWWWWWm',
                '.mWWWWWWWWm.',
                '..mWWWWWWm..',
                '...WWWWWW...',
                '..WWWWWmWW..',
                '.mWWm..mWWm.',
                '.m........m.',
                '............'
            ],
            { W: 1, m: 0.55 }
        );
    });

    // 4. fx_slash (64x64 sweeping crescent slash arc with bright core and tapering tail)
    createFxCanvas(scene, 'fx_slash', 64, 64, (ctx) => {
        const outerCx = 27;
        const outerCy = 37;
        const innerCx = 20;
        const innerCy = 44;
        for (let y = 0; y < 64; y++) {
            for (let x = 0; x < 64; x++) {
                const dOuter = Math.hypot(x - outerCx, y - outerCy);
                const dInner = Math.hypot(x - innerCx, y - innerCy);
                if (dOuter > 31 || dInner < 20) continue;
                // Sweep from upper-left/top to right/bottom-right
                const angle = Math.atan2(y - outerCy, x - outerCx); // -PI..PI
                if (angle < -2.35 || angle > 0.65) continue;
                const progress = (angle + 2.35) / 3.0; // 0 at tail, 1 at leading edge
                const taper = Math.sin(progress * Math.PI);
                const thickness = dOuter - dInner;
                if (thickness < -1 || taper < 0.08) continue;

                const edgeDist = Math.min(31 - dOuter, dInner - 20);
                let alpha = 0;
                if (edgeDist > 2.8 && progress > 0.25) {
                    alpha = 1;
                } else if (edgeDist > 1.0 && progress > 0.14) {
                    alpha = 0.72;
                } else if (progress > 0.05) {
                    alpha = bayerAt(x, y) < taper * 0.75 ? 0.38 : 0;
                }
                if (alpha > 0) {
                    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
                    ctx.fillRect(x, y, 1, 1);
                }
            }
        }
        // Crisp trailing spark flecks near the leading tip
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(54, 42, 2, 2);
        ctx.fillRect(49, 49, 2, 1);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(57, 36, 2, 2);
    });

    // 5. fx_ring (32x32 crisp 2px pixel shockwave ring)
    createFxCanvas(scene, 'fx_ring', 32, 32, (ctx) => {
        const c = 15.5;
        for (let y = 0; y < 32; y++) {
            for (let x = 0; x < 32; x++) {
                const r = Math.hypot(x - c, y - c);
                if (r >= 11.8 && r <= 14.0) {
                    ctx.fillStyle = 'rgba(255,255,255,1)';
                    ctx.fillRect(x, y, 1, 1);
                } else if ((r >= 10.6 && r < 11.8) || (r > 14.0 && r <= 15.0)) {
                    ctx.fillStyle = 'rgba(255,255,255,0.45)';
                    ctx.fillRect(x, y, 1, 1);
                }
            }
        }
    });

    // 6. fx_puff (16x16 2-tone pixel smoke/steam puff)
    createFxCanvas(scene, 'fx_puff', 16, 16, (ctx) => {
        drawPixelPattern(
            ctx,
            [
                '................',
                '.....WWWW.......',
                '...WWWWWWWW.....',
                '..WWWWWWWWWW....',
                '.WWWWWWWWWWWW...',
                '.WWWWWWWWWWsm...',
                'WWWWWWWWWWsssm..',
                'WWWWWWWWWsssssm.',
                'WWWWWWWWssssssm.',
                '.WWWWWWsssssssm.',
                '.mWWWWssssssssm.',
                '..mWWssssssssm..',
                '...mssssssssm...',
                '....mmmmmmmm....',
                '................',
                '................'
            ],
            { W: 1, s: 0.72, m: 0.42 }
        );
    });

    // 7. fx_plus (10x10 bold pixel heal cross)
    createFxCanvas(scene, 'fx_plus', 10, 10, (ctx) => {
        drawPixelPattern(
            ctx,
            [
                '...mWWm...',
                '...WWWW...',
                '...WWWW...',
                'mWWWWWWWWm',
                'WWWWWWWWWW',
                'WWWWWWWWWW',
                'mWWWWWWWWm',
                '...WWWW...',
                '...WWWW...',
                '...mWWm...'
            ],
            { W: 1, m: 0.55 }
        );
    });

    // 8. fx_shield (16x16 crisp pixel shield emblem)
    createFxCanvas(scene, 'fx_shield', 16, 16, (ctx) => {
        drawPixelPattern(
            ctx,
            [
                '..WWWWWWWWWWWW..',
                '.WWWWWWWWWWWWWW.',
                '.WWWWWsssssssWW.',
                '.WWWWssssssssWW.',
                '.WWWsssWWssssWW.',
                '.WWsssWWsssssWW.',
                '.WWssWWssssssWW.',
                '.WWsWWsssssssWW.',
                '.WWssssssssssWW.',
                '..WWssssssssWW..',
                '..WWssssssssWW..',
                '...WWssssssWW...',
                '....WWssssWW....',
                '.....WWssWW.....',
                '......WWWW......',
                '.......WW.......'
            ],
            { W: 1, s: 0.65 }
        );
    });

    // 9. fx_glow (64x64 soft radial glow using Bayer 4x4 ordered-dither alpha steps)
    createFxCanvas(scene, 'fx_glow', 64, 64, (ctx) => {
        const c = 31.5;
        const maxR = 31;
        const steps = 6;
        for (let y = 0; y < 64; y++) {
            for (let x = 0; x < 64; x++) {
                const dist = Math.hypot(x - c, y - c) / maxR;
                if (dist >= 1) continue;
                const intensity = Math.pow(1 - dist, 1.85);
                const scaled = intensity * steps;
                const baseBand = Math.floor(scaled);
                const frac = scaled - baseBand;
                const band = baseBand + (frac > bayerAt(x, y) ? 1 : 0);
                if (band <= 0) continue;
                const alpha = Math.min(1, band / steps);
                ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
                ctx.fillRect(x, y, 1, 1);
            }
        }
    });

    // 10. fx_confetti (8x4 pixel confetti strip)
    createFxCanvas(scene, 'fx_confetti', 8, 4, (ctx) => {
        drawPixelPattern(
            ctx,
            ['WWWWWWWW', 'WWWWWWss', 'WWWWssss', 'mWWssssm'],
            { W: 1, s: 0.78, m: 0.5 }
        );
    });

    // 11. fx_leaf (10x10 pixel leaf for breeze)
    createFxCanvas(scene, 'fx_leaf', 10, 10, (ctx) => {
        drawPixelPattern(
            ctx,
            [
                '......WWm.',
                '....WWWWWW',
                '...WWWsWWW',
                '..WWWsWWW.',
                '.WWWsWWW..',
                '.WWsWWW...',
                '.WsWWW....',
                '.sWWm.....',
                'mW........',
                '..........'
            ],
            { W: 1, s: 0.68, m: 0.45 }
        );
    });

    // 12. fx_ember (6x6 glowing pixel ember core)
    createFxCanvas(scene, 'fx_ember', 6, 6, (ctx) => {
        drawPixelPattern(
            ctx,
            ['..mm..', '.mssm.', 'msWWsm', 'msWWsm', '.mssm.', '..mm..'],
            { W: 1, s: 0.72, m: 0.34 }
        );
    });

    // 13. fx_vignette (180x320 dark edge vignette with smooth Bayer-dithered black border and clear center)
    createFxCanvas(scene, 'fx_vignette', 180, 320, (ctx) => {
        const w = 180;
        const h = 320;
        const cx = w / 2;
        const cy = h / 2;
        const steps = 7;
        for (let y = 0; y < h; y++) {
            const ny = (y - cy) / (h * 0.52);
            for (let x = 0; x < w; x++) {
                const nx = (x - cx) / (w * 0.56);
                const r = Math.hypot(nx, ny);
                if (r <= 0.62) continue;
                const t = Math.min(1, (r - 0.62) / 0.68);
                const intensity = Math.pow(t, 1.55) * 0.72;
                const scaled = intensity * steps;
                const baseBand = Math.floor(scaled);
                const frac = scaled - baseBand;
                const band = baseBand + (frac > bayerAt(x, y) ? 1 : 0);
                if (band <= 0) continue;
                const alpha = Math.min(0.75, band / steps);
                ctx.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
                ctx.fillRect(x, y, 1, 1);
            }
        }
    });

    // 14. fx_light_shaft (32x128 diagonal/vertical soft white sunbeam with dithered fade)
    createFxCanvas(scene, 'fx_light_shaft', 32, 128, (ctx) => {
        const w = 32;
        const h = 128;
        const steps = 6;
        for (let y = 0; y < h; y++) {
            const yFade = Math.pow(1 - y / h, 1.15);
            const centerX = 11 + (y / h) * 10;
            const halfBeam = 6 + (y / h) * 7;
            for (let x = 0; x < w; x++) {
                const dx = Math.abs(x - centerX) / halfBeam;
                if (dx >= 1) continue;
                const xFade = Math.pow(1 - dx, 1.4);
                const intensity = yFade * xFade * 0.85;
                const scaled = intensity * steps;
                const baseBand = Math.floor(scaled);
                const frac = scaled - baseBand;
                const band = baseBand + (frac > bayerAt(x, y) ? 1 : 0);
                if (band <= 0) continue;
                const alpha = Math.min(0.85, band / steps);
                ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
                ctx.fillRect(x, y, 1, 1);
            }
        }
    });
}

function drawShadedStaticSpriteTexture(
    scene: Scene,
    key: string,
    matrix: string[],
    colorMap: Record<string, string | null>,
    inkHex: string,
    pixelArt: boolean
): void {
    const shaded = upscaleAndShadeMatrix(matrix, colorMap, inkHex);
    const scale = 4;
    const width = shaded.width * scale;
    const height = shaded.height * scale;

    const tex = createCleanCanvas(scene, key, width, height);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);
    renderShadedGridToContext(ctx, shaded, 0, 0, scale);

    tex.refresh();
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);
}

function renderGridToOffscreenCanvas(
    grid: ShadedPixelGrid,
    solidFillOverride?: string
): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = grid.width;
    c.height = grid.height;
    const ctx = c.getContext('2d');
    if (ctx) {
        ctx.imageSmoothingEnabled = false;
        renderShadedGridToContext(ctx, grid, 0, 0, 1, solidFillOverride);
    }
    return c;
}

/**
 * Generates a 10-frame animated 64x64 horizontal strip (640x64) for any hero or enemy
 * sprite not externally loaded, registering idle/attack/hit/dead animations cleanly.
 */
function drawAnimatedUnitStripTexture(
    scene: Scene,
    key: string,
    matrix: string[],
    colorMap: Record<string, string | null>,
    inkHex: string,
    accentHex: string,
    isHero: boolean,
    pixelArt: boolean
): void {
    const frameW = 64;
    const frameH = 64;
    const frameCount = 10;
    const tex = createCleanCanvas(scene, key, frameW * frameCount, frameH);
    if (!tex) return;

    const baseGrid = upscaleAndShadeMatrix(matrix, colorMap, inkHex);
    const blinkGrid = upscaleAndShadeMatrix(createBlinkMatrix(matrix), colorMap, inkHex);

    const baseCanvas = renderGridToOffscreenCanvas(baseGrid);
    const blinkCanvas = renderGridToOffscreenCanvas(blinkGrid);
    const flashCanvas = renderGridToOffscreenCanvas(baseGrid, '#FFFFFF');

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, frameW * frameCount, frameH);

    // Direction toward opponent: hero on left lunges right (+1), enemy on right lunges left (-1)
    const dir = isHero ? 1 : -1;
    const baseSize = 52;
    const anchorY = 60;

    const drawFrameUnit = (
        frameIdx: number,
        src: HTMLCanvasElement,
        dx: number,
        dy: number,
        sx: number,
        sy: number,
        angleDeg: number,
        alpha = 1
    ) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(frameIdx * frameW, 0, frameW, frameH);
        ctx.clip();
        ctx.globalAlpha = alpha;
        ctx.translate(frameIdx * frameW + frameW / 2 + dx, anchorY + dy);
        if (angleDeg !== 0) {
            ctx.rotate((angleDeg * Math.PI) / 180);
        }
        ctx.scale(sx, sy);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(src, -baseSize / 2, -baseSize, baseSize, baseSize);
        ctx.restore();
    };

    // Frames 0..2: Idle (neutral, breathing squash/stretch, eye blink)
    drawFrameUnit(0, baseCanvas, 0, 0, 1.0, 1.0, 0);
    drawFrameUnit(1, baseCanvas, 0, 1, 1.04, 0.95, 0);
    drawFrameUnit(2, blinkCanvas, 0, -1, 0.98, 1.02, 0);

    // Frames 3..5: Attack (wind-up -> forward lunge -> follow-through)
    drawFrameUnit(3, baseCanvas, -dir * 4, 1, 0.96, 1.02, -dir * 6);
    drawFrameUnit(4, baseCanvas, dir * 6, -2, 1.08, 0.95, dir * 8);
    // Add crisp pixel impact gleam on lunge frame 4
    ctx.save();
    const fxOrigin = 4 * frameW;
    ctx.fillStyle = lightenHex(accentHex, 0.45);
    const arcX = isHero ? fxOrigin + 56 : fxOrigin + 4;
    ctx.fillRect(arcX, 18, 4, 24);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(arcX + (isHero ? 1 : 1), 22, 2, 16);
    ctx.restore();
    drawFrameUnit(5, baseCanvas, dir * 2, 0, 1.02, 0.99, dir * 2);

    // Frames 6..7: Hit (recoil + white flash frame -> recovery)
    drawFrameUnit(6, flashCanvas, -dir * 5, -2, 0.94, 1.06, -dir * 10);
    drawFrameUnit(7, baseCanvas, -dir * 3, 1, 1.04, 0.94, -dir * 5);

    // Frames 8..9: Dead (tilt/flatten + fade)
    drawFrameUnit(8, blinkCanvas, -dir * 3, 2, 1.02, 0.88, -dir * 34, 0.85);
    drawFrameUnit(9, blinkCanvas, -dir * 5, 4, 1.12, 0.62, -dir * 72, 0.5);

    tex.refresh();
    for (let i = 0; i < frameCount; i++) {
        tex.add(String(i), 0, i * frameW, 0, frameW, frameH);
    }
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);

    const animDefs: Array<{ name: string; start: number; end: number; frameRate: number; repeat: number }> = [
        { name: 'idle', start: 0, end: 2, frameRate: 5, repeat: -1 },
        { name: 'attack', start: 3, end: 5, frameRate: 12, repeat: 0 },
        { name: 'hit', start: 6, end: 7, frameRate: 10, repeat: 0 },
        { name: 'dead', start: 8, end: 9, frameRate: 6, repeat: 0 }
    ];

    for (const def of animDefs) {
        const animKey = `${key}:${def.name}`;
        if (scene.anims.exists(animKey)) {
            scene.anims.remove(animKey);
        }
        scene.anims.create({
            key: animKey,
            frames: Array.from({ length: def.end - def.start + 1 }, (_, idx) => ({
                key,
                frame: String(def.start + idx)
            })),
            frameRate: def.frameRate,
            repeat: def.repeat
        });
        trackGeneratedAnim(scene, animKey);
    }
}

/**
 * Renders a warm 16-bit framed hero bust portrait cropped from the hero's upper body/head,
 * rather than generating a random deterministic creature.
 */
function drawHeroPortraitFallback(
    scene: Scene,
    portraitKey: string,
    heroMatrix: string[],
    colorMap: Record<string, string | null>,
    palette: ThemePalette,
    pixelArt: boolean
): void {
    const size = 128;
    const tex = createCleanCanvas(scene, portraitKey, size, size);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, size, size);

    // Warm arched medallion halo backdrop positioned nicely inside upper 78%
    const cx = 64;
    const cy = 54;
    const bgInner = mixHex(palette.accent, palette.panelBg, 0.55);
    const bgMid = mixHex(palette.primary, palette.bgStageBottom, 0.45);
    const bgRim = darkenHex(palette.bgStageBottom, 0.25);

    for (let y = 8; y < 104; y += 2) {
        for (let x = 14; x < 114; x += 2) {
            const dx = (x - cx) / 48;
            const dy = (y - cy) / 44;
            const r = Math.hypot(dx, dy);
            if (r > 1.02) continue;
            if (r > 0.94) {
                ctx.fillStyle = palette.ink;
            } else if (r > 0.87) {
                ctx.fillStyle = palette.accent;
            } else {
                const t = r / 0.87;
                const dither = bayerAt(x >> 1, y >> 1);
                if (t < 0.42 + dither * 0.12) {
                    ctx.fillStyle = bgInner;
                } else if (t < 0.74 + dither * 0.14) {
                    ctx.fillStyle = bgMid;
                } else {
                    ctx.fillStyle = bgRim;
                }
            }
            ctx.fillRect(x, y, 2, 2);
        }
    }

    // Subtle sparkle dots inside portrait halo
    ctx.fillStyle = lightenHex(palette.accent, 0.55);
    ctx.fillRect(28, 30, 2, 2);
    ctx.fillRect(98, 26, 2, 2);
    ctx.fillRect(24, 58, 2, 2);
    ctx.fillRect(100, 54, 2, 2);

    // Crop upper body/head of hero sprite (top ~75% of rows), EPX upscale & shade
    const bustRows = Math.max(8, Math.ceil(heroMatrix.length * 0.75));
    const bustMatrix = heroMatrix.slice(0, bustRows);
    const shadedBust = upscaleAndShadeMatrix(bustMatrix, colorMap, palette.ink);
    const bustScale = 3;
    const drawW = shadedBust.width * bustScale;
    const drawX = Math.round((size - drawW) / 2);
    const drawY = 20;

    renderShadedGridToContext(ctx, shadedBust, drawX, drawY, bustScale);

    // Warm lower shoulder continuation so both uncropped and 79%-cropped TitleScene views look clean
    ctx.fillStyle = palette.ink;
    ctx.fillRect(22, 98, 84, 4);
    ctx.fillStyle = palette.primaryDark;
    ctx.fillRect(26, 102, 76, 14);
    ctx.fillStyle = palette.accent;
    ctx.fillRect(30, 104, 68, 4);

    tex.refresh();
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, portraitKey);
}

/**
 * Chunky 16-bit pixel beveled 9-slice UI box respecting component slice margins
 * so corners, bevels, and rivets never distort when stretched.
 */
function drawNineSliceBoxTexture(
    scene: Scene,
    key: string,
    margins: NineSliceMargins,
    fillColor: string,
    borderColor: string,
    options: {
        isButton: boolean;
        serratedEdge?: boolean;
        accentColor: string;
        pixelArt: boolean;
    }
): void {
    const w = Math.max(48, margins.left + margins.right + 24);
    const h = Math.max(48, margins.top + margins.bottom + 24);

    const tex = createCleanCanvas(scene, key, w, h);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    if (options.serratedEdge) {
        // Thermal receipt paper with crisp serrated top/bottom teeth & faint horizontal lines
        const toothW = 6;
        const toothH = 4;
        const paperLine = mixHex(fillColor, borderColor, 0.08);
        const marginDot = mixHex(fillColor, borderColor, 0.22);

        // Fill body
        ctx.fillStyle = borderColor;
        ctx.fillRect(0, toothH, w, h - toothH * 2);
        ctx.fillStyle = fillColor;
        ctx.fillRect(2, toothH, w - 4, h - toothH * 2);

        // Top & bottom sawtooth teeth
        for (let x = 2; x < w - 2; x += toothW) {
            const tw = Math.min(toothW, w - 2 - x);
            const mid = Math.floor(tw / 2);
            // Top tooth outline + fill
            ctx.fillStyle = borderColor;
            ctx.fillRect(x, toothH - 2, tw, 2);
            ctx.fillRect(x + 1, toothH - 3, Math.max(1, tw - 2), 1);
            ctx.fillRect(x + mid, 0, 1, toothH);
            ctx.fillStyle = fillColor;
            ctx.fillRect(x + 1, toothH - 1, Math.max(1, tw - 2), 2);
            ctx.fillRect(x + mid, toothH - 2, 1, 2);

            // Bottom tooth outline + fill
            ctx.fillStyle = borderColor;
            ctx.fillRect(x, h - toothH, tw, 2);
            ctx.fillRect(x + 1, h - toothH + 2, Math.max(1, tw - 2), 1);
            ctx.fillRect(x + mid, h - toothH, 1, toothH);
            ctx.fillStyle = fillColor;
            ctx.fillRect(x + 1, h - toothH - 1, Math.max(1, tw - 2), 2);
            ctx.fillRect(x + mid, h - toothH, 1, 2);
        }

        // Faint horizontal thermal feed lines
        ctx.fillStyle = paperLine;
        for (let y = toothH + 4; y < h - toothH - 4; y += 4) {
            ctx.fillRect(4, y, w - 8, 1);
        }

        // Subtle inner edge shading + left/right feed dots strictly inside slice margins
        ctx.fillStyle = darkenHex(fillColor, 0.09);
        ctx.fillRect(w - 4, toothH + 1, 2, h - toothH * 2 - 2);
        ctx.fillStyle = lightenHex(fillColor, 0.25);
        ctx.fillRect(2, toothH + 1, 2, h - toothH * 2 - 2);

        ctx.fillStyle = marginDot;
        if (margins.left >= 8 && margins.right >= 8) {
            for (let y = toothH + 6; y < h - toothH - 6; y += 8) {
                ctx.fillRect(5, y, 2, 2);
                ctx.fillRect(w - 7, y, 2, 2);
            }
        }

        tex.refresh();
        if (options.pixelArt) {
            tex.setFilter(Textures.FilterMode.NEAREST);
        }
        trackGeneratedKey(scene, key);
        return;
    }

    const topHi = lightenHex(fillColor, options.isButton ? 0.32 : 0.24);
    const leftHi = lightenHex(fillColor, options.isButton ? 0.2 : 0.14);
    const rightSh = darkenHex(fillColor, options.isButton ? 0.2 : 0.13);
    const lipSh = darkenHex(fillColor, options.isButton ? 0.3 : 0.17);
    const glossColor = lightenHex(fillColor, options.isButton ? 0.16 : 0.1);
    const ditherTone = darkenHex(fillColor, 0.05);

    // 1. 2px dark ink outline with 1px chamfered corners
    ctx.fillStyle = borderColor;
    ctx.fillRect(1, 0, w - 2, h);
    ctx.fillRect(0, 1, w, h - 2);

    // 2. Interior fill
    ctx.fillStyle = fillColor;
    ctx.fillRect(2, 2, w - 4, h - 4);
    // Inner 1px chamfer notch inside outer corner
    ctx.fillStyle = borderColor;
    ctx.fillRect(2, 2, 1, 1);
    ctx.fillRect(w - 3, 2, 1, 1);
    ctx.fillRect(2, h - 3, 1, 1);
    ctx.fillRect(w - 3, h - 3, 1, 1);

    // 3. Faint Bayer micro-dither texture across interior
    ctx.fillStyle = ditherTone;
    for (let y = 6; y < h - 8; y += 2) {
        for (let x = 6; x < w - 6; x += 2) {
            if (((x + y) >> 1) % 2 === 0) {
                ctx.fillRect(x, y, 1, 1);
            }
        }
    }

    // 4. Subtle top gloss band (stays inside top slice margin so it scales horizontally without vertical distortion)
    const glossH = Math.max(2, Math.min(5, Math.floor((margins.top - 5) * 0.6)));
    if (glossH > 0) {
        ctx.fillStyle = glossColor;
        ctx.fillRect(4, 4, w - 8, glossH);
    }

    // 5. 2px top & left highlight bevels
    ctx.fillStyle = topHi;
    ctx.fillRect(3, 2, w - 6, 2);
    ctx.fillStyle = leftHi;
    ctx.fillRect(2, 3, 2, h - 7);

    // 6. 2px right shadow bevel
    ctx.fillStyle = rightSh;
    ctx.fillRect(w - 4, 3, 2, h - 6);

    // 7. 4px bottom 3D press lip
    const lipH = options.isButton ? 4 : 3;
    ctx.fillStyle = lipSh;
    ctx.fillRect(3, h - 2 - lipH, w - 6, lipH);
    ctx.fillStyle = darkenHex(lipSh, 0.18);
    ctx.fillRect(4, h - 3, w - 8, 1);

    // 8. Tiny 16-bit corner rivets/glints safely inside slice margins
    if (margins.left >= 10 && margins.right >= 10 && margins.top >= 10 && margins.bottom >= 10) {
        const rivetHi = options.isButton ? lightenHex(fillColor, 0.45) : mixHex(options.accentColor, topHi, 0.45);
        const rivetSh = darkenHex(fillColor, 0.25);
        const pts: Array<[number, number]> = [
            [5, 5],
            [w - 7, 5],
            [5, h - 8],
            [w - 7, h - 8]
        ];
        for (const [rx, ry] of pts) {
            ctx.fillStyle = rivetSh;
            ctx.fillRect(rx + 1, ry + 1, 2, 2);
            ctx.fillStyle = rivetHi;
            ctx.fillRect(rx, ry, 2, 2);
        }
    }

    tex.refresh();
    if (options.pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);
}

/**
 * Generates the procedural card frame sheet (`cols x rows`, `cellWidth x cellHeight`)
 * with named frames '0'..'cols*rows-1', category-colored beveled frames, corner gems,
 * parchment interior, and 16-bit diagonal glass shine.
 */
function drawCardSheetFallback(
    scene: Scene,
    cardSheet: CardSheetConfig,
    palette: ThemePalette,
    pixelArt: boolean
): void {
    const cols = Math.max(1, cardSheet.cols);
    const rows = Math.max(1, cardSheet.rows);
    const cw = Math.max(24, cardSheet.cellWidth);
    const ch = Math.max(32, cardSheet.cellHeight);
    const totalW = cols * cw;
    const totalH = rows * ch;

    const tex = createCleanCanvas(scene, cardSheet.textureKey, totalW, totalH);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, totalW, totalH);

    const frameColorByIdx = new Map<number, string>();
    frameColorByIdx.set(cardSheet.categoryFrames.ATTACK, palette.cardAttack);
    frameColorByIdx.set(cardSheet.categoryFrames.DEFEND, palette.cardDefend);
    frameColorByIdx.set(cardSheet.categoryFrames.UTILITY, palette.cardUtility);
    frameColorByIdx.set(cardSheet.categoryFrames.BUFF, palette.cardBuff);

    const fallbackCycle = [
        palette.cardDefend,
        palette.cardAttack,
        palette.cardUtility,
        palette.cardBuff,
        palette.primary,
        palette.accent
    ];

    const totalFrames = cols * rows;
    for (let idx = 0; idx < totalFrames; idx++) {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const ox = col * cw;
        const oy = row * ch;
        const baseColor = frameColorByIdx.get(idx) ?? fallbackCycle[idx % fallbackCycle.length];

        const frameHi = lightenHex(baseColor, 0.3);
        const frameSh = darkenHex(baseColor, 0.28);
        const frameDeep = darkenHex(baseColor, 0.44);
        const parchmentTop = palette.panelBg;
        const parchmentBot = mixHex(palette.panelBg, palette.secondary, 0.42);
        const gemColor = palette.accent;
        const gemHi = lightenHex(gemColor, 0.55);

        // Outer 2px ink outline with chamfered corners
        ctx.fillStyle = palette.ink;
        ctx.fillRect(ox + 1, oy, cw - 2, ch);
        ctx.fillRect(ox, oy + 1, cw, ch - 2);

        // Colored beveled card body
        ctx.fillStyle = baseColor;
        ctx.fillRect(ox + 2, oy + 2, cw - 4, ch - 4);

        // Top & left bright bevel
        ctx.fillStyle = frameHi;
        ctx.fillRect(ox + 2, oy + 2, cw - 4, 2);
        ctx.fillRect(ox + 2, oy + 2, 2, ch - 5);

        // Bottom & right deep bevel
        ctx.fillStyle = frameSh;
        ctx.fillRect(ox + cw - 4, oy + 3, 2, ch - 5);
        ctx.fillRect(ox + 2, oy + ch - 5, cw - 4, 3);
        ctx.fillStyle = frameDeep;
        ctx.fillRect(ox + 3, oy + ch - 3, cw - 6, 1);

        // Inner parchment center panel
        const padX = 6;
        const padTop = 7;
        const padBot = 7;
        const innerW = cw - padX * 2;
        const innerH = ch - padTop - padBot;

        ctx.fillStyle = palette.ink;
        ctx.fillRect(ox + padX - 1, oy + padTop - 1, innerW + 2, innerH + 2);

        // Bayer-dithered warm parchment gradient
        for (let py = 0; py < innerH; py++) {
            const t = py / Math.max(1, innerH - 1);
            for (let px = 0; px < innerW; px++) {
                ctx.fillStyle = t > bayerAt(px, py) ? parchmentBot : parchmentTop;
                ctx.fillRect(ox + padX + px, oy + padTop + py, 1, 1);
            }
        }

        // Subtle recessed inner shadow along top/left of parchment
        ctx.fillStyle = hexToRgba(palette.ink, 0.14);
        ctx.fillRect(ox + padX, oy + padTop, innerW, 2);
        ctx.fillRect(ox + padX, oy + padTop, 1, innerH);

        // Diagonal 16-bit glass shine across the parchment & frame
        ctx.fillStyle = 'rgba(255,255,255,0.20)';
        for (let py = 3; py < ch - 5; py++) {
            const shineX = Math.floor(py * 0.72) - 8;
            for (let sx = 0; sx < 7; sx++) {
                const px = shineX + sx;
                if (px >= 3 && px < cw - 3) {
                    ctx.fillRect(ox + px, oy + py, 1, 1);
                }
            }
            const thinX = shineX + 10;
            if (thinX >= 3 && thinX < cw - 4) {
                ctx.fillRect(ox + thinX, oy + py, 2, 1);
            }
        }

        // Ornate corner gems (4x4 with ink frame & specular dot)
        const gemCoords: Array<[number, number]> = [
            [ox + 2, oy + 2],
            [ox + cw - 7, oy + 2],
            [ox + 2, oy + ch - 7],
            [ox + cw - 7, oy + ch - 7]
        ];
        for (const [gx, gy] of gemCoords) {
            ctx.fillStyle = palette.ink;
            ctx.fillRect(gx, gy, 5, 5);
            ctx.fillStyle = gemColor;
            ctx.fillRect(gx + 1, gy + 1, 3, 3);
            ctx.fillStyle = gemHi;
            ctx.fillRect(gx + 1, gy + 1, 1, 1);
        }

        tex.add(String(idx), 0, ox, oy, cw, ch);
    }

    tex.refresh();
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, cardSheet.textureKey);
}

/**
 * Generates an animated swirling 16-bit portal strip with named frames '0'..'N-1',
 * Bayer-dithered vortex arms, and orbiting pixel runes/sparkles.
 */
function drawPortalSheetFallback(
    scene: Scene,
    key: string,
    frameW: number,
    frameH: number,
    frameCount: number,
    glowColor: string,
    palette: ThemePalette,
    pixelArt: boolean
): void {
    const count = Math.max(1, frameCount);
    const fw = Math.max(32, frameW);
    const fh = Math.max(32, frameH);
    const tex = createCleanCanvas(scene, key, fw * count, fh);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, fw * count, fh);

    const coreWhite = lightenHex(glowColor, 0.86);
    const glowBright = lightenHex(glowColor, 0.44);
    const glowMid = glowColor;
    const glowDeep = darkenHex(glowColor, 0.42);
    const glowVoid = darkenHex(glowColor, 0.72);

    const step = fw >= 64 ? 2 : 1;
    const cx = fw / 2;
    const cy = fh / 2;
    const rx = fw * 0.38;
    const ry = fh * 0.43;

    for (let f = 0; f < count; f++) {
        const ox = f * fw;
        const phase = (f / count) * Math.PI * 2;

        for (let py = 0; py < fh; py += step) {
            for (let px = 0; px < fw; px += step) {
                const nx = (px + step * 0.5 - cx) / rx;
                const ny = (py + step * 0.5 - cy) / ry;
                const r = Math.hypot(nx, ny);
                if (r > 1.16) continue;

                const theta = Math.atan2(ny, nx);
                const swirl = Math.sin(theta * 3 - r * 7.2 + phase) * 0.5 + 0.5;
                const b = bayerAt(px / step, py / step);

                let color: string | null = null;
                if (r < 0.2) {
                    color = swirl + b * 0.25 > 0.35 ? coreWhite : glowBright;
                } else if (r < 0.84) {
                    const v = swirl * 0.75 + (1 - r) * 0.45;
                    if (v > 0.78 + b * 0.14) color = coreWhite;
                    else if (v > 0.55 + b * 0.16) color = glowBright;
                    else if (v > 0.34 + b * 0.16) color = glowMid;
                    else if (v > 0.16 + b * 0.14) color = glowDeep;
                    else color = glowVoid;
                } else if (r < 0.96) {
                    color = swirl + b * 0.3 > 0.45 ? glowBright : glowMid;
                } else if (r < 1.03) {
                    color = palette.ink;
                } else {
                    const aura = (1.16 - r) / 0.13;
                    if (aura > b * 1.15) {
                        color = hexToRgba(glowBright, 0.55);
                    }
                }

                if (color) {
                    ctx.fillStyle = color;
                    ctx.fillRect(ox + px, py, step, step);
                }
            }
        }

        // Orbiting pixel runes / diamond sparkles around portal rim
        const runeCount = 6;
        for (let i = 0; i < runeCount; i++) {
            const ang = phase + (i / runeCount) * Math.PI * 2;
            const orbitX = Math.round(cx + Math.cos(ang) * (rx * 1.04));
            const orbitY = Math.round(cy + Math.sin(ang) * (ry * 1.02));
            const isBright = (i + f) % 2 === 0;
            const rxPos = ox + orbitX;

            ctx.fillStyle = palette.ink;
            ctx.fillRect(rxPos - 2, orbitY - 2, 5, 5);
            ctx.fillStyle = isBright ? coreWhite : glowBright;
            ctx.fillRect(rxPos - 1, orbitY - 1, 3, 3);
            if (isBright) {
                ctx.fillRect(rxPos, orbitY - 3, 1, 7);
                ctx.fillRect(rxPos - 3, orbitY, 7, 1);
            }
        }

        tex.add(String(f), 0, ox, 0, fw, fh);
    }

    tex.refresh();
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);

    if (count > 1) {
        const spinKey = `${key}:spin`;
        if (scene.anims.exists(spinKey)) {
            scene.anims.remove(spinKey);
        }
        scene.anims.create({
            key: spinKey,
            frames: Array.from({ length: count }, (_, i) => ({
                key,
                frame: String(i)
            })),
            frameRate: 10,
            repeat: -1
        });
        trackGeneratedAnim(scene, spinKey);
    }
}

function extractBrandInitials(source: string): string {
    const cleaned = source.toUpperCase().replace(/[^A-Z0-9\s&-]/g, ' ').trim();
    if (!cleaned) return 'BB';
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length === 1) {
        return words[0].slice(0, 3);
    }
    return words
        .slice(0, 4)
        .map((w) => w[0])
        .join('');
}

/**
 * 120x48 beveled 16-bit pixel plaque displaying initials of brandName / gameTitle
 * via an embedded 5x7 pixel bitmap font (zero canvas fillText).
 */
function drawBrandLogoFallback(scene: Scene, key: string, config: GameConfig): void {
    const w = 120;
    const h = 48;
    const tex = createCleanCanvas(scene, key, w, h);
    if (!tex) return;

    const ctx = tex.getContext();
    const p = config.theme.palette;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    const accentHi = lightenHex(p.accent, 0.34);
    const accentSh = darkenHex(p.accent, 0.28);
    const primaryHi = lightenHex(p.primary, 0.18);

    // Outer chamfered ink outline
    ctx.fillStyle = p.ink;
    ctx.fillRect(2, 0, w - 4, h);
    ctx.fillRect(0, 2, w, h - 4);
    ctx.fillRect(1, 1, w - 2, h - 2);

    // Gold/accent beveled outer rim
    ctx.fillStyle = p.accent;
    ctx.fillRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = accentHi;
    ctx.fillRect(3, 2, w - 6, 2);
    ctx.fillRect(2, 3, 2, h - 6);
    ctx.fillStyle = accentSh;
    ctx.fillRect(w - 4, 3, 2, h - 6);
    ctx.fillRect(3, h - 4, w - 6, 2);

    // Inner dark frame & primary plaque center
    ctx.fillStyle = p.ink;
    ctx.fillRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = p.primary;
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = primaryHi;
    ctx.fillRect(8, 8, w - 16, 4);
    ctx.fillStyle = p.primaryDark;
    ctx.fillRect(8, h - 12, w - 16, 4);

    // Corner decorative pixel rivets
    const rivets: Array<[number, number]> = [
        [10, 10],
        [w - 13, 10],
        [10, h - 13],
        [w - 13, h - 13]
    ];
    for (const [rx, ry] of rivets) {
        ctx.fillStyle = p.ink;
        ctx.fillRect(rx, ry, 3, 3);
        ctx.fillStyle = accentHi;
        ctx.fillRect(rx, ry, 2, 2);
    }

    // Bitmap 5x7 initials centered at 2x pixel scale (zero fillText)
    const initials = extractBrandInitials(config.meta.brandName.trim() || config.meta.gameTitle.trim());
    const px = 2;
    const glyphW = 5 * px;
    const glyphH = 7 * px;
    const gap = 4;
    const totalTextW = initials.length * glyphW + Math.max(0, initials.length - 1) * gap;
    const startX = Math.round((w - totalTextW) / 2);
    const startY = Math.round((h - glyphH) / 2);

    for (let i = 0; i < initials.length; i++) {
        const glyph = BITMAP_FONT_5X7[initials[i]] ?? BITMAP_FONT_5X7['!'];
        const gx = startX + i * (glyphW + gap);
        // Drop shadow
        ctx.fillStyle = p.ink;
        for (let r = 0; r < glyph.length; r++) {
            for (let c = 0; c < glyph[r].length; c++) {
                if (glyph[r][c] === '1') {
                    ctx.fillRect(gx + c * px + 2, startY + r * px + 2, px, px);
                }
            }
        }
        // Main crisp bitmap letter with top highlight
        for (let r = 0; r < glyph.length; r++) {
            ctx.fillStyle = r <= 1 ? lightenHex(p.textLight, 0.2) : p.textLight;
            for (let c = 0; c < glyph[r].length; c++) {
                if (glyph[r][c] === '1') {
                    ctx.fillRect(gx + c * px, startY + r * px, px, px);
                }
            }
        }
    }

    tex.refresh();
    if (config.render.pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);
}

/**
 * Fills a horizontal rectangle with a multi-stop Bayer 4x4 ordered-dithered vertical sky/wall gradient.
 */
function fillBayerVerticalBand(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    colors: string[]
): void {
    if (colors.length === 0 || h <= 0 || w <= 0) return;
    if (colors.length === 1) {
        ctx.fillStyle = colors[0];
        ctx.fillRect(x, y, w, h);
        return;
    }
    const segs = colors.length - 1;
    for (let py = 0; py < h; py++) {
        const t = (py / Math.max(1, h - 1)) * segs;
        const idx = Math.min(segs - 1, Math.floor(t));
        const frac = t - idx;
        const colA = colors[idx];
        const colB = colors[idx + 1];
        for (let px = 0; px < w; px++) {
            ctx.fillStyle = frac > bayerAt(px, py) ? colB : colA;
            ctx.fillRect(x + px, y + py, 1, 1);
        }
    }
}

function drawBayerRadialGlow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    colorHex: string,
    maxAlpha: number
): void {
    const [r, g, b] = parseHexRgb(colorHex);
    const minX = Math.max(0, Math.floor(cx - rx));
    const maxX = Math.ceil(cx + rx);
    const minY = Math.max(0, Math.floor(cy - ry));
    const maxY = Math.ceil(cy + ry);
    const levels = 4;
    for (let y = minY; y <= maxY; y++) {
        const dy = (y - cy) / ry;
        for (let x = minX; x <= maxX; x++) {
            const dx = (x - cx) / rx;
            const d = Math.hypot(dx, dy);
            if (d >= 1) continue;
            const v = Math.pow(1 - d, 1.7) * levels;
            const band = Math.floor(v) + (v - Math.floor(v) > bayerAt(x, y) ? 1 : 0);
            if (band <= 0) continue;
            const alpha = (band / levels) * maxAlpha;
            ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
            ctx.fillRect(x, y, 1, 1);
        }
    }
}

function detectBattleBiome(bgKey: string, ambientFx?: StageAmbientFxType): BattleBiome {
    const k = bgKey.toLowerCase();
    if (k.includes('meadow') || k.includes('field') || k.includes('garden')) return 'meadow';
    if (k.includes('forest') || k.includes('wood') || k.includes('jungle')) return 'forest';
    if (k.includes('barren') || k.includes('desert') || k.includes('canyon') || k.includes('dune')) return 'barren';
    if (k.includes('volcano') || k.includes('lava') || k.includes('magma') || k.includes('forge')) return 'volcano';
    if (k.includes('snow') || k.includes('ice') || k.includes('frost') || k.includes('winter')) return 'snow';
    if (k.includes('sea') || k.includes('beach') || k.includes('ocean') || k.includes('coast')) return 'sea';

    if (ambientFx === 'breeze') return 'meadow';
    if (ambientFx === 'fireflies') return 'forest';
    if (ambientFx === 'dust') return 'barren';
    if (ambientFx === 'embers') return 'volcano';
    return 'cafe';
}

/**
 * Half-res (360x640) cozy night cafe interior backdrop for TitleScene.
 * Counter top sits cleanly at y=352 (half of 704px counterRimY).
 */
function drawTitleBackground(scene: Scene, key: string, p: ThemePalette, pixelArt: boolean): void {
    const w = 360;
    const h = 640;
    const tex = createCleanCanvas(scene, key, w, h);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;

    const wallTop = darkenHex(p.bgStageTop, 0.25);
    const wallMid = mixHex(p.bgStageTop, p.bgStageBottom, 0.55);
    const wallLow = p.bgStageBottom;
    const woodDark = darkenHex(p.bgStage, 0.28);
    const woodMid = p.bgStage;
    const woodLight = mixHex(p.bgStageBottom, p.primary, 0.35);
    const counterY = 352;
    const floorY = 426;

    // 1. Warm Bayer-dithered timber wall
    fillBayerVerticalBand(ctx, 0, 0, w, counterY, [wallTop, wallMid, wallLow]);

    // Vertical wooden wall planks with subtle grain
    for (let x = 0; x < w; x += 24) {
        ctx.fillStyle = hexToRgba(p.ink, 0.26);
        ctx.fillRect(x, 0, 1, counterY);
        ctx.fillStyle = hexToRgba(p.textLight, 0.05);
        ctx.fillRect(x + 1, 0, 1, counterY);
        // Grain streaks
        ctx.fillStyle = hexToRgba(p.ink, 0.12);
        const gy = (x * 7) % 140;
        ctx.fillRect(x + 8, gy + 20, 1, 36);
        ctx.fillRect(x + 16, gy + 110, 1, 48);
    }

    // 2. Arched moonlit cafe window (left-center)
    const winX = 28;
    const winY = 128;
    const winW = 148;
    const winH = 196;
    const nightTop = darkenHex(p.bgStageTop, 0.62);
    const nightBot = darkenHex(mixHex(p.bgStageTop, p.cardDefend, 0.35), 0.3);

    // Outer window frame
    ctx.fillStyle = p.ink;
    ctx.fillRect(winX - 4, winY + 34, winW + 8, winH - 34);
    for (let y = 0; y < 40; y++) {
        const span = Math.round(Math.sqrt(Math.max(0, 1 - Math.pow((36 - y) / 38, 2))) * (winW / 2 + 4));
        ctx.fillRect(winX + winW / 2 - span, winY + y, span * 2, 1);
    }

    // Night sky inside arch
    for (let py = 4; py < winH - 4; py++) {
        const isArch = py < 38;
        const maxSpan = isArch
            ? Math.round(Math.sqrt(Math.max(0, 1 - Math.pow((36 - py) / 34, 2))) * (winW / 2 - 4))
            : winW / 2 - 4;
        const t = py / (winH - 8);
        for (let dx = -maxSpan; dx < maxSpan; dx++) {
            const sx = Math.round(winX + winW / 2 + dx);
            const sy = winY + py;
            ctx.fillStyle = t > bayerAt(sx, sy) ? nightBot : nightTop;
            ctx.fillRect(sx, sy, 1, 1);
        }
    }

    // Crescent moon & twinkling stars in window
    const moonX = winX + 42;
    const moonY = winY + 46;
    for (let dy = -11; dy <= 11; dy++) {
        for (let dx = -11; dx <= 11; dx++) {
            if (Math.hypot(dx, dy) <= 10.5 && Math.hypot(dx - 4.5, dy + 2) > 8.5) {
                ctx.fillStyle = lightenHex(p.accent, 0.45);
                ctx.fillRect(moonX + dx, moonY + dy, 1, 1);
            }
        }
    }
    const stars: Array<[number, number]> = [
        [winX + 94, winY + 32],
        [winX + 118, winY + 52],
        [winX + 76, winY + 68],
        [winX + 126, winY + 94],
        [winX + 48, winY + 96],
        [winX + 98, winY + 114]
    ];
    for (let i = 0; i < stars.length; i++) {
        const [sx, sy] = stars[i];
        ctx.fillStyle = i % 2 === 0 ? p.textLight : lightenHex(p.accent, 0.5);
        ctx.fillRect(sx, sy, 2, 2);
        if (i % 2 === 0) {
            ctx.fillRect(sx - 1, sy, 4, 1);
            ctx.fillRect(sx, sy - 1, 1, 4);
        }
    }

    // Distant silhouette rooftops through window
    ctx.fillStyle = darkenHex(p.bgDark, 0.3);
    ctx.fillRect(winX + 4, winY + 150, 38, 42);
    ctx.fillRect(winX + 48, winY + 136, 46, 56);
    ctx.fillRect(winX + 100, winY + 156, 44, 36);
    ctx.fillStyle = p.accent;
    ctx.fillRect(winX + 58, winY + 148, 4, 5);
    ctx.fillRect(winX + 72, winY + 148, 4, 5);
    ctx.fillRect(winX + 18, winY + 164, 4, 5);

    // Wooden window mullions & sill
    ctx.fillStyle = woodDark;
    ctx.fillRect(winX + Math.floor(winW / 2) - 2, winY + 4, 4, winH - 8);
    ctx.fillRect(winX + 4, winY + 116, winW - 8, 4);
    ctx.fillStyle = p.ink;
    ctx.fillRect(winX - 8, winY + winH - 2, winW + 16, 10);
    ctx.fillStyle = woodLight;
    ctx.fillRect(winX - 6, winY + winH, winW + 12, 4);

    // 3. Wooden shelves on right wall stocked with pixel cups & jars
    const shelfYs = [166, 226, 286];
    for (let sIdx = 0; sIdx < shelfYs.length; sIdx++) {
        const sy = shelfYs[sIdx];
        // Brackets
        ctx.fillStyle = p.ink;
        ctx.fillRect(216, sy + 6, 4, 10);
        ctx.fillRect(322, sy + 6, 4, 10);
        // Shelf plank
        ctx.fillStyle = p.ink;
        ctx.fillRect(204, sy, 134, 8);
        ctx.fillStyle = woodLight;
        ctx.fillRect(206, sy + 1, 130, 3);
        ctx.fillStyle = woodDark;
        ctx.fillRect(206, sy + 4, 130, 3);

        // Cups, jars, canisters on shelf
        const items: Array<{ x: number; w: number; h: number; col: string }> =
            sIdx === 0
                ? [
                      { x: 214, w: 12, h: 16, col: p.secondary },
                      { x: 232, w: 14, h: 18, col: p.primary },
                      { x: 254, w: 10, h: 14, col: p.cardUtility },
                      { x: 274, w: 16, h: 20, col: p.accent },
                      { x: 300, w: 14, h: 16, col: p.textLight }
                  ]
                : sIdx === 1
                  ? [
                        { x: 216, w: 14, h: 14, col: p.textLight },
                        { x: 238, w: 12, h: 12, col: p.textLight },
                        { x: 258, w: 16, h: 18, col: p.cardAttack },
                        { x: 284, w: 12, h: 15, col: p.cardDefend },
                        { x: 306, w: 14, h: 17, col: p.primary }
                    ]
                  : [
                        { x: 218, w: 18, h: 14, col: p.primaryDark },
                        { x: 244, w: 14, h: 16, col: p.secondary },
                        { x: 268, w: 12, h: 12, col: p.accent },
                        { x: 290, w: 18, h: 16, col: p.cardUtility }
                    ];
        for (const it of items) {
            ctx.fillStyle = p.ink;
            ctx.fillRect(it.x - 1, sy - it.h - 1, it.w + 2, it.h + 1);
            ctx.fillStyle = it.col;
            ctx.fillRect(it.x, sy - it.h, it.w, it.h);
            ctx.fillStyle = lightenHex(it.col, 0.3);
            ctx.fillRect(it.x + 1, sy - it.h + 1, 2, it.h - 2);
        }
    }

    // 4. Two hanging warm pendant lamps with Bayer-dithered glow halos
    const lampXs = [104, 266];
    for (const lx of lampXs) {
        drawBayerRadialGlow(ctx, lx, 114, 72, 64, p.accent, 0.3);
        // Cord
        ctx.fillStyle = p.ink;
        ctx.fillRect(lx - 1, 0, 2, 92);
        // Lamp shade
        ctx.fillStyle = p.ink;
        ctx.fillRect(lx - 14, 92, 28, 14);
        ctx.fillRect(lx - 8, 86, 16, 6);
        ctx.fillStyle = p.primaryDark;
        ctx.fillRect(lx - 12, 94, 24, 10);
        ctx.fillStyle = p.accent;
        ctx.fillRect(lx - 10, 94, 8, 4);
        // Glowing bulb
        ctx.fillStyle = lightenHex(p.accent, 0.55);
        ctx.fillRect(lx - 5, 104, 10, 5);
    }

    // 5. Warm wooden cafe counter (top rim right at y = 352)
    ctx.fillStyle = p.ink;
    ctx.fillRect(0, counterY, w, 12);
    ctx.fillStyle = lightenHex(woodLight, 0.16);
    ctx.fillRect(0, counterY + 2, w, 4);
    ctx.fillStyle = woodLight;
    ctx.fillRect(0, counterY + 6, w, 4);

    // Counter front paneling
    ctx.fillStyle = woodMid;
    ctx.fillRect(0, counterY + 12, w, floorY - counterY - 12);
    for (let px = 12; px < w - 12; px += 44) {
        ctx.fillStyle = p.ink;
        ctx.fillRect(px, counterY + 18, 36, 48);
        ctx.fillStyle = woodDark;
        ctx.fillRect(px + 2, counterY + 20, 32, 44);
        ctx.fillStyle = woodLight;
        ctx.fillRect(px + 4, counterY + 22, 28, 2);
    }
    ctx.fillStyle = p.ink;
    ctx.fillRect(0, floorY - 3, w, 4);

    // 6. Cozy wooden floorboards below counter
    const floorLight = mixHex(p.bgFloor, p.bgStageBottom, 0.35);
    const floorDark = darkenHex(p.bgFloor, 0.22);
    fillBayerVerticalBand(ctx, 0, floorY, w, h - floorY, [floorLight, p.bgFloor, floorDark]);

    for (let fy = floorY + 16; fy < h; fy += 20) {
        ctx.fillStyle = hexToRgba(p.ink, 0.42);
        ctx.fillRect(0, fy, w, 1);
        ctx.fillStyle = hexToRgba(p.textLight, 0.06);
        ctx.fillRect(0, fy + 1, w, 1);
        const offset = ((fy / 20) % 2) * 32;
        for (let fx = offset; fx < w; fx += 64) {
            ctx.fillStyle = hexToRgba(p.ink, 0.3);
            ctx.fillRect(fx, fy - 20, 1, 20);
        }
    }

    tex.refresh();
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);
}

/**
 * Half-res (360x640) warm timber order board backdrop with plank seams, grain,
 * corner brass nails, and soft top lantern falloff.
 */
function drawBoardBackground(scene: Scene, key: string, p: ThemePalette, pixelArt: boolean): void {
    const w = 360;
    const h = 640;
    const tex = createCleanCanvas(scene, key, w, h);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;

    const plankTop = mixHex(p.bgStage, p.primary, 0.22);
    const plankMid = p.bgStage;
    const plankBot = darkenHex(p.bgFloor, 0.12);

    fillBayerVerticalBand(ctx, 0, 0, w, h, [plankTop, plankMid, plankBot]);

    // Horizontal timber planks with seam shadows, top highlight, and wood grain
    const plankH = 32;
    for (let py = 0; py < h; py += plankH) {
        ctx.fillStyle = hexToRgba(p.ink, 0.45);
        ctx.fillRect(0, py, w, 2);
        ctx.fillStyle = hexToRgba(p.textLight, 0.08);
        ctx.fillRect(0, py + 2, w, 1);

        // Subtle grain lines & occasional plank joint
        const seed = (py * 19) % 137;
        ctx.fillStyle = hexToRgba(p.ink, 0.14);
        ctx.fillRect(18 + (seed % 80), py + 10, 68, 1);
        ctx.fillRect(140 + (seed % 90), py + 20, 82, 1);
        const jointX = 48 + ((py / plankH) % 3) * 108;
        ctx.fillStyle = hexToRgba(p.ink, 0.32);
        ctx.fillRect(jointX, py + 2, 1, plankH - 2);
    }

    // Soft top lantern light falloff
    drawBayerRadialGlow(ctx, w / 2, 36, 176, 180, p.accent, 0.24);

    // Outer wooden border rails
    const rail = 8;
    const railDark = darkenHex(p.primaryDark, 0.35);
    const railHi = mixHex(p.primary, p.secondary, 0.35);
    ctx.fillStyle = p.ink;
    ctx.fillRect(0, 0, w, rail + 2);
    ctx.fillRect(0, h - rail - 2, w, rail + 2);
    ctx.fillRect(0, 0, rail + 2, h);
    ctx.fillRect(w - rail - 2, 0, rail + 2, h);

    ctx.fillStyle = railDark;
    ctx.fillRect(2, 2, w - 4, rail - 2);
    ctx.fillRect(2, h - rail, w - 4, rail - 2);
    ctx.fillRect(2, 2, rail - 2, h - 4);
    ctx.fillRect(w - rail, 2, rail - 2, h - 4);

    ctx.fillStyle = railHi;
    ctx.fillRect(2, 2, w - 4, 2);
    ctx.fillRect(2, 2, 2, h - 4);

    // 4 Corner brass nails
    const nails: Array<[number, number]> = [
        [14, 14],
        [w - 19, 14],
        [14, h - 19],
        [w - 19, h - 19]
    ];
    for (const [nx, ny] of nails) {
        ctx.fillStyle = p.ink;
        ctx.fillRect(nx, ny, 6, 6);
        ctx.fillStyle = p.accent;
        ctx.fillRect(nx + 1, ny + 1, 4, 4);
        ctx.fillStyle = lightenHex(p.accent, 0.55);
        ctx.fillRect(nx + 1, ny + 1, 2, 1);
    }

    tex.refresh();
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);
}

/**
 * Half-res (360 x Math.round(stageH/2)) biome-aware 16-bit battle stage background.
 * Keeps floor anchored cleanly at bottom ~28%.
 */
function drawBattleBackground(
    scene: Scene,
    key: string,
    stageH: number,
    p: ThemePalette,
    biome: BattleBiome,
    override: { top?: string; bottom?: string; floor?: string },
    pixelArt: boolean
): void {
    const w = 360;
    const h = Math.max(180, Math.round(stageH / 2));
    const floorY = Math.round(h * 0.72);

    const tex = createCleanCanvas(scene, key, w, h);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;

    let skyTop: string;
    let skyMid: string;
    let skyBot: string;
    let floorCol: string;

    if (biome === 'meadow') {
        skyTop = override.top ?? mixHex(p.cardDefend, p.textLight, 0.34);
        skyBot = override.bottom ?? mixHex(p.secondary, p.textLight, 0.5);
        skyMid = mixHex(skyTop, skyBot, 0.52);
        floorCol = override.floor ?? mixHex(p.success, p.cardUtility, 0.45);
    } else if (biome === 'forest') {
        skyTop = override.top ?? darkenHex(mixHex(p.bgStageTop, p.cardUtility, 0.45), 0.36);
        skyBot = override.bottom ?? mixHex(p.cardUtility, p.bgStage, 0.45);
        skyMid = mixHex(skyTop, skyBot, 0.5);
        floorCol = override.floor ?? darkenHex(mixHex(p.cardUtility, p.bgFloor, 0.58), 0.25);
    } else if (biome === 'barren') {
        skyTop = override.top ?? mixHex(p.primary, p.bgStageTop, 0.34);
        skyBot = override.bottom ?? mixHex(p.cardBuff, p.secondary, 0.48);
        skyMid = mixHex(skyTop, skyBot, 0.52);
        floorCol = override.floor ?? mixHex(p.primaryDark, p.secondary, 0.28);
    } else if (biome === 'volcano') {
        skyTop = override.top ?? darkenHex(mixHex(p.bgDark, p.danger, 0.32), 0.34);
        skyBot = override.bottom ?? mixHex(p.danger, p.primaryDark, 0.42);
        skyMid = mixHex(skyTop, skyBot, 0.52);
        floorCol = override.floor ?? darkenHex(mixHex(p.bgDark, p.ink, 0.48), 0.16);
    } else if (biome === 'snow') {
        skyTop = override.top ?? mixHex(p.cardDefend, p.bgStageTop, 0.4);
        skyBot = override.bottom ?? mixHex(p.textLight, p.cardDefend, 0.26);
        skyMid = mixHex(skyTop, skyBot, 0.5);
        floorCol = override.floor ?? mixHex(p.textLight, p.cardDefend, 0.16);
    } else if (biome === 'sea') {
        skyTop = override.top ?? mixHex(p.cardDefend, p.textLight, 0.22);
        skyBot = override.bottom ?? mixHex(p.secondary, p.textLight, 0.48);
        skyMid = mixHex(skyTop, skyBot, 0.5);
        floorCol = override.floor ?? mixHex(p.secondary, p.cardBuff, 0.34);
    } else {
        skyTop = override.top ?? p.bgStageTop;
        skyBot = override.bottom ?? p.bgStageBottom;
        skyMid = mixHex(skyTop, skyBot, 0.5);
        floorCol = override.floor ?? p.bgFloor;
    }

    // 1. Bayer-dithered sky/wall backdrop
    fillBayerVerticalBand(ctx, 0, 0, w, floorY, [skyTop, skyMid, skyBot]);

    // 2. Biome-specific layered silhouettes & atmosphere
    if (biome === 'meadow') {
        // Fluffy pixel clouds
        const drawCloud = (cx: number, cy: number, cw: number) => {
            const shade = mixHex(p.cardDefend, p.textLight, 0.65);
            ctx.fillStyle = shade;
            ctx.fillRect(cx - cw / 2, cy + 5, cw, 6);
            ctx.fillStyle = p.textLight;
            ctx.fillRect(cx - cw / 2 + 2, cy + 1, cw - 4, 7);
            ctx.fillRect(cx - cw / 3, cy - 5, Math.round(cw * 0.65), 8);
            ctx.fillRect(cx - cw / 6, cy - 9, Math.round(cw * 0.36), 6);
        };
        drawCloud(72, 42, 68);
        drawCloud(216, 30, 82);
        drawCloud(312, 58, 56);

        // Far misty hills
        const farHill = mixHex(p.cardUtility, skyBot, 0.45);
        const midHill = p.cardUtility;
        const hillHi = lightenHex(p.success, 0.24);
        for (let x = 0; x < w; x++) {
            const fy = Math.round(floorY - 46 - Math.sin(x * 0.017) * 18 - Math.cos(x * 0.009) * 10);
            ctx.fillStyle = farHill;
            ctx.fillRect(x, fy, 1, floorY - fy);
        }
        // Midground rolling hills with sunlit top rim
        for (let x = 0; x < w; x++) {
            const my = Math.round(floorY - 22 - Math.sin(x * 0.024 + 1.6) * 14 - Math.cos(x * 0.013) * 6);
            ctx.fillStyle = midHill;
            ctx.fillRect(x, my, 1, floorY - my);
            ctx.fillStyle = hillHi;
            ctx.fillRect(x, my, 1, 2);
        }
        // Wooden meadow fence posts
        ctx.fillStyle = p.primaryDark;
        ctx.fillRect(16, floorY - 13, 98, 2);
        ctx.fillRect(16, floorY - 8, 98, 2);
        for (let fx = 20; fx <= 108; fx += 22) {
            ctx.fillStyle = p.ink;
            ctx.fillRect(fx - 1, floorY - 17, 5, 17);
            ctx.fillStyle = mixHex(p.primary, p.secondary, 0.35);
            ctx.fillRect(fx, floorY - 16, 3, 16);
        }
    } else if (biome === 'forest') {
        // Dappled diagonal forest sun shafts
        for (let s = 0; s < 3; s++) {
            const sx = 64 + s * 104;
            for (let y = 0; y < floorY; y++) {
                const beamX = Math.round(sx + y * 0.24);
                const bw = 18 + Math.round((y / floorY) * 14);
                for (let dx = 0; dx < bw; dx++) {
                    if (bayerAt(beamX + dx, y) < 0.22 * (1 - y / (floorY * 1.1))) {
                        ctx.fillStyle = hexToRgba(lightenHex(p.accent, 0.35), 0.42);
                        ctx.fillRect(beamX + dx, y, 1, 1);
                    }
                }
            }
        }
        // Far pines
        const farPine = darkenHex(mixHex(p.cardUtility, skyBot, 0.3), 0.32);
        for (let tx = 10; tx < w; tx += 34) {
            const th = 72 + ((tx * 13) % 36);
            for (let row = 0; row < th; row++) {
                const halfW = Math.max(1, Math.round((row / th) * 18));
                ctx.fillStyle = farPine;
                ctx.fillRect(tx - halfW, floorY - th + row, halfW * 2, 1);
            }
        }
        // Foreground framing tree trunks & overhanging canopy
        const trunkCol = darkenHex(p.bgStage, 0.35);
        const canopyDark = darkenHex(p.cardUtility, 0.45);
        const canopyLit = mixHex(p.cardUtility, p.success, 0.45);
        const trunks = [20, 62, 294, 336];
        for (const tx of trunks) {
            ctx.fillStyle = trunkCol;
            ctx.fillRect(tx - 8, 12, 16, floorY - 12);
            ctx.fillStyle = lightenHex(trunkCol, 0.16);
            ctx.fillRect(tx - 6, 12, 3, floorY - 12);
        }
        for (let cx = 0; cx < w; cx += 28) {
            const cy = 18 + ((cx * 7) % 18);
            ctx.fillStyle = canopyDark;
            ctx.fillRect(cx - 10, 0, 38, cy + 12);
            ctx.fillStyle = canopyLit;
            ctx.fillRect(cx - 4, cy + 4, 24, 5);
        }
        // Glowing forest mushrooms along horizon
        const mushXs = [36, 92, 268, 322];
        for (const mx of mushXs) {
            drawBayerRadialGlow(ctx, mx, floorY - 5, 12, 10, p.accent, 0.32);
            ctx.fillStyle = p.secondary;
            ctx.fillRect(mx - 1, floorY - 5, 3, 5);
            ctx.fillStyle = lightenHex(p.accent, 0.25);
            ctx.fillRect(mx - 4, floorY - 8, 9, 4);
            ctx.fillStyle = p.textLight;
            ctx.fillRect(mx - 2, floorY - 7, 2, 1);
        }
    } else if (biome === 'barren') {
        // Low blazing desert sun + warm Bayer halo
        const sunX = 256;
        const sunY = Math.round(floorY * 0.44);
        drawBayerRadialGlow(ctx, sunX, sunY, 58, 52, p.accent, 0.42);
        for (let dy = -20; dy <= 20; dy++) {
            for (let dx = -20; dx <= 20; dx++) {
                if (Math.hypot(dx, dy) <= 19) {
                    ctx.fillStyle = dy < -4 ? lightenHex(p.accent, 0.55) : p.accent;
                    ctx.fillRect(sunX + dx, sunY + dy, 1, 1);
                }
            }
        }
        // Distant canyon mesas
        const mesaFar = mixHex(p.primaryDark, skyBot, 0.42);
        const mesaMid = darkenHex(p.primaryDark, 0.15);
        const mesaRim = lightenHex(p.primary, 0.25);

        const drawMesa = (x: number, mw: number, mh: number, col: string, rim: string) => {
            ctx.fillStyle = col;
            ctx.fillRect(x + 8, floorY - mh, mw - 16, mh);
            ctx.fillRect(x + 3, floorY - mh + 10, mw - 6, mh - 10);
            ctx.fillRect(x, floorY - mh + 22, mw, mh - 22);
            ctx.fillStyle = rim;
            ctx.fillRect(x + 8, floorY - mh, mw - 16, 2);
            ctx.fillRect(x + 3, floorY - mh + 10, 5, 2);
        };
        drawMesa(14, 110, 62, mesaFar, lightenHex(mesaFar, 0.18));
        drawMesa(224, 126, 72, mesaFar, lightenHex(mesaFar, 0.18));
        drawMesa(118, 92, 38, mesaMid, mesaRim);
        drawMesa(282, 74, 46, mesaMid, mesaRim);
    } else if (biome === 'volcano') {
        // Rising ash clouds
        const smokeCol = darkenHex(p.bgDark, 0.1);
        for (let i = 0; i < 6; i++) {
            const sx = 150 + i * 16;
            const sy = 26 + ((i * 19) % 34);
            ctx.fillStyle = hexToRgba(smokeCol, 0.65);
            ctx.fillRect(sx - 18, sy, 36, 14);
            ctx.fillRect(sx - 12, sy - 6, 24, 8);
        }
        // Central volcanic caldera with glowing magma rim
        const calderaCol = darkenHex(p.bgDark, 0.35);
        const magmaGlow = p.primary;
        drawBayerRadialGlow(ctx, 180, floorY - 76, 68, 44, p.danger, 0.45);
        for (let row = 0; row < 84; row++) {
            const halfW = 24 + Math.round(row * 1.15);
            ctx.fillStyle = calderaCol;
            ctx.fillRect(180 - halfW, floorY - 84 + row, halfW * 2, 1);
        }
        // Glowing magma lip & lava rivers down slopes
        ctx.fillStyle = p.accent;
        ctx.fillRect(158, floorY - 84, 44, 3);
        ctx.fillStyle = magmaGlow;
        for (let row = 0; row < 82; row++) {
            const lx = 174 + Math.round(Math.sin(row * 0.15) * 6 + row * 0.25);
            ctx.fillRect(lx, floorY - 82 + row, 4, 1);
            if (row % 2 === 0) {
                ctx.fillStyle = p.accent;
                ctx.fillRect(lx + 1, floorY - 82 + row, 2, 1);
                ctx.fillStyle = magmaGlow;
            }
        }
        // Basalt crags left & right
        const cragCol = darkenHex(p.ink, 0.1);
        for (let x = 0; x < 92; x++) {
            const ch = Math.max(0, 56 - Math.round(x * 0.62) + ((x % 9) < 4 ? 4 : 0));
            ctx.fillStyle = cragCol;
            ctx.fillRect(x, floorY - ch, 1, ch);
        }
        for (let x = 0; x < 92; x++) {
            const ch = Math.max(0, 56 - Math.round(x * 0.62) + ((x % 7) < 3 ? 3 : 0));
            ctx.fillStyle = cragCol;
            ctx.fillRect(w - 1 - x, floorY - ch, 1, ch);
        }
    } else if (biome === 'snow') {
        // Aurora ribbon
        const auroraCol = mixHex(p.cardUtility, p.textLight, 0.45);
        for (let x = 16; x < w - 16; x++) {
            const ay = Math.round(32 + Math.sin(x * 0.03) * 10);
            for (let dy = 0; dy < 14; dy++) {
                if (bayerAt(x, ay + dy) < (1 - dy / 14) * 0.45) {
                    ctx.fillStyle = hexToRgba(auroraCol, 0.65);
                    ctx.fillRect(x, ay + dy, 1, 1);
                }
            }
        }
        // Snow-capped peaks
        const peaks: Array<[number, number, number]> = [
            [70, 88, 92],
            [188, 108, 118],
            [300, 84, 90]
        ];
        const rockSh = mixHex(p.cardDefend, p.bgStageTop, 0.55);
        for (const [px, pw, ph] of peaks) {
            for (let row = 0; row < ph; row++) {
                const span = Math.max(1, Math.round((row / ph) * pw));
                ctx.fillStyle = row < ph * 0.34 ? p.textLight : rockSh;
                ctx.fillRect(px - span, floorY - ph + row, span, 1);
                ctx.fillStyle = row < ph * 0.34 ? mixHex(p.textLight, p.cardDefend, 0.22) : darkenHex(rockSh, 0.2);
                ctx.fillRect(px, floorY - ph + row, span, 1);
            }
        }
    } else if (biome === 'sea') {
        // Ocean horizon band with shimmering wave sparkles
        const seaY = floorY - 36;
        const seaTop = p.cardDefend;
        const seaBot = lightenHex(p.cardDefend, 0.25);
        fillBayerVerticalBand(ctx, 0, seaY, w, 36, [seaTop, seaBot]);
        ctx.fillStyle = p.textLight;
        for (let wy = seaY + 5; wy < floorY - 4; wy += 7) {
            for (let wx = (wy * 13) % 30; wx < w; wx += 34) {
                ctx.fillRect(wx, wy, 10, 1);
            }
        }
        // Distant island silhouette
        ctx.fillStyle = darkenHex(p.cardUtility, 0.25);
        for (let x = 220; x < 312; x++) {
            const ih = Math.round(Math.sin(((x - 220) / 92) * Math.PI) * 20);
            ctx.fillRect(x, seaY - ih, 1, ih);
        }
    } else {
        // Default cozy cafe arena: tiled backsplash, wooden shelves, warm hanging lanterns
        const tileLine = hexToRgba(p.ink, 0.22);
        const tileHi = hexToRgba(p.textLight, 0.06);
        for (let ty = 48; ty < floorY; ty += 16) {
            ctx.fillStyle = tileLine;
            ctx.fillRect(0, ty, w, 1);
            ctx.fillStyle = tileHi;
            ctx.fillRect(0, ty + 1, w, 1);
            const off = ((ty / 16) % 2) * 14;
            for (let tx = off; tx < w; tx += 28) {
                ctx.fillStyle = tileLine;
                ctx.fillRect(tx, ty, 1, 16);
            }
        }

        // Back-wall shelves with cups/bottles
        const shelfY = Math.round(floorY * 0.56);
        ctx.fillStyle = p.ink;
        ctx.fillRect(28, shelfY, w - 56, 7);
        ctx.fillStyle = mixHex(p.bgStageBottom, p.primary, 0.35);
        ctx.fillRect(30, shelfY + 1, w - 60, 3);
        const cupCols = [p.textLight, p.primary, p.cardUtility, p.accent, p.secondary, p.cardAttack];
        for (let i = 0; i < 8; i++) {
            const cx = 42 + i * 36;
            const ch = 10 + (i % 3) * 3;
            ctx.fillStyle = p.ink;
            ctx.fillRect(cx - 1, shelfY - ch - 1, 12, ch + 1);
            ctx.fillStyle = cupCols[i % cupCols.length];
            ctx.fillRect(cx, shelfY - ch, 10, ch);
        }

        // Hanging warm cafe lanterns
        for (const lx of [76, 180, 284]) {
            drawBayerRadialGlow(ctx, lx, 34, 46, 36, p.accent, 0.3);
            ctx.fillStyle = p.ink;
            ctx.fillRect(lx - 1, 0, 2, 22);
            ctx.fillRect(lx - 8, 22, 16, 10);
            ctx.fillStyle = p.accent;
            ctx.fillRect(lx - 6, 24, 12, 6);
            ctx.fillStyle = lightenHex(p.accent, 0.55);
            ctx.fillRect(lx - 3, 28, 6, 4);
        }
    }

    // 3. Floor (bottom ~28%) with biome-specific surface texture
    const floorDark = darkenHex(floorCol, 0.2);
    const floorLight = lightenHex(floorCol, 0.14);
    fillBayerVerticalBand(ctx, 0, floorY, w, h - floorY, [floorLight, floorCol, floorDark]);

    if (biome === 'meadow') {
        // Sunlit grass tufts & wildflowers
        for (let gx = 10; gx < w - 8; gx += 22) {
            const gy = floorY + 8 + ((gx * 7) % Math.max(12, h - floorY - 14));
            ctx.fillStyle = darkenHex(floorCol, 0.25);
            ctx.fillRect(gx, gy, 5, 2);
            ctx.fillStyle = lightenHex(floorCol, 0.26);
            ctx.fillRect(gx + 1, gy - 2, 1, 3);
            ctx.fillRect(gx + 3, gy - 1, 1, 2);
            if (gx % 44 === 10) {
                ctx.fillStyle = gx % 88 === 10 ? p.accent : p.textLight;
                ctx.fillRect(gx + 2, gy - 3, 2, 2);
            }
        }
    } else if (biome === 'forest') {
        // Moss patches & stone pebbles
        for (let fx = 14; fx < w - 14; fx += 34) {
            const fy = floorY + 10 + ((fx * 11) % Math.max(12, h - floorY - 16));
            ctx.fillStyle = mixHex(p.success, floorCol, 0.45);
            ctx.fillRect(fx, fy, 12, 3);
            ctx.fillStyle = darkenHex(floorCol, 0.35);
            ctx.fillRect(fx + 16, fy + 4, 6, 3);
        }
    } else if (biome === 'barren') {
        // Cracked arid earth fissures & pebbles
        ctx.fillStyle = darkenHex(floorCol, 0.36);
        for (let cx = 24; cx < w - 24; cx += 48) {
            const cy = floorY + 10 + ((cx * 5) % Math.max(10, h - floorY - 22));
            ctx.fillRect(cx, cy, 18, 1);
            ctx.fillRect(cx + 14, cy + 1, 10, 1);
            ctx.fillRect(cx + 8, cy + 1, 1, 8);
        }
    } else if (biome === 'volcano') {
        // Glowing lava fissures splitting dark volcanic stone
        for (let i = 0; i < 3; i++) {
            const startX = 48 + i * 112;
            for (let stepY = 4; stepY < h - floorY - 4; stepY++) {
                const fx = startX + Math.round(Math.sin(stepY * 0.22 + i) * 14);
                ctx.fillStyle = p.danger;
                ctx.fillRect(fx - 2, floorY + stepY, 6, 1);
                ctx.fillStyle = p.primary;
                ctx.fillRect(fx - 1, floorY + stepY, 4, 1);
                ctx.fillStyle = p.accent;
                ctx.fillRect(fx, floorY + stepY, 2, 1);
            }
        }
    } else if (biome === 'snow') {
        // Snow drift shadow contours
        ctx.fillStyle = mixHex(p.cardDefend, floorCol, 0.62);
        for (let sy = floorY + 10; sy < h - 8; sy += 16) {
            ctx.fillRect(16 + ((sy * 7) % 40), sy, 90, 2);
            ctx.fillRect(190 + ((sy * 3) % 40), sy + 5, 84, 2);
        }
    } else if (biome === 'sea') {
        // Foaming tide line & seashells
        ctx.fillStyle = p.textLight;
        for (let x = 0; x < w; x += 12) {
            ctx.fillRect(x, floorY + 2 + ((x / 12) % 2), 9, 2);
        }
    } else {
        // Cafe checkered pixel floor
        const tileSize = 16;
        const checkerHi = hexToRgba(p.textLight, 0.08);
        for (let ty = floorY; ty < h; ty += tileSize) {
            for (let tx = 0; tx < w; tx += tileSize) {
                if (((tx / tileSize + (ty - floorY) / tileSize) | 0) % 2 === 0) {
                    ctx.fillStyle = checkerHi;
                    ctx.fillRect(tx, ty, tileSize, tileSize);
                }
            }
        }
    }

    // Crisp horizon ink divider line
    ctx.fillStyle = p.ink;
    ctx.fillRect(0, floorY, w, 3);
    ctx.fillStyle = hexToRgba(p.textLight, 0.16);
    ctx.fillRect(0, floorY + 3, w, 1);

    tex.refresh();
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);
}

/** True when a texture was drawn by the fallback generator instead of loaded from a file. */
export function isGeneratedTexture(scene: Scene, key: string): boolean {
    return ((scene.registry.get(GENERATED_REGISTRY_KEY) as string[] | undefined) ?? []).includes(key);
}

/**
 * Rebuilds procedural fallback textures immediately inside any active scene when palette
 * colors or new custom keys are edited live, preserving any real external loaded textures.
 */
export function rebuildProceduralFallbacksInPlace(scene: Scene, config: GameConfig): void {
    const generatedList = (scene.registry.get(GENERATED_REGISTRY_KEY) as string[] | undefined) ?? [];
    const generatedSet = new Set(generatedList);
    const loadedExternalKeys = new Set<string>();

    for (const existingKey of scene.textures.getTextureKeys()) {
        if (
            !generatedSet.has(existingKey) &&
            existingKey !== '__DEFAULT' &&
            existingKey !== '__MISSING' &&
            !existingKey.startsWith('fx_')
        ) {
            loadedExternalKeys.add(existingKey);
        }
    }

    clearGeneratedFallbackTextures(scene);
    ensureProceduralFallbacks(scene, config, loadedExternalKeys);
}

/**
 * Generates crisp 16-bit procedural pixel-art fallbacks for every missing image, icon,
 * animated unit strip, portal, card sheet, background, and 9-slice UI component defined in GameConfig.
 */
export function ensureProceduralFallbacks(scene: Scene, config: GameConfig, loadedKeys: Set<string>): void {
    const p = config.theme.palette;
    const pixelArt = config.render.pixelArt;
    const customSprites = config.assets.pixelFallbacks?.sprites ?? {};
    const paletteMap = resolvePaletteMap(p, config.assets.pixelFallbacks?.customPalette);

    // 0. Always-available palette-independent white 16-bit FX textures
    ensureFxTextures(scene);

    // 1. Upgraded 16-bit 9-slice UI component textures
    const comps = config.ui.components;
    const ensureNineSlice = (
        texKey: string,
        margins: NineSliceMargins,
        fill: string,
        isButton: boolean,
        serrated = false
    ) => {
        if (!texKey || loadedKeys.has(texKey)) return;
        drawNineSliceBoxTexture(scene, texKey, margins, fill, p.ink, {
            isButton,
            serratedEdge: serrated,
            accentColor: p.accent,
            pixelArt
        });
    };

    const endTurnUsesColorTint =
        Boolean(comps.endTurnButton.readyBgTint) ||
        comps.endTurnButton.states.idleTint.trim().toUpperCase() !== '#FFFFFF';
    const endTurnFill = endTurnUsesColorTint ? mixHex('#FFFFFF', p.panelBg, 0.14) : p.primary;

    // Drawn buttons must stay readable with whatever label colour the config picked for its own art
    const fillFor = (textColor: string) =>
        [p.panelBg, p.bgStageBottom, p.bgDark, p.receiptBg].find(
            (fill) => getContrastRatio(hexToNumber(fill), hexToNumber(textColor)) >= 4.5
        ) ?? p.panelBg;

    ensureNineSlice(comps.primaryButton.textureKey, comps.primaryButton.nineSlice, p.primary, true);
    ensureNineSlice(comps.secondaryButton.textureKey, comps.secondaryButton.nineSlice, fillFor(comps.secondaryButton.textColor), true);
    ensureNineSlice(comps.endTurnButton.textureKey, comps.endTurnButton.nineSlice, endTurnFill, true);
    ensureNineSlice(comps.hudButton.textureKey, comps.hudButton.nineSlice, fillFor(comps.hudButton.textColor), true);
    ensureNineSlice(comps.panel.textureKey, comps.panel.nineSlice, p.panelBg, false);
    ensureNineSlice(comps.cardFrame.textureKey, comps.cardFrame.nineSlice, p.panelBg, false);
    ensureNineSlice(comps.receiptPaper.textureKey, comps.receiptPaper.nineSlice, p.receiptBg, false, true);

    // 2. Card Sheet fallback
    const cardSheet = comps.cardSheet;
    if (cardSheet.enabled && cardSheet.textureKey && !loadedKeys.has(cardSheet.textureKey)) {
        drawCardSheetFallback(scene, cardSheet, p, pixelArt);
    }

    // 3. Swirling Portal fallback
    const titleCfg = config.ui.layout.title;
    if (titleCfg.portalSheetKey && !loadedKeys.has(titleCfg.portalSheetKey)) {
        drawPortalSheetFallback(
            scene,
            titleCfg.portalSheetKey,
            titleCfg.portalFrameWidth,
            titleCfg.portalFrameHeight,
            titleCfg.portalFrameCount,
            titleCfg.portalGlowColor || p.accent,
            p,
            pixelArt
        );
    }

    // 4. Rich 16-bit Backgrounds & Brand Logo
    const h = config.render.logicalHeight;
    const battleStageH = Math.round(h * config.ui.layout.battle.stageHeightRatio);

    if (!loadedKeys.has('bg_title')) {
        drawTitleBackground(scene, 'bg_title', p, pixelArt);
    }
    if (!loadedKeys.has('bg_board')) {
        drawBoardBackground(scene, 'bg_board', p, pixelArt);
    }
    if (!loadedKeys.has('bg_battle')) {
        drawBattleBackground(scene, 'bg_battle', battleStageH, p, 'cafe', {}, pixelArt);
    }
    if (!loadedKeys.has('brand_logo')) {
        drawBrandLogoFallback(scene, 'brand_logo', config);
    }

    const battleBgKeys = new Set<string>();
    for (const k of Object.keys(config.assets.images)) {
        if (k.startsWith('bg_battle_')) battleBgKeys.add(k);
    }
    for (const t of config.tasks) {
        if (t.stageOverride?.bgKey) battleBgKeys.add(t.stageOverride.bgKey);
    }
    for (const bgKey of battleBgKeys) {
        if (bgKey === 'bg_battle' || loadedKeys.has(bgKey)) continue;
        const overrideTask = config.tasks.find((t) => t.stageOverride?.bgKey === bgKey);
        const st = overrideTask?.stageOverride;
        const biome = detectBattleBiome(bgKey, st?.ambientFx);
        drawBattleBackground(
            scene,
            bgKey,
            battleStageH,
            p,
            biome,
            {
                top: st?.bgStageTop,
                bottom: st?.bgStageBottom,
                floor: st?.bgFloor
            },
            pixelArt
        );
    }

    // Helper to resolve matrix + colorMap for any sprite key
    const resolveMatrixForKey = (key: string): { matrix: string[]; colorMap: Record<string, string | null> } => {
        const customMatrix = customSprites[key];
        if (customMatrix && customMatrix.length > 0) {
            return { matrix: customMatrix, colorMap: paletteMap };
        }
        const builtinMatrix = BUILTIN_PIXEL_SPRITES[key];
        if (builtinMatrix) {
            return { matrix: builtinMatrix, colorMap: paletteMap };
        }
        return generateDeterministicMatrix(key, p);
    };

    // 5. Animated 10-frame 64x64 strips for Hero & Enemies not externally loaded
    const animatedUnitKeys = new Set<string>([
        config.hero.spriteKey,
        ...config.enemies.map((e) => e.spriteKey)
    ]);

    for (const unitKey of animatedUnitKeys) {
        if (!unitKey || loadedKeys.has(unitKey)) continue;
        const { matrix, colorMap } = resolveMatrixForKey(unitKey);
        drawAnimatedUnitStripTexture(
            scene,
            unitKey,
            matrix,
            colorMap,
            p.ink,
            p.accent,
            unitKey === config.hero.spriteKey,
            pixelArt
        );
    }

    // 6. Warm framed Hero Bust Portrait fallback (not a random deterministic creature)
    const portraitKey = config.hero.portraitKey;
    if (portraitKey && portraitKey !== config.hero.spriteKey && !loadedKeys.has(portraitKey)) {
        const heroResolved = resolveMatrixForKey(config.hero.spriteKey);
        drawHeroPortraitFallback(scene, portraitKey, heroResolved.matrix, heroResolved.colorMap, p, pixelArt);
    }

    // 7. Remaining icons, menu items, and custom sprites with EPX/Scale2x + 16-bit shading
    const spriteKeys = new Set<string>([
        ...Object.keys(config.assets.images),
        ...(titleCfg.mascot.spriteKeyOverride ? [titleCfg.mascot.spriteKeyOverride] : []),
        ...config.tasks.map((t) => t.menuIconKey),
        ...config.cards.map((c) => c.iconKey),
        ...Object.values(config.ui.icons),
        ...config.enemies.flatMap((e) => e.intentLoop.map((i) => i.iconKey))
    ]);

    const skipKeys = new Set<string>([
        'brand_logo',
        'bg_title',
        'bg_board',
        'bg_battle',
        ...battleBgKeys,
        ...animatedUnitKeys,
        ...(portraitKey ? [portraitKey] : []),
        comps.primaryButton.textureKey,
        comps.secondaryButton.textureKey,
        comps.endTurnButton.textureKey,
        comps.hudButton.textureKey,
        comps.panel.textureKey,
        comps.cardFrame.textureKey,
        comps.receiptPaper.textureKey,
        ...(cardSheet.enabled && cardSheet.textureKey ? [cardSheet.textureKey] : []),
        ...(titleCfg.portalSheetKey ? [titleCfg.portalSheetKey] : [])
    ]);

    for (const key of spriteKeys) {
        if (!key || skipKeys.has(key) || loadedKeys.has(key)) {
            continue;
        }
        const { matrix, colorMap } = resolveMatrixForKey(key);
        drawShadedStaticSpriteTexture(scene, key, matrix, colorMap, p.ink, pixelArt);
    }
}
