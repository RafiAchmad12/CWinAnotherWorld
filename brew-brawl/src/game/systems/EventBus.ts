import type { GameOutputEvent, GameOutputListener } from '../types/game';

const outputListeners = new Set<GameOutputListener>();

export function emitGameOutput(event: GameOutputEvent): void {
    for (const listener of outputListeners) {
        try {
            listener(event);
        } catch (err) {
            console.error('[BrewBrawl] Output listener error:', err);
        }
    }

    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent<GameOutputEvent>('brew-brawl:output', { detail: event }));
    }
}

export function subscribeGameOutput(listener: GameOutputListener): () => void {
    outputListeners.add(listener);
    return () => {
        outputListeners.delete(listener);
    };
}
