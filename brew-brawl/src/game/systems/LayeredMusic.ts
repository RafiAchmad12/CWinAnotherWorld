import { assetUrl } from '../config/ConfigLoader';
import type { MusicTrackConfig } from '../types/config';

interface Playing {
    key: string;
    signature: string;
    track: MusicTrackConfig;
    /** Context time of the first beat; every layer lines up with it. */
    startedAt: number;
    out: GainNode;
    layers: Array<{ gain: GainNode; source: AudioBufferSourceNode } | null>;
}

const JOIN_SEC = 1.4;
const FADE_SEC = 0.9;
/** Music needs no more than this, and long tracks take a third less memory than at 44.1 kHz. */
const DECODE_RATE = 32000;

async function fetchBuffer(url: string): Promise<AudioBuffer> {
    const res = await fetch(assetUrl(url));
    if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) {
        throw new Error(`Music file unavailable: ${url}`);
    }
    const data = await res.arrayBuffer();
    return new OfflineAudioContext(2, 1, DECODE_RATE).decodeAudioData(data);
}

/** How loud a layer is at a given heat: it fades in between the previous layer's mark and its own. */
export function layerLevel(track: MusicTrackConfig, index: number, heat: number): number {
    const own = track.layers[index].heat;
    if (own <= 0) return 1;
    const from = index > 0 ? Math.min(track.layers[index - 1].heat, own - 0.01) : 0;
    const t = Math.max(0, Math.min(1, (heat - from) / (own - from)));
    return t * t * (3 - 2 * t);
}

/**
 * Plays a tune made of layers that loop in lockstep. Rising heat brings layers in without
 * restarting the tune. Only the tune being played is kept in memory.
 */
export class LayeredMusic {
    private current: Playing | null = null;
    private request = 0;
    private wanted: string | null = null;
    private heat = 0;

    /** Resolves false when the base layer cannot be played, so the caller can use another source. */
    public async play(ctx: AudioContext, bus: AudioNode, key: string, track: MusicTrackConfig): Promise<boolean> {
        const signature = `${key}|${JSON.stringify(track)}`;
        if (this.wanted === signature) return true;
        this.wanted = signature;
        const request = ++this.request;
        const pending = track.layers.map((layer) => fetchBuffer(layer.url));
        // Later layers are optional; mark them handled so a missing one stays quiet
        pending.forEach((p) => p.catch(() => {}));

        let base: AudioBuffer;
        try {
            base = await pending[0];
        } catch {
            if (request !== this.request) return true;
            this.stop();
            return false;
        }
        if (request !== this.request) return true;

        this.fadeOut(FADE_SEC);
        const out = ctx.createGain();
        const now = ctx.currentTime;
        out.gain.setValueAtTime(0, now);
        out.gain.linearRampToValueAtTime(track.gain, now + FADE_SEC * 0.6);
        out.connect(bus);
        const playing: Playing = { key, signature, track, startedAt: now + 0.03, out, layers: track.layers.map(() => null) };
        this.current = playing;
        this.addLayer(ctx, playing, 0, base);
        pending.slice(1).forEach((p, i) => {
            p.then((buffer) => {
                if (this.current === playing) this.addLayer(ctx, playing, i + 1, buffer);
            }).catch(() => {});
        });
        return true;
    }

    public isPlaying(key: string): boolean {
        return this.wanted !== null && this.wanted.startsWith(`${key}|`);
    }

    public setHeat(heat: number): void {
        this.heat = Math.max(0, Math.min(1, heat));
        const playing = this.current;
        if (!playing) return;
        const ctx = playing.out.context;
        playing.layers.forEach((layer, i) => {
            layer?.gain.gain.setTargetAtTime(layerLevel(playing.track, i, this.heat), ctx.currentTime, JOIN_SEC / 3);
        });
    }

    public getState(): { key: string | null; heat: number; levels: number[] } {
        const playing = this.current;
        return {
            key: playing?.key ?? null,
            heat: this.heat,
            levels: playing ? playing.layers.map((l, i) => (l ? layerLevel(playing.track, i, this.heat) : 0)) : []
        };
    }

    public stop(fadeSec = 0.1): void {
        this.request++;
        this.wanted = null;
        this.fadeOut(fadeSec);
    }

    private addLayer(ctx: AudioContext, playing: Playing, index: number, buffer: AudioBuffer): void {
        const { loopStart, loopSec } = playing.track;
        const start = Math.min(loopStart, Math.max(0, buffer.duration - 0.1));
        const length = loopSec > 0 ? Math.min(loopSec, buffer.duration - start) : buffer.duration - start;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = start;
        source.loopEnd = start + length;
        const gain = ctx.createGain();
        gain.gain.value = index === 0 ? layerLevel(playing.track, 0, this.heat) : 0;
        source.connect(gain);
        gain.connect(playing.out);
        const when = Math.max(playing.startedAt, ctx.currentTime + 0.03);
        source.start(when, start + ((when - playing.startedAt) % length));
        playing.layers[index] = { gain, source };
        this.setHeat(this.heat);
    }

    private fadeOut(fadeSec: number): void {
        const old = this.current;
        this.current = null;
        if (!old) return;
        const ctx = old.out.context;
        const now = ctx.currentTime;
        old.out.gain.cancelScheduledValues(now);
        old.out.gain.setValueAtTime(old.out.gain.value, now);
        old.out.gain.linearRampToValueAtTime(0, now + fadeSec);
        // A timer, not the audio clock: a suspended context must still let go of the memory
        window.setTimeout(() => {
            for (const layer of old.layers) {
                if (!layer) continue;
                layer.source.stop();
                layer.source.disconnect();
            }
            old.out.disconnect();
        }, fadeSec * 1000 + 80);
    }
}
