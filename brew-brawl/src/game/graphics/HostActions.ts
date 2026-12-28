import type { Scene } from 'phaser';
import { AudioManager } from '../systems/AudioManager';
import { emitGameOutput } from '../systems/EventBus';
import type { GameConfig } from '../types/config';
import { createNineSliceButton, resolveFontFamily } from './ThemedUI';

/**
 * Optional buttons that hand control back to the host platform. The game only announces the tap;
 * what happens next (open a menu page, close the game, ...) is up to the host.
 * Returns how many buttons were placed.
 */
export function addHostActionButtons(
    scene: Scene,
    config: GameConfig,
    source: 'title' | 'result',
    x: number,
    y: number,
    taskId?: string
): number {
    const { enabled, items } = config.ui.hostActions;
    if (!enabled) return 0;
    const shown = items.filter((i) => i.id && i.label && (i.placement === source || i.placement === 'both')).slice(0, 2);
    const gap = 16;
    const width = shown.length > 1 ? 300 : 460;
    shown.forEach((item, i) => {
        const btn = createNineSliceButton({
            scene,
            x: x + (i - (shown.length - 1) / 2) * (width + gap),
            y,
            width,
            height: 76,
            component: config.ui.components.secondaryButton,
            label: item.label,
            fontFamily: resolveFontFamily(config),
            fontSize: 24,
            focusColorHex: config.theme.palette.accent,
            onClick: () => {
                AudioManager.playSfx(scene, 'sfx_ui_tap');
                emitGameOutput({
                    type: 'host:action',
                    payload: { configId: config.meta.configId, actionId: item.id, source, taskId }
                });
            }
        });
        btn.container.setDepth(9);
    });
    return shown.length;
}
