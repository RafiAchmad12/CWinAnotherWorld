export type SynthWave = OscillatorType | 'pulse25' | 'pulse125' | 'warmKeys';

export interface ToneParams {
    bus: AudioNode;
    startTime: number;
    duration: number;
    freq: number;
    endFreq?: number;
    wave: SynthWave;
    gain: number;
    attack?: number;
    decay?: number;
    sustainLevel?: number;
    release?: number;
    filterType?: BiquadFilterType;
    filterFreq?: number;
    filterEndFreq?: number;
    filterQ?: number;
    detuneCents?: number;
    trackSfxVoice?: boolean;
    onEnded?: () => void;
}

export interface NoiseParams {
    bus: AudioNode;
    startTime: number;
    duration: number;
    gain: number;
    attack?: number;
    release?: number;
    filterType: BiquadFilterType;
    filterFreq: number;
    filterEndFreq?: number;
    filterQ?: number;
    trackSfxVoice?: boolean;
    onEnded?: () => void;
}

export const EPS = 0.0008;
const MAX_SYNTH_VOICES = 14;

export function clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.5));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    return buffer;
}

function createPulseWave(ctx: AudioContext, duty: number): PeriodicWave {
    const harmonics = 24;
    const real = new Float32Array(harmonics + 1);
    const imag = new Float32Array(harmonics + 1);
    for (let n = 1; n <= harmonics; n++) {
        const rolloff = Math.exp(-n * 0.075);
        real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty) * rolloff;
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

function createWarmKeysWave(ctx: AudioContext): PeriodicWave {
    const real = new Float32Array([0, 0, 0, 0, 0, 0]);
    const imag = new Float32Array([0, 1.0, 0.28, 0.09, 0.03, 0.012]);
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

/** Plays single synthesised notes and noise bursts on one audio context. */
export class SynthVoices {
    private readonly noiseBuffer: AudioBuffer;
    private readonly pulse25Wave: PeriodicWave;
    private readonly pulse125Wave: PeriodicWave;
    private readonly warmKeysWave: PeriodicWave;
    private active = 0;

    constructor(private readonly ctx: AudioContext) {
        this.noiseBuffer = createNoiseBuffer(ctx);
        this.pulse25Wave = createPulseWave(ctx, 0.25);
        this.pulse125Wave = createPulseWave(ctx, 0.125);
        this.warmKeysWave = createWarmKeysWave(ctx);
    }

    /** Effects may not add more voices now; music is not counted. */
    public get full(): boolean {
        return this.active >= MAX_SYNTH_VOICES;
    }

    public spawnMonoPhrase(
        bus: AudioNode,
        notes: ReadonlyArray<{ startTime: number; freq: number; duration: number; endFreq?: number }>,
        wave: SynthWave,
        gain: number,
        opts?: {
            attack?: number;
            release?: number;
            filterType?: BiquadFilterType;
            filterFreq?: number;
            trackSfxVoice?: boolean;
            onEnded?: () => void;
        }
    ): boolean {
        const ctx = this.ctx;
        if (ctx.state !== 'running' || notes.length === 0) return false;
        if (opts?.trackSfxVoice && this.active >= MAX_SYNTH_VOICES) {
            return false;
        }

        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        let filter: BiquadFilterNode | null = null;

        if (wave === 'pulse25') {
            osc.setPeriodicWave(this.pulse25Wave);
        } else if (wave === 'pulse125') {
            osc.setPeriodicWave(this.pulse125Wave);
        } else if (wave === 'warmKeys') {
            osc.setPeriodicWave(this.warmKeysWave);
        } else {
            osc.type = wave;
        }

        const firstStart = Math.max(ctx.currentTime, notes[0].startTime);
        const atk = Math.max(0.002, opts?.attack ?? 0.005);
        const peak = Math.max(EPS * 2, gain);
        let finalEnd = firstStart + 0.02;

        env.gain.setValueAtTime(EPS, firstStart);
        osc.frequency.setValueAtTime(Math.max(20, notes[0].freq), firstStart);

        for (let i = 0; i < notes.length; i++) {
            const n = notes[i];
            const nStart = Math.max(firstStart, n.startTime);
            const dur = Math.max(atk + 0.008, n.duration);
            const nPeak = nStart + atk;
            const nEnd = nStart + dur;
            const rel = clamp(opts?.release ?? dur * 0.55, 0.008, Math.max(0.008, nEnd - nPeak));
            const nRelStart = Math.max(nPeak, nEnd - rel);

            osc.frequency.setValueAtTime(Math.max(20, n.freq), nStart);
            if (n.endFreq !== undefined && n.endFreq !== n.freq) {
                osc.frequency.exponentialRampToValueAtTime(Math.max(20, n.endFreq), nEnd);
            }

            env.gain.setValueAtTime(EPS, nStart);
            env.gain.linearRampToValueAtTime(peak, nPeak);
            if (nRelStart > nPeak + 0.002) {
                env.gain.setValueAtTime(Math.max(EPS, peak * 0.78), nRelStart);
            }
            env.gain.exponentialRampToValueAtTime(EPS, nEnd);

            if (nEnd > finalEnd) {
                finalEnd = nEnd;
            }
        }

        if (opts?.filterType && opts?.filterFreq) {
            filter = ctx.createBiquadFilter();
            filter.type = opts.filterType;
            filter.frequency.setValueAtTime(Math.max(40, opts.filterFreq), firstStart);
            osc.connect(filter);
            filter.connect(env);
        } else {
            osc.connect(env);
        }
        env.connect(bus);

        if (opts?.trackSfxVoice) {
            this.active += 1;
        }

        osc.onended = () => {
            if (opts?.trackSfxVoice) {
                this.active = Math.max(0, this.active - 1);
            }
            try {
                osc.disconnect();
                if (filter) filter.disconnect();
                env.disconnect();
            } catch {
                // Already disconnected
            }
            if (opts?.onEnded) {
                opts.onEnded();
            }
        };

        osc.start(firstStart);
        osc.stop(finalEnd + 0.015);
        return true;
    }

    public spawnTone(params: ToneParams): boolean {
        const ctx = this.ctx;
        if (ctx.state !== 'running') return false;
        if (params.trackSfxVoice && this.active >= MAX_SYNTH_VOICES) {
            return false;
        }

        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        let filter: BiquadFilterNode | null = null;

        if (params.wave === 'pulse25') {
            osc.setPeriodicWave(this.pulse25Wave);
        } else if (params.wave === 'pulse125') {
            osc.setPeriodicWave(this.pulse125Wave);
        } else if (params.wave === 'warmKeys') {
            osc.setPeriodicWave(this.warmKeysWave);
        } else {
            osc.type = params.wave;
        }

        const t0 = Math.max(ctx.currentTime, params.startTime);
        const atk = Math.max(0.002, params.attack ?? 0.005);
        const totalDur = Math.max(atk + 0.01, params.duration);
        const tPeak = t0 + atk;
        const tEnd = t0 + totalDur;
        const rel = clamp(params.release ?? totalDur * 0.6, 0.008, Math.max(0.008, tEnd - tPeak));
        const tRelStart = Math.max(tPeak, tEnd - rel);
        const peak = Math.max(EPS * 2, params.gain);
        const sustain = Math.max(EPS, peak * clamp(params.sustainLevel ?? 0.72, 0.05, 1));

        osc.frequency.setValueAtTime(Math.max(20, params.freq), t0);
        if (params.endFreq !== undefined && params.endFreq !== params.freq) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, params.endFreq), tEnd);
        }
        if (params.detuneCents) {
            osc.detune.setValueAtTime(params.detuneCents, t0);
        }

        env.gain.setValueAtTime(EPS, t0);
        env.gain.linearRampToValueAtTime(peak, tPeak);
        if (params.decay && params.decay > 0 && tPeak + params.decay < tRelStart) {
            env.gain.exponentialRampToValueAtTime(sustain, tPeak + params.decay);
            env.gain.setValueAtTime(sustain, tRelStart);
        } else if (tRelStart > tPeak + 0.002) {
            env.gain.exponentialRampToValueAtTime(sustain, tRelStart);
        }
        env.gain.exponentialRampToValueAtTime(EPS, tEnd);

        if (params.filterType && params.filterFreq) {
            filter = ctx.createBiquadFilter();
            filter.type = params.filterType;
            filter.frequency.setValueAtTime(Math.max(40, params.filterFreq), t0);
            if (params.filterEndFreq !== undefined && params.filterEndFreq !== params.filterFreq) {
                filter.frequency.exponentialRampToValueAtTime(Math.max(40, params.filterEndFreq), tEnd);
            }
            if (params.filterQ !== undefined) {
                filter.Q.setValueAtTime(params.filterQ, t0);
            }
            osc.connect(filter);
            filter.connect(env);
        } else {
            osc.connect(env);
        }
        env.connect(params.bus);

        if (params.trackSfxVoice) {
            this.active += 1;
        }

        osc.onended = () => {
            if (params.trackSfxVoice) {
                this.active = Math.max(0, this.active - 1);
            }
            try {
                osc.disconnect();
                if (filter) filter.disconnect();
                env.disconnect();
            } catch {
                // Already disconnected
            }
            if (params.onEnded) {
                params.onEnded();
            }
        };

        osc.start(t0);
        osc.stop(tEnd + 0.012);
        return true;
    }

    public spawnNoise(params: NoiseParams): boolean {
        const ctx = this.ctx;
        if (ctx.state !== 'running') return false;
        if (params.trackSfxVoice && this.active >= MAX_SYNTH_VOICES) {
            return false;
        }

        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = params.filterType;

        const env = ctx.createGain();
        const t0 = Math.max(ctx.currentTime, params.startTime);
        const atk = Math.max(0.001, params.attack ?? 0.004);
        const totalDur = Math.max(atk + 0.008, params.duration);
        const tPeak = t0 + atk;
        const tEnd = t0 + totalDur;
        const rel = clamp(params.release ?? totalDur * 0.75, 0.006, Math.max(0.006, tEnd - tPeak));
        const tRelStart = Math.max(tPeak, tEnd - rel);
        const peak = Math.max(EPS * 2, params.gain);

        filter.frequency.setValueAtTime(Math.max(60, params.filterFreq), t0);
        if (params.filterEndFreq !== undefined && params.filterEndFreq !== params.filterFreq) {
            filter.frequency.exponentialRampToValueAtTime(Math.max(60, params.filterEndFreq), tEnd);
        }
        filter.Q.setValueAtTime(params.filterQ ?? 1.2, t0);

        env.gain.setValueAtTime(EPS, t0);
        env.gain.linearRampToValueAtTime(peak, tPeak);
        if (tRelStart > tPeak + 0.002) {
            env.gain.setValueAtTime(peak, tRelStart);
        }
        env.gain.exponentialRampToValueAtTime(EPS, tEnd);

        src.connect(filter);
        filter.connect(env);
        env.connect(params.bus);

        if (params.trackSfxVoice) {
            this.active += 1;
        }

        src.onended = () => {
            if (params.trackSfxVoice) {
                this.active = Math.max(0, this.active - 1);
            }
            try {
                src.disconnect();
                filter.disconnect();
                env.disconnect();
            } catch {
                // Already disconnected
            }
            if (params.onEnded) {
                params.onEnded();
            }
        };

        const offset = Math.random() * Math.max(0.01, this.noiseBuffer.duration - 0.25);
        src.start(t0, offset);
        src.stop(tEnd + 0.012);
        return true;
    }
}
