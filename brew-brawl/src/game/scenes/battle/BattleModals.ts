import type { GameObjects, Scene } from 'phaser';
import { hexToNumber } from '../../config/ConfigLoader';
import { createNineSliceButton, createPanel, onTap, resolveBodyFontFamily, resolveFontFamily } from '../../graphics/ThemedUI';
import { AudioManager } from '../../systems/AudioManager';
import { GameStore } from '../../systems/GameStore';
import type { CardInstance } from '../../types/game';

export interface BattleModal {
    /** Removes the window and its key handling. Safe to call twice. */
    close(): void;
}

/** Dimmed layer over the whole screen that owns the keyboard until it is closed. */
function openLayer(
    scene: Scene,
    depth: number,
    dimAlpha: number,
    onKey: (ev: KeyboardEvent) => void
): BattleModal & { overlay: GameObjects.Container; dim: GameObjects.Rectangle; w: number; h: number } {
    const config = GameStore.getConfig();
    const w = scene.scale.width || config.render.logicalWidth;
    const h = scene.scale.height || config.render.logicalHeight;
    const overlay = scene.add.container(0, 0).setDepth(depth);
    const dim = scene.add
        .rectangle(w / 2, h / 2, w, h, hexToNumber(config.theme.palette.bgDark), dimAlpha)
        .setInteractive();
    overlay.add(dim);

    const releaseKeys = () => {
        scene.input.keyboard?.off('keydown', onKey);
        scene.events.off('shutdown', releaseKeys);
    };
    scene.input.keyboard?.on('keydown', onKey);
    scene.events.once('shutdown', releaseKeys);
    const close = () => {
        releaseKeys();
        overlay.destroy(true);
    };
    return { overlay, dim, w, h, close };
}

/** Asks before a running fight is given up. */
export function openExitConfirm(scene: Scene, on: { stay: () => void; leave: () => void }): BattleModal {
    const config = GameStore.getConfig();
    const p = config.theme.palette;
    const font = resolveFontFamily(config);
    const closeModal = () => {
        layer.close();
        on.stay();
    };
    const confirmExit = () => {
        AudioManager.playSfx(scene, 'sfx_ui_tap');
        layer.close();
        on.leave();
    };
    const layer = openLayer(scene, 60, 0.82, (ev) => {
        if (ev.key === 'Escape') {
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            closeModal();
        } else if (ev.key === 'Enter') {
            confirmExit();
        }
    });
    const { w, h } = layer;

    const box = createPanel(scene, w / 2, h / 2, 560, 340, config.ui.components.panel);
    const titleTxt = scene.add
        .text(w / 2, h / 2 - 96, config.ui.copy.exitConfirmTitle, {
            fontFamily: font,
            fontSize: '24px',
            fontStyle: 'bold',
            color: p.primaryDark,
            align: 'center',
            wordWrap: { width: 500 }
        })
        .setOrigin(0.5);

    const bodyTxt = scene.add
        .text(w / 2, h / 2 - 26, config.ui.copy.exitConfirmBody, {
            fontFamily: resolveBodyFontFamily(config),
            fontSize: '18px',
            color: p.textPrimary,
            align: 'center',
            wordWrap: { width: 480 }
        })
        .setOrigin(0.5);

    const cancelBtn = createNineSliceButton({
        scene,
        x: w / 2 - 128,
        y: h / 2 + 86,
        width: 224,
        height: 76,
        component: config.ui.components.secondaryButton,
        label: config.ui.copy.exitConfirmNo,
        fontFamily: font,
        fontSize: Math.max(15, config.ui.components.secondaryButton.fontSize - 1),
        onClick: () => {
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            closeModal();
        }
    });

    const confirmBtn = createNineSliceButton({
        scene,
        x: w / 2 + 128,
        y: h / 2 + 86,
        width: 224,
        height: 76,
        component: config.ui.components.primaryButton,
        label: config.ui.copy.exitConfirmYes,
        fontFamily: font,
        fontSize: Math.max(15, config.ui.components.primaryButton.fontSize - 6),
        onClick: confirmExit
    });
    confirmBtn.setTintColor(p.danger);
    confirmBtn.labelText.setColor(p.textLight);

    layer.overlay.add([box, titleTxt, bodyTxt, cancelBtn.container, confirmBtn.container]);
    return layer;
}

/** Lists what is left in a pile, grouped by card. */
export function openPileList(scene: Scene, titleStr: string, pile: CardInstance[], onClose: () => void): BattleModal {
    const config = GameStore.getConfig();
    const p = config.theme.palette;
    const font = resolveFontFamily(config);

    const counts = new Map<string, { name: string; cost: number; count: number; iconKey: string }>();
    for (const inst of pile) {
        const existing = counts.get(inst.def.id);
        if (existing) {
            existing.count += 1;
        } else {
            counts.set(inst.def.id, {
                name: inst.def.name,
                cost: inst.def.cost,
                count: 1,
                iconKey: inst.def.iconKey
            });
        }
    }
    const entries = [...counts.values()].sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));

    const closeModal = () => {
        layer.close();
        onClose();
    };
    const layer = openLayer(scene, 58, 0.78, (ev) => {
        if (ev.key === 'Escape') {
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            closeModal();
        }
    });
    const { overlay, dim, w, h } = layer;
    onTap(dim, closeModal);

    const modalH = Math.max(240, Math.min(620, 148 + entries.length * 64));
    const box = createPanel(scene, w / 2, h / 2, 580, modalH, config.ui.components.panel);
    box.setInteractive();

    const headerTxt = scene.add
        .text(w / 2, h / 2 - modalH / 2 + 48, `${titleStr} (${pile.length})`, {
            fontFamily: font,
            fontSize: '22px',
            fontStyle: 'bold',
            color: p.primaryDark
        })
        .setOrigin(0.5);
    overlay.add([box, headerTxt]);

    if (entries.length === 0) {
        const emptyTxt = scene.add
            .text(w / 2, h / 2, config.ui.copy.emptyPileText, {
                fontFamily: font,
                fontSize: '18px',
                color: p.textMuted
            })
            .setOrigin(0.5);
        overlay.add(emptyTxt);
    } else {
        let rowY = h / 2 - modalH / 2 + 114;
        for (const item of entries.slice(0, 7)) {
            const rowBg = scene.add
                .rectangle(w / 2, rowY, 504, 52, hexToNumber(p.secondary), 0.85)
                .setStrokeStyle(2, hexToNumber(p.ink));
            const icon = scene.add.image(w / 2 - 220, rowY, item.iconKey).setDisplaySize(36, 36);
            const label = scene.add
                .text(w / 2 - 186, rowY, `${item.name}`, {
                    fontFamily: resolveBodyFontFamily(config),
                    fontSize: '17px',
                    fontStyle: 'bold',
                    color: p.textPrimary
                })
                .setOrigin(0, 0.5);
            const badge = scene.add
                .text(w / 2 + 232, rowY, `${item.count}x`, {
                    fontFamily: font,
                    fontSize: '18px',
                    fontStyle: 'bold',
                    color: p.primaryDark
                })
                .setOrigin(1, 0.5);
            overlay.add([rowBg, icon, label, badge]);
            rowY += 60;
        }
    }

    const closeBtn = createNineSliceButton({
        scene,
        x: w / 2 + 236,
        y: h / 2 - modalH / 2 + 48,
        width: 56,
        height: 48,
        component: config.ui.components.hudButton,
        label: 'X',
        fontFamily: font,
        fontSize: 18,
        onClick: () => {
            AudioManager.playSfx(scene, 'sfx_ui_tap');
            closeModal();
        }
    });
    overlay.add(closeBtn.container);
    return layer;
}
