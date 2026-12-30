import type { Game } from 'phaser';

/** How long a screen is drawn at full speed again after a touch or key. */
const AWAKE_MS = 700;

let restFps = 0;
let awakeUntil = 0;

function wake(): void {
    awakeUntil = performance.now() + AWAKE_MS;
}

/**
 * Lets a screen that has come to rest be drawn less often. Time, input and sound run on as usual;
 * only the drawing, which is what costs battery and heat, is left out of some frames.
 */
export function paceFrames(game: Game): void {
    const step = game.step.bind(game);
    let lastDrawn = 0;
    game.step = (time: number, delta: number) => {
        const now = performance.now();
        // A few ms of slack: the display never ticks at exactly the wanted moment
        if (restFps > 0 && now > awakeUntil && now - lastDrawn < 1000 / restFps - 4) {
            game.headlessStep(time, delta);
            return;
        }
        lastDrawn = now;
        step(time, delta);
    };
    for (const type of ['pointerdown', 'touchstart', 'keydown']) {
        window.addEventListener(type, wake, { capture: true, passive: true });
    }
    // A new size empties the canvas, so it has to be drawn again at once
    game.scale.on('resize', wake);
}

/** Call when nothing but small idle motion is left. 0 goes back to full speed. */
export function restFrames(fps: number): void {
    restFps = fps;
}
