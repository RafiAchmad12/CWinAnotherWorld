import { Scene, Textures } from 'phaser';
import type { GameConfig } from '../types/config';
import {
    BUILTIN_PIXEL_SPRITES,
    generateDeterministicMatrix,
    resolvePaletteMap
} from './PixelSpriteLibrary';

const GENERATED_REGISTRY_KEY = '__generatedTextureKeys';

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

export function clearGeneratedFallbackTextures(scene: Scene): void {
    const keys = (scene.registry.get(GENERATED_REGISTRY_KEY) as string[] | undefined) ?? [];
    for (const key of keys) {
        if (scene.textures.exists(key)) {
            scene.textures.remove(key);
        }
    }
    scene.registry.set(GENERATED_REGISTRY_KEY, []);
}

function drawMatrixTexture(
    scene: Scene,
    key: string,
    matrix: string[],
    colorMap: Record<string, string | null>,
    pixelScale: number,
    pixelArt: boolean
): void {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 12;
    const width = cols * pixelScale;
    const height = rows * pixelScale;

    const tex = createCleanCanvas(scene, key, width, height);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, width, height);

    for (let y = 0; y < rows; y++) {
        const row = matrix[y];
        for (let x = 0; x < cols; x++) {
            const ch = row[x];
            const color = colorMap[ch];
            if (color) {
                ctx.fillStyle = color;
                ctx.fillRect(x * pixelScale, y * pixelScale, pixelScale, pixelScale);
            }
        }
    }

    tex.refresh();
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);
}

function drawNineSliceBoxTexture(
    scene: Scene,
    key: string,
    size: number,
    fillColor: string,
    borderColor: string,
    highlightColor: string | null,
    bottomShadowColor: string | null,
    serratedEdge: boolean,
    pixelArt: boolean
): void {
    const tex = createCleanCanvas(scene, key, size, size);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, size, size);

    const b = 4; // chunky 4px pixel border

    // Outer border
    ctx.fillStyle = borderColor;
    ctx.fillRect(2, 0, size - 4, size);
    ctx.fillRect(0, 2, size, size - 4);

    // Interior fill
    ctx.fillStyle = fillColor;
    ctx.fillRect(b, b, size - b * 2, size - b * 2);

    // Top highlight strip
    if (highlightColor) {
        ctx.fillStyle = highlightColor;
        ctx.fillRect(b, b, size - b * 2, 4);
    }

    // Bottom lip shadow inside frame
    if (bottomShadowColor) {
        ctx.fillStyle = bottomShadowColor;
        ctx.fillRect(b, size - b - 5, size - b * 2, 5);
    }

    // Serrated receipt notches on top & bottom edges
    if (serratedEdge) {
        ctx.fillStyle = borderColor;
        for (let x = 6; x < size - 6; x += 6) {
            ctx.fillRect(x, b, 3, 2);
            ctx.fillRect(x, size - b - 2, 3, 2);
        }
    }

    tex.refresh();
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);
}

function drawGradientBackground(
    scene: Scene,
    key: string,
    width: number,
    height: number,
    topColor: string,
    bottomColor: string,
    floorColor: string,
    inkColor: string,
    accentColor: string,
    variant: 'title' | 'board' | 'battle',
    pixelArt: boolean
): void {
    const tex = createCleanCanvas(scene, key, width, height);
    if (!tex) return;

    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (variant === 'title') {
        // Subtle fantasy cafe archway columns & warm window glow
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, 0, 56, height);
        ctx.fillRect(width - 56, 0, 56, height);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        for (let y = 80; y < height - 180; y += 96) {
            ctx.fillRect(96, y, width - 192, 8);
        }
        ctx.fillStyle = floorColor;
        ctx.fillRect(0, height - 180, width, 180);
        ctx.fillStyle = inkColor;
        ctx.fillRect(0, height - 180, width, 6);
    } else if (variant === 'board') {
        // Cozy wooden board plank pattern
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        for (let y = 0; y < height; y += 64) {
            ctx.fillRect(0, y, width, 4);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        for (let y = 32; y < height; y += 64) {
            ctx.fillRect(24, y, width - 48, 2);
        }
    } else {
        // Battle stage backdrop + counter silhouette + checkered pixel floor
        const floorY = Math.round(height * 0.72);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(54, 48, 128, floorY - 72);
        ctx.fillRect(width - 182, 48, 128, floorY - 72);

        // Counter/shelf line
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(40, Math.round(floorY * 0.48), width - 80, 10);

        // Warm accent lanterns
        ctx.fillStyle = accentColor;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(102, 24, 32, 32);
        ctx.fillRect(width - 134, 24, 32, 32);
        ctx.globalAlpha = 1;

        // Floor
        ctx.fillStyle = floorColor;
        ctx.fillRect(0, floorY, width, height - floorY);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        const tileSize = 32;
        for (let ty = floorY; ty < height; ty += tileSize) {
            for (let tx = 0; tx < width; tx += tileSize) {
                if (((tx / tileSize + (ty - floorY) / tileSize) | 0) % 2 === 0) {
                    ctx.fillRect(tx, ty, tileSize, tileSize);
                }
            }
        }
        ctx.fillStyle = inkColor;
        ctx.fillRect(0, floorY, width, 6);
    }

    tex.refresh();
    if (pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);
}

function drawBrandLogoFallback(scene: Scene, key: string, config: GameConfig): void {
    const w = 120;
    const h = 48;
    const tex = createCleanCanvas(scene, key, w, h);
    if (!tex) return;

    const ctx = tex.getContext();
    const p = config.theme.palette;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = p.ink;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = p.accent;
    ctx.fillRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = p.primary;
    ctx.fillRect(8, 8, w - 16, h - 16);
    tex.refresh();
    if (config.render.pixelArt) {
        tex.setFilter(Textures.FilterMode.NEAREST);
    }
    trackGeneratedKey(scene, key);
}

function drawParticleTexture(scene: Scene): void {
    const key = 'fx_pixel_particle';
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, 8, 8);
    if (!tex) return;
    const ctx = tex.getContext();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(1, 1, 6, 6);
    tex.refresh();
    tex.setFilter(Textures.FilterMode.NEAREST);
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
        if (!generatedSet.has(existingKey) && existingKey !== '__DEFAULT' && existingKey !== '__MISSING') {
            loadedExternalKeys.add(existingKey);
        }
    }

    clearGeneratedFallbackTextures(scene);
    ensureProceduralFallbacks(scene, config, loadedExternalKeys);
}

/**
 * Generates crisp procedural pixel-art fallbacks for every missing image, icon,
 * background, and 9-slice UI component defined in the active GameConfig.
 */
export function ensureProceduralFallbacks(scene: Scene, config: GameConfig, loadedKeys: Set<string>): void {
    const p = config.theme.palette;
    const pixelArt = config.render.pixelArt;
    const customSprites = config.assets.pixelFallbacks?.sprites ?? {};
    const paletteMap = resolvePaletteMap(p, config.assets.pixelFallbacks?.customPalette);

    drawParticleTexture(scene);

    // 1. Ensure 9-slice UI component textures
    const comps = config.ui.components;
    const ensureNineSlice = (
        texKey: string,
        size: number,
        fill: string,
        border: string,
        hi: string | null,
        sh: string | null,
        serrated = false
    ) => {
        if (loadedKeys.has(texKey)) return;
        drawNineSliceBoxTexture(scene, texKey, size, fill, border, hi, sh, serrated, pixelArt);
    };

    ensureNineSlice(comps.primaryButton.textureKey, 48, p.primary, p.ink, 'rgba(255,255,255,0.28)', 'rgba(0,0,0,0.22)');
    ensureNineSlice(comps.secondaryButton.textureKey, 48, p.panelBg, p.ink, 'rgba(255,255,255,0.4)', 'rgba(0,0,0,0.12)');
    ensureNineSlice(comps.endTurnButton.textureKey, 44, p.primary, p.ink, 'rgba(255,255,255,0.25)', 'rgba(0,0,0,0.22)');
    ensureNineSlice(comps.hudButton.textureKey, 36, p.panelBg, p.ink, 'rgba(255,255,255,0.45)', 'rgba(0,0,0,0.12)');
    ensureNineSlice(comps.panel.textureKey, 56, p.panelBg, p.ink, null, 'rgba(0,0,0,0.08)');
    ensureNineSlice(comps.cardFrame.textureKey, 40, p.panelBg, p.ink, null, 'rgba(0,0,0,0.12)');
    ensureNineSlice(comps.receiptPaper.textureKey, 52, p.receiptBg, p.ink, null, null, true);

    // 2. Ensure backgrounds & logo
    const w = config.render.logicalWidth;
    const h = config.render.logicalHeight;
    if (!loadedKeys.has('bg_title')) {
        drawGradientBackground(
            scene,
            'bg_title',
            w,
            h,
            p.bgStageTop,
            p.bgStageBottom,
            p.secondary,
            p.ink,
            p.accent,
            'title',
            pixelArt
        );
    }
    if (!loadedKeys.has('bg_board')) {
        drawGradientBackground(
            scene,
            'bg_board',
            w,
            h,
            p.bgStage,
            p.primaryDark,
            p.bgFloor,
            p.ink,
            p.accent,
            'board',
            pixelArt
        );
    }
    if (!loadedKeys.has('bg_battle')) {
        drawGradientBackground(
            scene,
            'bg_battle',
            w,
            Math.round(h * config.ui.layout.battle.stageHeightRatio),
            p.bgStageTop,
            p.bgStageBottom,
            p.bgFloor,
            p.ink,
            p.accent,
            'battle',
            pixelArt
        );
    }
    if (!loadedKeys.has('brand_logo')) {
        drawBrandLogoFallback(scene, 'brand_logo', config);
    }

    // 3. Ensure battle biome backgrounds & collect sprite/icon keys
    const battleStageH = Math.round(h * config.ui.layout.battle.stageHeightRatio);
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
        drawGradientBackground(
            scene,
            bgKey,
            w,
            battleStageH,
            st?.bgStageTop ?? p.bgStageTop,
            st?.bgStageBottom ?? p.bgStageBottom,
            st?.bgFloor ?? p.bgFloor,
            p.ink,
            p.accent,
            'battle',
            pixelArt
        );
    }

    const spriteKeys = new Set<string>([
        ...Object.keys(config.assets.images),
        config.hero.spriteKey,
        ...(config.hero.portraitKey ? [config.hero.portraitKey] : []),
        ...(config.ui.layout.title.mascot.spriteKeyOverride
            ? [config.ui.layout.title.mascot.spriteKeyOverride]
            : []),
        ...config.enemies.map((e) => e.spriteKey),
        ...config.tasks.map((t) => t.menuIconKey),
        ...config.cards.map((c) => c.iconKey),
        ...Object.values(config.ui.icons),
        ...config.enemies.flatMap((e) => e.intentLoop.map((i) => i.iconKey))
    ]);

    const skipBgAndUi = new Set<string>([
        'brand_logo',
        'bg_title',
        'bg_board',
        'bg_battle',
        ...battleBgKeys,
        comps.primaryButton.textureKey,
        comps.secondaryButton.textureKey,
        comps.endTurnButton.textureKey,
        comps.hudButton.textureKey,
        comps.panel.textureKey,
        comps.cardFrame.textureKey,
        comps.receiptPaper.textureKey
    ]);

    for (const key of spriteKeys) {
        if (!key || skipBgAndUi.has(key) || loadedKeys.has(key)) {
            continue;
        }
        // Check custom JSON pixelFallbacks first, then built-in pixel matrix, else deterministic generator
        const customMatrix = customSprites[key];
        const builtinMatrix = BUILTIN_PIXEL_SPRITES[key];
        if (customMatrix && customMatrix.length > 0) {
            drawMatrixTexture(scene, key, customMatrix, paletteMap, 8, pixelArt);
        } else if (builtinMatrix) {
            drawMatrixTexture(scene, key, builtinMatrix, paletteMap, 8, pixelArt);
        } else {
            const generated = generateDeterministicMatrix(key, p);
            drawMatrixTexture(scene, key, generated.matrix, generated.colorMap, 8, pixelArt);
        }
    }
}
