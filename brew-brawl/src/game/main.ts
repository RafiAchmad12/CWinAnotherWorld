import { AUTO, Game, Scale, Types } from 'phaser';
import { BattleScene } from './scenes/BattleScene';
import { BootScene } from './scenes/BootScene';
import { OrderBoardScene } from './scenes/OrderBoardScene';
import { PreloadScene } from './scenes/PreloadScene';
import { ResultScene } from './scenes/ResultScene';
import { TitleScene } from './scenes/TitleScene';
import { AudioManager } from './systems/AudioManager';
import { GameStore } from './systems/GameStore';

export class BrewBrawlGameController {
    private game: Game;

    constructor(parent: string) {
        const config = GameStore.getConfig();
        const phaserConfig: Types.Core.GameConfig = {
            type: AUTO,
            width: config.render.logicalWidth,
            height: config.render.logicalHeight,
            parent,
            backgroundColor: config.render.backgroundColor,
            pixelArt: config.render.pixelArt,
            smoothPixelArt: config.render.smoothPixelArt,
            roundPixels: config.render.roundPixels,
            scale: {
                mode: Scale.FIT,
                autoCenter: Scale.CENTER_BOTH
            },
            scene: [BootScene, PreloadScene, TitleScene, OrderBoardScene, BattleScene, ResultScene]
        };

        this.game = new Game(phaserConfig);
    }

    public restartWithActiveConfig(): void {
        AudioManager.stopBgm(true);
        const activeScenes = this.game.scene.getScenes(true);
        for (const scene of activeScenes) {
            this.game.scene.stop(scene.scene.key);
        }
        const cfg = GameStore.getConfig();
        document.title = `${cfg.meta.gameTitle} — ${cfg.meta.brandName}`;
        this.game.scene.start('BootScene');
    }

    public getPhaserGame(): Game {
        return this.game;
    }
}
