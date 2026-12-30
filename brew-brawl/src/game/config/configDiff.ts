import type { GameConfig } from '../types/config';

const differs = (a: unknown, b: unknown): boolean => JSON.stringify(a) !== JSON.stringify(b);

/** Files have to be fetched again before the new config can be shown. */
export function needsNewFiles(prev: GameConfig, next: GameConfig): boolean {
    const a = prev.ui.layout.title;
    const b = next.ui.layout.title;
    return (
        differs(prev.assets.images, next.assets.images) ||
        differs(prev.assets.spritesheets, next.assets.spritesheets) ||
        differs(prev.assets.audio, next.assets.audio) ||
        differs(prev.ui.components.cardSheet, next.ui.components.cardSheet) ||
        a.portalSheetKey !== b.portalSheetKey ||
        a.portalFrameWidth !== b.portalFrameWidth ||
        a.portalFrameHeight !== b.portalFrameHeight ||
        a.portalFrameCount !== b.portalFrameCount ||
        prev.theme.typography.fontUrl !== next.theme.typography.fontUrl ||
        prev.theme.typography.bodyFontUrl !== next.theme.typography.bodyFontUrl
    );
}

/** The drawn stand-ins look different under the new config. */
export function needsRedraw(prev: GameConfig, next: GameConfig): boolean {
    return (
        differs(prev.theme.palette, next.theme.palette) ||
        differs(prev.assets.pixelFallbacks, next.assets.pixelFallbacks) ||
        prev.render.pixelArt !== next.render.pixelArt
    );
}

/** Every picture the config refers to, so missing ones can be drawn. */
export function requiredTextureKeys(config: GameConfig): string[] {
    const { components: comps, icons, layout } = config.ui;
    return [
        config.hero.spriteKey,
        config.hero.portraitKey,
        layout.title.mascot.spriteKeyOverride,
        layout.title.portalSheetKey,
        comps.primaryButton.textureKey,
        comps.secondaryButton.textureKey,
        comps.endTurnButton.textureKey,
        comps.hudButton.textureKey,
        comps.panel.textureKey,
        comps.cardFrame.textureKey,
        comps.receiptPaper.textureKey,
        ...config.enemies.flatMap((e) => [e.spriteKey, ...e.intentLoop.map((i) => i.iconKey)]),
        ...config.cards.map((c) => c.iconKey),
        ...config.tasks.flatMap((t) => [t.menuIconKey, t.stageOverride?.bgKey]),
        ...Object.values(icons)
    ].filter((key): key is string => Boolean(key));
}
