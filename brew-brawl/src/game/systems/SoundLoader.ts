import type { Scene } from 'phaser';
import { assetUrl } from '../config/ConfigLoader';

const PARALLEL = 4;
let run = 0;

/**
 * Fetches the sound effects while the game is already playable. Until one arrives, or when it never
 * does, AudioManager plays the synthesised version. A newer call replaces the one still running.
 */
export function loadSoundsInBackground(scene: Scene, urls: Record<string, string>): void {
    const id = ++run;
    const cache = scene.game.cache.audio;
    const queue = Object.entries(urls).filter(([key]) => !cache.exists(key));
    const decoder = new OfflineAudioContext(2, 1, 44100);

    const work = async () => {
        for (let next = queue.shift(); next && id === run; next = queue.shift()) {
            const [key, url] = next;
            try {
                const res = await fetch(assetUrl(url));
                if (!res.ok) continue;
                const buffer = await decoder.decodeAudioData(await res.arrayBuffer());
                if (id === run && !cache.exists(key)) cache.add(key, buffer);
            } catch {
                // Missing, offline or not a sound file: the synth covers it
            }
        }
    };
    for (let i = 0; i < PARALLEL; i++) void work();
}
