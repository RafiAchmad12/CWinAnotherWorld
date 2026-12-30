import type { Game } from 'phaser';

/**
 * Phaser asks for the next frame only after the current one has finished, so a single error would
 * stop the game for good. Here the error is still reported, the loop goes on, and `recover` may
 * bring the player back to a working screen.
 */
export function guardFrames(game: Game, recover: () => void): void {
    const step = game.step.bind(game);
    const reported = new Set<string>();
    let recovering = false;
    game.step = (time: number, delta: number) => {
        try {
            step(time, delta);
        } catch (err) {
            const message = String(err);
            if (!reported.has(message)) {
                reported.add(message);
                // Outside the loop, so the host's own error tracking sees it like any other
                window.setTimeout(() => {
                    throw err;
                });
            }
            if (recovering) return;
            recovering = true;
            window.setTimeout(() => {
                recovering = false;
                recover();
            });
        }
    };
}

/**
 * Phaser follows one finger. When its release never arrives (a call, a system gesture, the app being
 * hidden) that finger counts as held forever and every later touch is ignored.
 */
export function guardTouches(game: Game): void {
    const releaseAll = () => {
        for (const pointer of game.input?.pointers.slice(1) ?? []) {
            if (pointer.active) pointer.reset();
        }
    };
    game.canvas.addEventListener(
        'touchstart',
        (ev) => {
            // Every finger on the screen is new: whatever Phaser still holds is a leftover
            if (ev.touches.length === ev.changedTouches.length) releaseAll();
        },
        { capture: true, passive: true }
    );
    game.events.on('hidden', releaseAll);
}
