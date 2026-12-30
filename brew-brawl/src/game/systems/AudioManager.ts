import { Scene, Sound } from 'phaser';
import type { AudioSettingsConfig, GameConfig } from '../types/config';
import { isForceFallbackEnabled } from '../config/ConfigLoader';
import { GameStore } from '../systems/GameStore';
import { LayeredMusic } from './LayeredMusic';

export interface SfxOptions {
    pitch?: number;     // semitone offset, default 0
    volume?: number;    // 0..2 multiplier, default 1
    intensity?: number; // 0..1 scaling (e.g. hit intensity / combo), default 0.5
}

type SynthWave = OscillatorType | 'pulse25' | 'pulse125' | 'warmKeys';
type BgmMood = 'title' | 'board' | 'battle';
type SynthPreset = 'lofi_cafe' | 'taiko_dojo' | 'arcade_bright';

type AdjustablePhaserSound = Sound.BaseSound & {
    volume?: number;
    setVolume?: (value: number) => unknown;
};

interface ToneParams {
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

interface NoiseParams {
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

interface SynthBgmTrack {
    id: number;
    key: string;
    mood: BgmMood;
    preset: SynthPreset;
    gainNode: GainNode;
    step: number;
    nextNoteTime: number;
    fadingOut: boolean;
    fadeStarted: boolean;
    cleanupTimerId: number | null;
}

const EPS = 0.0008;
const MAX_SYNTH_VOICES = 14;
const PER_KEY_MAX_CONCURRENT = 3;
const DEFAULT_COOLDOWN_MS = 28;
const FAST_TICK_COOLDOWN_MS = 16;
const SCHEDULER_INTERVAL_MS = 25;
const LOOKAHEAD_SEC = 0.12;
const CROSSFADE_SEC = 0.55;
const MUTE_RAMP_SEC = 0.03;

const DEFAULT_AUDIO_SETTINGS: AudioSettingsConfig = {
    enabledByDefault: true,
    bgmEnabled: true,
    bgmVolume: 0.45,
    sfxVolume: 0.75,
    synthFallbackPreset: 'lofi_cafe',
    heat: { enabled: true, base: 0, perDifficulty: 0, depth: 0, lastWave: 0, danger: 0, dangerHpRatio: 0 }
};

const SFX_ALIAS_MAP: Record<string, string> = {
    sfx_heavy_hit: 'sfx_hit',
    sfx_card_draw: 'sfx_ui_tap',
    sfx_card_select: 'sfx_ui_tap',
    sfx_ui_toggle: 'sfx_ui_tap',
    sfx_denied: 'sfx_ui_tap',
    sfx_wave_clear: 'sfx_serve',
    sfx_stamp: 'sfx_block',
    sfx_print_tick: 'sfx_ui_tap',
    sfx_score_tick: 'sfx_ui_tap',
    sfx_turn_player: 'sfx_buff',
    sfx_turn_enemy: 'sfx_enemy_hit',
    sfx_portal: 'sfx_heal',
    sfx_whoosh: 'sfx_card_play',
    sfx_windup: 'sfx_buff'
};

/** Sounds the built-in synth has no recipe for borrow a close one. */
const SYNTH_ALIAS_MAP: Record<string, string> = {
    sfx_windup: 'sfx_buff',
    sfx_step: 'sfx_ui_tap',
    sfx_story_fall: 'sfx_whoosh',
    sfx_story_piece: 'sfx_block',
    sfx_story_land: 'sfx_heavy_hit'
};

const DUCKING_SFX_KEYS = new Set<string>([
    'sfx_heavy_hit',
    'sfx_victory',
    'sfx_defeat',
    'sfx_wave_clear'
]);

const FAST_COOLDOWN_KEYS = new Set<string>([
    'sfx_score_tick',
    'sfx_print_tick'
]);

function clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.min(max, Math.max(min, value));
}

/** Suspended, or on iOS "interrupted" by a call or another app; both can be resumed. */
function isPaused(ctx: AudioContext): boolean {
    return ctx.state !== 'running' && ctx.state !== 'closed';
}

function midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
}

function hashString(input: string): number {
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function resolvePreset(raw?: string): SynthPreset {
    if (raw === 'taiko_dojo' || raw === 'arcade_bright' || raw === 'lofi_cafe') {
        return raw;
    }
    return 'lofi_cafe';
}

function resolveBgmMood(bgmKey: string): BgmMood {
    if (bgmKey === 'bgm_title') return 'title';
    if (bgmKey === 'bgm_board') return 'board';
    if (bgmKey === 'bgm_battle') return 'battle';
    const lower = bgmKey.toLowerCase();
    if (lower.includes('battle') || lower.includes('boss')) {
        return 'battle';
    }
    const moods: readonly BgmMood[] = ['title', 'board', 'battle'];
    return moods[hashString(bgmKey) % moods.length];
}

function getBgmFilterCutoff(preset: SynthPreset): number {
    if (preset === 'arcade_bright') return 4000;
    if (preset === 'taiko_dojo') return 3600;
    return 3500;
}

function getBgmBpm(mood: BgmMood, preset: SynthPreset): number {
    if (preset === 'arcade_bright') {
        if (mood === 'title') return 92;
        if (mood === 'board') return 110;
        return 136;
    }
    if (preset === 'taiko_dojo') {
        if (mood === 'title') return 86;
        if (mood === 'board') return 104;
        return 132;
    }
    if (mood === 'title') return 84;
    if (mood === 'board') return 102;
    return 128;
}

function getBgmSwing(mood: BgmMood, preset: SynthPreset): number {
    if (preset === 'arcade_bright') {
        return mood === 'battle' ? 0.015 : 0.04;
    }
    if (mood === 'title') return 0.09;
    if (mood === 'board') return 0.065;
    return 0.025;
}

function setPhaserSoundVolume(sound: AdjustablePhaserSound, volume: number): void {
    if (sound.pendingRemove || !sound.manager) return;
    const safeVol = clamp(volume, 0, 1.5);
    try {
        if (typeof sound.setVolume === 'function') {
            sound.setVolume(safeVol);
        } else if ('volume' in sound) {
            sound.volume = safeVol;
        }
    } catch {
        // Ignore if sound was torn down mid-fade
    }
}

// 4-bar (64 16th-note step) musical patterns
const TITLE_CHORDS_CAFE: readonly (readonly number[])[] = [
    [53, 57, 60, 64], // Fmaj7
    [52, 55, 59, 62], // Em7
    [50, 53, 57, 60], // Dm7
    [48, 52, 55, 59]  // Cmaj7
];
const TITLE_CHORDS_TAIKO: readonly (readonly number[])[] = [
    [50, 57, 62, 64], // Dsus2
    [48, 55, 60, 62], // Csus2
    [43, 50, 55, 59], // Gadd9
    [45, 52, 57, 62]  // Asus4
];
const TITLE_BASS_CAFE: Readonly<Record<number, number>> = {
    0: 41, 10: 48,
    16: 40, 26: 47,
    32: 38, 42: 45,
    48: 36, 58: 43
};
const TITLE_BASS_TAIKO: Readonly<Record<number, number>> = {
    0: 38, 10: 45,
    16: 36, 26: 43,
    32: 43, 42: 50,
    48: 45, 58: 50
};
const TITLE_MELODY_CAFE: Readonly<Record<number, { midi: number; steps: number }>> = {
    4: { midi: 76, steps: 3 },
    8: { midi: 72, steps: 3 },
    12: { midi: 69, steps: 4 },
    20: { midi: 74, steps: 3 },
    24: { midi: 71, steps: 3 },
    28: { midi: 67, steps: 4 },
    36: { midi: 72, steps: 3 },
    40: { midi: 69, steps: 3 },
    44: { midi: 65, steps: 2 },
    46: { midi: 67, steps: 2 },
    48: { midi: 71, steps: 5 },
    54: { midi: 72, steps: 4 },
    60: { midi: 76, steps: 4 }
};
const TITLE_MELODY_TAIKO: Readonly<Record<number, { midi: number; steps: number }>> = {
    4: { midi: 74, steps: 4 },
    10: { midi: 71, steps: 3 },
    14: { midi: 69, steps: 2 },
    20: { midi: 72, steps: 4 },
    26: { midi: 69, steps: 3 },
    30: { midi: 67, steps: 2 },
    36: { midi: 71, steps: 4 },
    42: { midi: 69, steps: 3 },
    46: { midi: 67, steps: 2 },
    48: { midi: 69, steps: 6 },
    56: { midi: 74, steps: 6 }
};

const BOARD_CHORDS_CAFE: readonly (readonly number[])[] = [
    [60, 64, 67, 71], // Cmaj7
    [57, 60, 64, 67], // Am7
    [53, 57, 60, 64], // Fmaj7
    [55, 59, 62, 65]  // G7
];
const BOARD_CHORDS_TAIKO: readonly (readonly number[])[] = [
    [62, 64, 69, 74], // Dsus2
    [59, 62, 66, 69], // Bm7
    [55, 59, 62, 67], // G5/9
    [57, 62, 64, 69]  // Asus4
];
const BOARD_WALKING_BASS_CAFE: readonly number[] = [
    48, 52, 55, 57,
    45, 48, 52, 55,
    41, 45, 48, 50,
    43, 47, 50, 53
];
const BOARD_WALKING_BASS_TAIKO: readonly number[] = [
    50, 52, 55, 57,
    47, 50, 52, 57,
    43, 47, 50, 52,
    45, 48, 50, 52
];
const BOARD_MELODY_CAFE: Readonly<Record<number, { midi: number; steps: number }>> = {
    0: { midi: 72, steps: 2 },
    3: { midi: 76, steps: 2 },
    6: { midi: 79, steps: 3 },
    10: { midi: 76, steps: 2 },
    14: { midi: 74, steps: 2 },
    16: { midi: 72, steps: 3 },
    20: { midi: 69, steps: 2 },
    22: { midi: 72, steps: 3 },
    26: { midi: 76, steps: 3 },
    30: { midi: 74, steps: 2 },
    32: { midi: 72, steps: 2 },
    35: { midi: 69, steps: 2 },
    38: { midi: 72, steps: 3 },
    42: { midi: 77, steps: 3 },
    46: { midi: 76, steps: 2 },
    48: { midi: 74, steps: 3 },
    52: { midi: 71, steps: 2 },
    54: { midi: 74, steps: 3 },
    58: { midi: 79, steps: 3 },
    62: { midi: 76, steps: 2 }
};
const BOARD_MELODY_TAIKO: Readonly<Record<number, { midi: number; steps: number }>> = {
    0: { midi: 74, steps: 2 },
    3: { midi: 76, steps: 2 },
    6: { midi: 79, steps: 3 },
    10: { midi: 76, steps: 2 },
    14: { midi: 74, steps: 2 },
    16: { midi: 71, steps: 3 },
    20: { midi: 69, steps: 2 },
    22: { midi: 71, steps: 3 },
    26: { midi: 74, steps: 3 },
    30: { midi: 71, steps: 2 },
    32: { midi: 67, steps: 2 },
    35: { midi: 69, steps: 2 },
    38: { midi: 71, steps: 3 },
    42: { midi: 74, steps: 3 },
    46: { midi: 76, steps: 2 },
    48: { midi: 79, steps: 3 },
    52: { midi: 76, steps: 2 },
    54: { midi: 74, steps: 3 },
    58: { midi: 71, steps: 3 },
    62: { midi: 69, steps: 2 }
};

const BATTLE_CHORDS_CAFE: readonly (readonly number[])[] = [
    [57, 60, 64, 67], // Am7
    [53, 57, 60, 64], // Fmaj7
    [55, 59, 62, 64], // G6
    [52, 56, 59, 62]  // E7
];
const BATTLE_CHORDS_TAIKO: readonly (readonly number[])[] = [
    [50, 57, 62, 64], // D5/9
    [48, 55, 60, 62], // C5/9
    [43, 50, 55, 57], // G5/9
    [45, 52, 57, 60]  // Am7/5
];
const BATTLE_BASS_8TH_CAFE: readonly number[] = [
    45, 57, 45, 57, 45, 52, 57, 55,
    41, 53, 41, 53, 41, 48, 53, 52,
    43, 55, 43, 55, 43, 50, 55, 53,
    40, 52, 40, 52, 43, 55, 44, 56
];
const BATTLE_BASS_8TH_TAIKO: readonly number[] = [
    38, 50, 38, 50, 38, 45, 50, 48,
    36, 48, 36, 48, 36, 43, 48, 45,
    43, 55, 43, 55, 43, 50, 55, 52,
    45, 57, 45, 57, 43, 55, 45, 57
];
const BATTLE_LEAD_CAFE: Readonly<Record<number, { midi: number; steps: number }>> = {
    0: { midi: 69, steps: 2 },
    2: { midi: 72, steps: 2 },
    4: { midi: 76, steps: 2 },
    6: { midi: 74, steps: 2 },
    8: { midi: 72, steps: 3 },
    11: { midi: 71, steps: 3 },
    14: { midi: 69, steps: 2 },
    16: { midi: 65, steps: 2 },
    18: { midi: 69, steps: 2 },
    20: { midi: 72, steps: 2 },
    22: { midi: 76, steps: 2 },
    24: { midi: 77, steps: 4 },
    28: { midi: 76, steps: 2 },
    30: { midi: 72, steps: 2 },
    32: { midi: 74, steps: 2 },
    34: { midi: 71, steps: 2 },
    36: { midi: 67, steps: 2 },
    38: { midi: 71, steps: 2 },
    40: { midi: 74, steps: 3 },
    43: { midi: 76, steps: 3 },
    46: { midi: 74, steps: 2 },
    48: { midi: 76, steps: 4 },
    52: { midi: 79, steps: 2 },
    54: { midi: 76, steps: 2 },
    56: { midi: 74, steps: 2 },
    58: { midi: 71, steps: 2 },
    60: { midi: 76, steps: 4 }
};
const BATTLE_LEAD_TAIKO: Readonly<Record<number, { midi: number; steps: number }>> = {
    0: { midi: 74, steps: 2 },
    2: { midi: 76, steps: 2 },
    4: { midi: 79, steps: 2 },
    6: { midi: 76, steps: 2 },
    8: { midi: 74, steps: 3 },
    11: { midi: 71, steps: 3 },
    14: { midi: 69, steps: 2 },
    16: { midi: 72, steps: 2 },
    18: { midi: 74, steps: 2 },
    20: { midi: 76, steps: 2 },
    22: { midi: 79, steps: 2 },
    24: { midi: 81, steps: 4 },
    28: { midi: 79, steps: 2 },
    30: { midi: 76, steps: 2 },
    32: { midi: 79, steps: 2 },
    34: { midi: 76, steps: 2 },
    36: { midi: 74, steps: 2 },
    38: { midi: 71, steps: 2 },
    40: { midi: 74, steps: 3 },
    43: { midi: 76, steps: 3 },
    46: { midi: 74, steps: 2 },
    48: { midi: 69, steps: 4 },
    52: { midi: 74, steps: 2 },
    54: { midi: 76, steps: 2 },
    56: { midi: 79, steps: 2 },
    58: { midi: 76, steps: 2 },
    60: { midi: 74, steps: 4 }
};

class AudioManagerImpl {
    private ctx: AudioContext | null = null;
    private masterGain: GainNode | null = null;
    private sfxBus: GainNode | null = null;
    private bgmBus: GainNode | null = null;
    private bgmFilter: BiquadFilterNode | null = null;
    private bgmDuckGain: GainNode | null = null;
    private musicBus: GainNode | null = null;
    private readonly layered = new LayeredMusic();
    /** Tunes whose files could not be fetched this session. */
    private readonly brokenMusic = new Set<string>();

    private noiseBuffer: AudioBuffer | null = null;
    private pulse25Wave: PeriodicWave | null = null;
    private pulse125Wave: PeriodicWave | null = null;
    private warmKeysWave: PeriodicWave | null = null;

    private activeSynthVoices = 0;
    private keyLastPlayedMs = new Map<string, number>();
    private keyActiveCount = new Map<string, number>();

    private bgmSchedulerId: number | null = null;
    private activeBgmTrack: SynthBgmTrack | null = null;
    private fadingOutTracks = new Set<SynthBgmTrack>();
    private nextTrackId = 1;

    private activePhaserBgm: AdjustablePhaserSound | null = null;
    private phaserFadeTimers = new Set<number>();
    private phaserDuckTimerId: number | null = null;

    private activeBgmKey: string | null = null;
    private lastRequestedBgmKey: string | null = null;
    private lastBgmScene: Scene | null = null;

    private lifecycleBound = false;
    private unlockListenersBound = false;

    private getAudioSettings(): AudioSettingsConfig {
        try {
            const cfg = GameStore.getConfig();
            if (cfg && cfg.audioSettings) {
                return cfg.audioSettings;
            }
        } catch {
            // GameStore not yet initialized
        }
        return DEFAULT_AUDIO_SETTINGS;
    }

    private bindAutoUnlockListeners(): void {
        if (this.unlockListenersBound || typeof document === 'undefined') {
            return;
        }
        this.unlockListenersBound = true;

        // Kept for good: a call or another app can take the sound away again at any time
        const handleUnlockGesture = () => {
            if (this.ctx?.state !== 'running' && GameStore.isSoundEnabled()) this.unlock();
        };

        document.addEventListener('pointerdown', handleUnlockGesture, { capture: true, passive: true });
        document.addEventListener('touchend', handleUnlockGesture, { capture: true, passive: true });
        document.addEventListener('keydown', handleUnlockGesture, { capture: true, passive: true });
    }

    private bindWebViewLifecycle(): void {
        if (this.lifecycleBound || typeof document === 'undefined' || typeof window === 'undefined') {
            return;
        }
        this.lifecycleBound = true;

        const handleSuspend = () => {
            if (this.ctx && this.ctx.state === 'running') {
                this.ctx.suspend().catch(() => {});
            }
            if (this.activePhaserBgm && !this.activePhaserBgm.pendingRemove && this.activePhaserBgm.isPlaying) {
                try {
                    this.activePhaserBgm.pause();
                } catch {
                    // Ignore torn-down sound
                }
            }
        };

        const handleResume = () => {
            if (!GameStore.isSoundEnabled()) return;
            if (this.ctx && isPaused(this.ctx)) {
                this.ctx
                    .resume()
                    .then(() => {
                        this.onContextRunning();
                    })
                    .catch(() => {});
            } else if (this.ctx && this.ctx.state === 'running') {
                this.onContextRunning();
            }
            if (this.activePhaserBgm && !this.activePhaserBgm.pendingRemove && this.activePhaserBgm.isPaused) {
                try {
                    this.activePhaserBgm.resume();
                } catch {
                    // Ignore torn-down sound
                }
            }
        };

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                handleSuspend();
            } else {
                handleResume();
            }
        });
        window.addEventListener('pagehide', handleSuspend);
        window.addEventListener('pageshow', handleResume);
    }

    private ensureContext(): AudioContext | null {
        if (typeof window === 'undefined') return null;
        this.bindWebViewLifecycle();
        this.bindAutoUnlockListeners();

        if (!this.ctx || this.ctx.state === 'closed') {
            const Ctor =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!Ctor) return null;
            this.ctx = new Ctor();
            this.buildAudioGraph(this.ctx);
        }

        return this.ctx;
    }

    private buildAudioGraph(ctx: AudioContext): void {
        const settings = this.getAudioSettings();
        const now = ctx.currentTime;

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, now);
        compressor.knee.setValueAtTime(12, now);
        compressor.ratio.setValueAtTime(5, now);
        compressor.attack.setValueAtTime(0.005, now);
        compressor.release.setValueAtTime(0.12, now);

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(GameStore.isSoundEnabled() ? 1 : 0, now);

        const sfxBus = ctx.createGain();
        sfxBus.gain.setValueAtTime(clamp(settings.sfxVolume, 0, 2), now);

        const bgmBus = ctx.createGain();
        bgmBus.gain.setValueAtTime(clamp(settings.bgmVolume, 0, 2), now);

        const bgmFilter = ctx.createBiquadFilter();
        bgmFilter.type = 'lowpass';
        bgmFilter.frequency.setValueAtTime(
            getBgmFilterCutoff(resolvePreset(settings.synthFallbackPreset)),
            now
        );
        bgmFilter.Q.setValueAtTime(0.7, now);

        const bgmDuckGain = ctx.createGain();
        bgmDuckGain.gain.setValueAtTime(1, now);

        // Recorded music skips the filter that softens the synth voices
        const musicBus = ctx.createGain();
        musicBus.gain.setValueAtTime(clamp(settings.bgmVolume, 0, 2), now);
        musicBus.connect(bgmDuckGain);
        this.musicBus = musicBus;

        sfxBus.connect(masterGain);
        bgmBus.connect(bgmFilter);
        bgmFilter.connect(bgmDuckGain);
        bgmDuckGain.connect(masterGain);
        masterGain.connect(compressor);
        compressor.connect(ctx.destination);

        this.masterGain = masterGain;
        this.sfxBus = sfxBus;
        this.bgmBus = bgmBus;
        this.bgmFilter = bgmFilter;
        this.bgmDuckGain = bgmDuckGain;

        this.noiseBuffer = this.createNoiseBuffer(ctx);
        this.pulse25Wave = this.createPulseWave(ctx, 0.25);
        this.pulse125Wave = this.createPulseWave(ctx, 0.125);
        this.warmKeysWave = this.createWarmKeysWave(ctx);
    }

    private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
        const length = Math.max(1, Math.floor(ctx.sampleRate * 1.5));
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        return buffer;
    }

    private createPulseWave(ctx: AudioContext, duty: number): PeriodicWave {
        const harmonics = 24;
        const real = new Float32Array(harmonics + 1);
        const imag = new Float32Array(harmonics + 1);
        for (let n = 1; n <= harmonics; n++) {
            const rolloff = Math.exp(-n * 0.075);
            real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty) * rolloff;
        }
        return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    }

    private createWarmKeysWave(ctx: AudioContext): PeriodicWave {
        const real = new Float32Array([0, 0, 0, 0, 0, 0]);
        const imag = new Float32Array([0, 1.0, 0.28, 0.09, 0.03, 0.012]);
        return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    }

    private syncBusGains(smooth = true): void {
        const ctx = this.ctx;
        if (!ctx || !this.masterGain || !this.sfxBus || !this.bgmBus || !this.bgmFilter) {
            return;
        }
        const settings = this.getAudioSettings();
        const now = ctx.currentTime;
        const targetMaster = GameStore.isSoundEnabled() ? 1 : 0;
        const targetSfx = clamp(settings.sfxVolume, 0, 2);
        const targetBgm = settings.bgmEnabled ? clamp(settings.bgmVolume, 0, 2) : 0;
        const targetCutoff = getBgmFilterCutoff(resolvePreset(settings.synthFallbackPreset));

        if (smooth) {
            this.masterGain.gain.cancelScheduledValues(now);
            this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
            this.masterGain.gain.linearRampToValueAtTime(targetMaster, now + MUTE_RAMP_SEC);

            this.sfxBus.gain.setTargetAtTime(targetSfx, now, 0.015);
            this.bgmBus.gain.setTargetAtTime(targetBgm, now, 0.025);
            this.musicBus?.gain.setTargetAtTime(targetBgm, now, 0.025);
            this.bgmFilter.frequency.setTargetAtTime(targetCutoff, now, 0.06);
        } else {
            this.masterGain.gain.setValueAtTime(targetMaster, now);
            this.sfxBus.gain.setValueAtTime(targetSfx, now);
            this.bgmBus.gain.setValueAtTime(targetBgm, now);
            this.musicBus?.gain.setValueAtTime(targetBgm, now);
            this.bgmFilter.frequency.setValueAtTime(targetCutoff, now);
        }
    }

    private onContextRunning(): void {
        const ctx = this.ctx;
        if (!ctx || ctx.state !== 'running') return;

        this.syncBusGains(true);

        if (this.activeBgmTrack) {
            this.activeBgmTrack.nextNoteTime = ctx.currentTime + 0.03;
            if (!this.activeBgmTrack.fadeStarted && !this.activeBgmTrack.fadingOut) {
                this.fadeInSynthTrack(this.activeBgmTrack, CROSSFADE_SEC * 0.7);
            }
            this.ensureBgmSchedulerRunning();
            return;
        }

        const settings = this.getAudioSettings();
        if (
            this.lastRequestedBgmKey &&
            !this.activeBgmKey &&
            GameStore.isSoundEnabled() &&
            settings.bgmEnabled
        ) {
            this.resumeRequestedBgmAfterUnlock();
        }
    }

    private resumeRequestedBgmAfterUnlock(): void {
        if (!this.lastRequestedBgmKey) return;
        const key = this.lastRequestedBgmKey;
        let cfg: GameConfig | null = null;
        try {
            cfg = GameStore.getConfig();
        } catch {
            cfg = null;
        }
        if (this.lastBgmScene && cfg && this.isSceneAlive(this.lastBgmScene)) {
            this.startBgm(this.lastBgmScene, key, cfg);
        } else {
            this.activeBgmKey = key;
            this.startSynthBgmTrack(key, resolvePreset(this.getAudioSettings().synthFallbackPreset));
        }
    }

    private isSceneAlive(scene: Scene | null): scene is Scene {
        if (!scene) return false;
        const sys = (scene as unknown as { sys?: { isActive?: () => boolean } }).sys;
        return Boolean(sys && scene.cache && scene.sound);
    }

    public unlock(): void {
        const ctx = this.ensureContext();
        if (!ctx) return;

        if (isPaused(ctx)) {
            ctx.resume()
                .then(() => {
                    this.onContextRunning();
                })
                .catch(() => {});
        } else if (ctx.state === 'running') {
            this.onContextRunning();
        }
    }

    private duckBgm(factor = 0.45, durationSec = 0.32): void {
        const ctx = this.ctx;
        if (ctx && this.bgmDuckGain && ctx.state === 'running') {
            const now = ctx.currentTime;
            const attack = 0.02;
            const hold = Math.max(0.06, durationSec * 0.35);
            const release = Math.max(0.12, durationSec * 0.65);

            this.bgmDuckGain.gain.cancelScheduledValues(now);
            this.bgmDuckGain.gain.setValueAtTime(this.bgmDuckGain.gain.value, now);
            this.bgmDuckGain.gain.linearRampToValueAtTime(clamp(factor, 0.1, 1), now + attack);
            this.bgmDuckGain.gain.setValueAtTime(clamp(factor, 0.1, 1), now + attack + hold);
            this.bgmDuckGain.gain.linearRampToValueAtTime(1, now + attack + hold + release);
        }

        if (
            this.activePhaserBgm &&
            !this.activePhaserBgm.pendingRemove &&
            this.activePhaserBgm.isPlaying &&
            typeof window !== 'undefined'
        ) {
            if (this.phaserDuckTimerId !== null) {
                window.clearTimeout(this.phaserDuckTimerId);
                this.phaserDuckTimerId = null;
            }
            const snd = this.activePhaserBgm;
            const baseVol = clamp(this.getAudioSettings().bgmVolume, 0, 1.5);
            setPhaserSoundVolume(snd, baseVol * factor);
            this.phaserDuckTimerId = window.setTimeout(() => {
                this.phaserDuckTimerId = null;
                if (this.activePhaserBgm === snd && !snd.pendingRemove && snd.manager) {
                    setPhaserSoundVolume(snd, clamp(this.getAudioSettings().bgmVolume, 0, 1.5));
                }
            }, Math.round(durationSec * 1000));
        }
    }

    public playSfx(scene: Scene, key: string, opts?: SfxOptions): void {
        this.bindWebViewLifecycle();
        this.bindAutoUnlockListeners();

        if (!GameStore.isSoundEnabled()) return;
        const settings = this.getAudioSettings();
        if (settings.sfxVolume <= 0) return;

        const pitch = clamp(opts?.pitch ?? 0, -24, 24);
        const volume = clamp(opts?.volume ?? 1, 0, 2);
        const intensity = clamp(opts?.intensity ?? 0.5, 0, 1);

        if (volume <= 0) return;

        // 1. Check external Phaser audio asset first, then alias fallback
        let externalKey: string | null = null;
        try {
            if (scene?.cache?.audio?.exists(key)) {
                externalKey = key;
            } else {
                const alias = SFX_ALIAS_MAP[key];
                if (alias && scene?.cache?.audio?.exists(alias)) {
                    externalKey = alias;
                }
            }
        } catch {
            externalKey = null;
        }

        if (externalKey) {
            const takes = this.getTakes(scene, externalKey);
            const take = takes[Math.floor(Math.random() * takes.length)];
            // Sounds with several takes repeat often, so they also vary a little in pitch; tuned ones stay in tune
            const detune = pitch * 100 + (takes.length > 1 ? (Math.random() * 2 - 1) * 45 : 0);
            const buffer: unknown = scene.cache.audio.get(take);
            if (typeof AudioBuffer !== 'undefined' && buffer instanceof AudioBuffer) {
                this.whenRunning(() => this.playBuffer(key, buffer, detune, volume, intensity));
                return;
            }
            try {
                const extVolume = clamp(settings.sfxVolume * volume, 0, 1.5);
                if (DUCKING_SFX_KEYS.has(key)) {
                    this.duckBgm(0.45, 0.32);
                }
                scene.sound.play(take, {
                    volume: extVolume,
                    detune
                });
                return;
            } catch {
                // Fall back to Web Audio synthesizer
            }
        }

        // 2. Web Audio layered synth fallback
        this.whenRunning(() => this.triggerSynthSfx(SYNTH_ALIAS_MAP[key] ?? key, pitch, volume, intensity));
    }

    /** The sound itself plus any numbered takes of it (`key_2`, `key_3`, ...). */
    private getTakes(scene: Scene, key: string): string[] {
        const takes = [key];
        while (scene.cache.audio.exists(`${key}_${takes.length + 1}`)) takes.push(`${key}_${takes.length + 1}`);
        return takes;
    }

    private playBuffer(key: string, buffer: AudioBuffer, detune: number, volume: number, intensity: number): void {
        const ctx = this.ctx;
        if (!ctx || !this.sfxBus) return;
        const nowMs = performance.now();
        const gap = FAST_COOLDOWN_KEYS.has(key) ? FAST_TICK_COOLDOWN_MS : DEFAULT_COOLDOWN_MS;
        if (nowMs - (this.keyLastPlayedMs.get(key) ?? -Infinity) < gap) return;
        this.keyLastPlayedMs.set(key, nowMs);
        if (DUCKING_SFX_KEYS.has(key)) this.duckBgm(0.45, Math.max(0.32, buffer.duration * 0.7));

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = Math.pow(2, detune / 1200);
        const gain = ctx.createGain();
        gain.gain.value = volume * (0.75 + intensity * 0.5);
        source.connect(gain);
        gain.connect(this.sfxBus);
        source.onended = () => gain.disconnect();
        source.start();
    }

    /** Runs now, or right after the browser lets sound start; a stale sound is dropped instead. */
    private whenRunning(play: () => void): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.sfxBus) return;
        this.syncBusGains(true);

        if (ctx.state === 'running') {
            play();
        } else if (isPaused(ctx)) {
            const requestedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            ctx.resume()
                .then(() => {
                    this.onContextRunning();
                    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
                    if (nowMs - requestedAt < 180 && GameStore.isSoundEnabled()) {
                        play();
                    }
                })
                .catch(() => {});
        }
    }

    private triggerSynthSfx(key: string, pitchSemitones: number, volumeMult: number, intensity: number): void {
        const ctx = this.ctx;
        const sfxBus = this.sfxBus;
        if (!ctx || !sfxBus || ctx.state !== 'running') return;

        // Per-key cooldown guard
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const cooldownMs = FAST_COOLDOWN_KEYS.has(key) ? FAST_TICK_COOLDOWN_MS : DEFAULT_COOLDOWN_MS;
        const lastPlayed = this.keyLastPlayedMs.get(key) ?? -Infinity;
        if (nowMs - lastPlayed < cooldownMs) {
            return;
        }

        // Per-key concurrency guard
        const currentKeyCount = this.keyActiveCount.get(key) ?? 0;
        if (currentKeyCount >= PER_KEY_MAX_CONCURRENT) {
            return;
        }

        // Global polyphony guard
        if (this.activeSynthVoices >= MAX_SYNTH_VOICES) {
            return;
        }

        this.keyLastPlayedMs.set(key, nowMs);
        this.keyActiveCount.set(key, currentKeyCount + 1);

        if (DUCKING_SFX_KEYS.has(key)) {
            this.duckBgm(0.45, 0.32);
        }

        // Track voices spawned by this SFX instance so per-key active count decrements accurately
        let pendingVoices = 0;
        let released = false;
        const releaseKeySlot = () => {
            if (released) return;
            released = true;
            const prev = this.keyActiveCount.get(key) ?? 1;
            if (prev <= 1) {
                this.keyActiveCount.delete(key);
            } else {
                this.keyActiveCount.set(key, prev - 1);
            }
        };

        const onVoiceEnded = () => {
            pendingVoices = Math.max(0, pendingVoices - 1);
            if (pendingVoices === 0) {
                releaseKeySlot();
            }
        };

        // Subtle organic variation (±40 cents pitch, ±10% velocity) + explicit opts
        const jitterRangeCents = key === 'sfx_score_tick' ? 18 : 40;
        const jitterCents = (Math.random() * 2 - 1) * jitterRangeCents;
        const pitchMult = Math.pow(2, pitchSemitones / 12) * Math.pow(2, jitterCents / 1200);
        const velMult = volumeMult * (0.9 + Math.random() * 0.2);

        const t0 = ctx.currentTime + 0.002;

        const tone = (
            offsetSec: number,
            freq: number,
            wave: SynthWave,
            duration: number,
            gain: number,
            extra?: Partial<Omit<ToneParams, 'bus' | 'startTime' | 'freq' | 'wave' | 'duration' | 'gain' | 'trackSfxVoice' | 'onEnded'>>
        ) => {
            const spawned = this.spawnTone({
                bus: sfxBus,
                startTime: t0 + offsetSec,
                duration,
                freq: Math.max(24, freq * pitchMult),
                endFreq: extra?.endFreq ? Math.max(24, extra.endFreq * pitchMult) : undefined,
                wave,
                gain: gain * velMult,
                attack: extra?.attack,
                decay: extra?.decay,
                sustainLevel: extra?.sustainLevel,
                release: extra?.release,
                filterType: extra?.filterType,
                filterFreq: extra?.filterFreq,
                filterEndFreq: extra?.filterEndFreq,
                filterQ: extra?.filterQ,
                detuneCents: extra?.detuneCents,
                trackSfxVoice: true,
                onEnded: onVoiceEnded
            });
            if (spawned) {
                pendingVoices += 1;
            }
        };

        const noise = (
            offsetSec: number,
            duration: number,
            gain: number,
            filterType: BiquadFilterType,
            filterFreq: number,
            extra?: { filterEndFreq?: number; filterQ?: number; attack?: number; release?: number }
        ) => {
            const spawned = this.spawnNoise({
                bus: sfxBus,
                startTime: t0 + offsetSec,
                duration,
                gain: gain * velMult,
                filterType,
                filterFreq,
                filterEndFreq: extra?.filterEndFreq,
                filterQ: extra?.filterQ,
                attack: extra?.attack,
                release: extra?.release,
                trackSfxVoice: true,
                onEnded: onVoiceEnded
            });
            if (spawned) {
                pendingVoices += 1;
            }
        };

        const phrase = (
            notes: ReadonlyArray<{ offset: number; freq: number; duration: number; endFreq?: number }>,
            wave: SynthWave,
            gain: number,
            extra?: { attack?: number; release?: number; filterType?: BiquadFilterType; filterFreq?: number }
        ) => {
            const scaled = notes.map((n) => ({
                startTime: t0 + n.offset,
                freq: Math.max(24, n.freq * pitchMult),
                endFreq: n.endFreq ? Math.max(24, n.endFreq * pitchMult) : undefined,
                duration: n.duration
            }));
            const spawned = this.spawnMonoPhrase(sfxBus, scaled, wave, gain * velMult, {
                attack: extra?.attack,
                release: extra?.release,
                filterType: extra?.filterType,
                filterFreq: extra?.filterFreq,
                trackSfxVoice: true,
                onEnded: onVoiceEnded
            });
            if (spawned) {
                pendingVoices += 1;
            }
        };

        this.synthesizeSfxKey(key, intensity, tone, noise, phrase);

        if (pendingVoices === 0) {
            releaseKeySlot();
        }
    }

    private synthesizeSfxKey(
        key: string,
        intensity: number,
        tone: (
            offsetSec: number,
            freq: number,
            wave: SynthWave,
            duration: number,
            gain: number,
            extra?: Partial<Omit<ToneParams, 'bus' | 'startTime' | 'freq' | 'wave' | 'duration' | 'gain' | 'trackSfxVoice' | 'onEnded'>>
        ) => void,
        noise: (
            offsetSec: number,
            duration: number,
            gain: number,
            filterType: BiquadFilterType,
            filterFreq: number,
            extra?: { filterEndFreq?: number; filterQ?: number; attack?: number; release?: number }
        ) => void,
        phrase: (
            notes: ReadonlyArray<{ offset: number; freq: number; duration: number; endFreq?: number }>,
            wave: SynthWave,
            gain: number,
            extra?: { attack?: number; release?: number; filterType?: BiquadFilterType; filterFreq?: number }
        ) => void
    ): void {
        switch (key) {
            case 'sfx_ui_tap': {
                // Soft woody pop/click
                tone(0, 520, 'triangle', 0.048, 0.22, {
                    endFreq: 300,
                    attack: 0.002,
                    release: 0.036,
                    filterType: 'lowpass',
                    filterFreq: 1900
                });
                tone(0.002, 1040, 'sine', 0.026, 0.09, {
                    endFreq: 760,
                    attack: 0.002,
                    release: 0.02
                });
                noise(0, 0.015, 0.09, 'bandpass', 1750, { filterQ: 2.2, attack: 0.001, release: 0.012 });
                break;
            }

            case 'sfx_ui_toggle': {
                // Crisp two-note blip
                tone(0, 523.25, 'pulse25', 0.052, 0.14, {
                    attack: 0.003,
                    release: 0.035,
                    filterType: 'lowpass',
                    filterFreq: 2800
                });
                tone(0.052, 698.46, 'pulse25', 0.072, 0.16, {
                    attack: 0.003,
                    release: 0.052,
                    filterType: 'lowpass',
                    filterFreq: 3200
                });
                tone(0.052, 698.46, 'triangle', 0.075, 0.12, { attack: 0.003, release: 0.055 });
                break;
            }

            case 'sfx_denied': {
                // Gentle low double buzz
                tone(0, 185, 'sawtooth', 0.088, 0.14, {
                    endFreq: 162,
                    attack: 0.005,
                    release: 0.04,
                    filterType: 'lowpass',
                    filterFreq: 680
                });
                tone(0, 92.5, 'triangle', 0.09, 0.16, { endFreq: 84, attack: 0.005, release: 0.045 });
                tone(0.105, 152, 'sawtooth', 0.12, 0.14, {
                    endFreq: 128,
                    attack: 0.005,
                    release: 0.065,
                    filterType: 'lowpass',
                    filterFreq: 560
                });
                tone(0.105, 76, 'triangle', 0.12, 0.16, { endFreq: 66, attack: 0.005, release: 0.065 });
                break;
            }

            case 'sfx_card_draw': {
                // Paper flick bandpassed noise swish
                noise(0, 0.078, 0.18, 'bandpass', 1400, {
                    filterEndFreq: 3400,
                    filterQ: 2.3,
                    attack: 0.008,
                    release: 0.055
                });
                noise(0.012, 0.02, 0.11, 'highpass', 2900, { attack: 0.002, release: 0.015 });
                tone(0.004, 260, 'triangle', 0.045, 0.07, {
                    endFreq: 420,
                    attack: 0.004,
                    release: 0.032,
                    filterType: 'lowpass',
                    filterFreq: 1200
                });
                break;
            }

            case 'sfx_card_select': {
                // Light crisp pluck/lift
                tone(0, 587.33, 'triangle', 0.06, 0.19, {
                    endFreq: 783.99,
                    attack: 0.002,
                    release: 0.045
                });
                tone(0.012, 1174.66, 'sine', 0.048, 0.09, { attack: 0.003, release: 0.038 });
                noise(0, 0.016, 0.07, 'bandpass', 2600, { filterQ: 2.0, attack: 0.001, release: 0.012 });
                break;
            }

            case 'sfx_card_play': {
                // Rising whoosh + tactile snap
                noise(0, 0.125, 0.17, 'bandpass', 650, {
                    filterEndFreq: 2900,
                    filterQ: 1.7,
                    attack: 0.015,
                    release: 0.075
                });
                tone(0, 330, 'triangle', 0.105, 0.16, {
                    endFreq: 680,
                    attack: 0.008,
                    release: 0.065,
                    filterType: 'lowpass',
                    filterFreq: 2600
                });
                tone(0.072, 540, 'triangle', 0.048, 0.22, {
                    endFreq: 210,
                    attack: 0.002,
                    release: 0.038
                });
                noise(0.072, 0.026, 0.18, 'bandpass', 2200, {
                    filterQ: 1.8,
                    attack: 0.001,
                    release: 0.02
                });
                break;
            }

            case 'sfx_hit': {
                // Slash transient + punchy mid-low thump; intensity scales punch
                const punch = 0.65 + intensity * 0.7;
                noise(0, 0.068, 0.2 * punch, 'bandpass', 3200, {
                    filterEndFreq: 880,
                    filterQ: 1.3,
                    attack: 0.002,
                    release: 0.055
                });
                tone(0, 420, 'pulse25', 0.034, 0.12 * punch, {
                    endFreq: 120,
                    attack: 0.002,
                    release: 0.026,
                    filterType: 'lowpass',
                    filterFreq: 2100
                });
                tone(0.006, 215, 'triangle', 0.135, 0.28 * punch, {
                    endFreq: 56,
                    attack: 0.002,
                    release: 0.11
                });
                tone(0.008, 270, 'sawtooth', 0.088, 0.14 * punch, {
                    endFreq: 82,
                    attack: 0.003,
                    release: 0.07,
                    filterType: 'lowpass',
                    filterFreq: 1250,
                    filterEndFreq: 320
                });
                break;
            }

            case 'sfx_heavy_hit': {
                // Big impact + sub bass drop + crunch + metallic ring
                const punch = 0.78 + intensity * 0.52;
                tone(0, 140, 'sine', 0.34, 0.36 * punch, {
                    endFreq: 36,
                    attack: 0.003,
                    release: 0.26
                });
                tone(0.004, 240, 'sawtooth', 0.21, 0.2 * punch, {
                    endFreq: 50,
                    attack: 0.003,
                    release: 0.16,
                    filterType: 'lowpass',
                    filterFreq: 1200,
                    filterEndFreq: 240
                });
                noise(0, 0.165, 0.28 * punch, 'bandpass', 1850, {
                    filterEndFreq: 420,
                    filterQ: 1.1,
                    attack: 0.002,
                    release: 0.13
                });
                tone(0.012, 780, 'triangle', 0.26, 0.11 * punch, {
                    attack: 0.002,
                    release: 0.23
                });
                tone(0.014, 1342, 'sine', 0.22, 0.08 * punch, {
                    attack: 0.002,
                    release: 0.19
                });
                break;
            }

            case 'sfx_enemy_hit': {
                // Darker heavy thud
                const punch = 0.8 + intensity * 0.4;
                tone(0, 155, 'triangle', 0.23, 0.32 * punch, {
                    endFreq: 42,
                    attack: 0.003,
                    release: 0.18
                });
                tone(0.005, 175, 'sawtooth', 0.19, 0.18 * punch, {
                    endFreq: 54,
                    attack: 0.004,
                    release: 0.15,
                    filterType: 'lowpass',
                    filterFreq: 640,
                    filterEndFreq: 180
                });
                noise(0, 0.115, 0.2 * punch, 'lowpass', 780, {
                    filterEndFreq: 260,
                    attack: 0.002,
                    release: 0.095
                });
                break;
            }

            case 'sfx_block': {
                // Metallic shield clank: inharmonic partials + crisp noise tick
                noise(0, 0.028, 0.2, 'bandpass', 3400, {
                    filterQ: 2.4,
                    attack: 0.001,
                    release: 0.022
                });
                tone(0, 185, 'triangle', 0.065, 0.2, {
                    endFreq: 112,
                    attack: 0.002,
                    release: 0.05
                });
                tone(0.003, 520, 'triangle', 0.18, 0.17, { attack: 0.002, release: 0.155 });
                tone(0.003, 520 * 1.47, 'sine', 0.145, 0.13, { attack: 0.002, release: 0.125 });
                tone(0.004, 520 * 2.13, 'sine', 0.105, 0.09, { attack: 0.002, release: 0.09 });
                break;
            }

            case 'sfx_heal': {
                // Warm ascending major-7 chime arpeggio with shimmer
                const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
                notes.forEach((freq, idx) => {
                    const offset = idx * 0.065;
                    const dur = idx === notes.length - 1 ? 0.34 : 0.22;
                    tone(offset, freq, 'triangle', dur, 0.16, {
                        attack: 0.008,
                        release: dur * 0.78
                    });
                    if (idx >= 2) {
                        tone(offset + 0.012, freq * 2, 'sine', dur * 0.85, 0.055, {
                            attack: 0.01,
                            release: dur * 0.72
                        });
                    }
                });
                break;
            }

            case 'sfx_buff': {
                // Rising power-up sweep + golden sparkle arpeggio
                tone(0, 261.63, 'pulse25', 0.25, 0.15, {
                    endFreq: 523.25,
                    attack: 0.012,
                    release: 0.09,
                    filterType: 'lowpass',
                    filterFreq: 950,
                    filterEndFreq: 3600
                });
                const sparkle = [587.33, 739.99, 880.0, 1174.66];
                sparkle.forEach((freq, idx) => {
                    const offset = 0.072 + idx * 0.052;
                    const dur = idx === sparkle.length - 1 ? 0.26 : 0.15;
                    tone(offset, freq, 'pulse125', dur, 0.12, {
                        attack: 0.004,
                        release: dur * 0.78,
                        filterType: 'lowpass',
                        filterFreq: 3800
                    });
                    if (idx === sparkle.length - 1) {
                        tone(offset, freq * 0.5, 'triangle', dur, 0.11, {
                            attack: 0.004,
                            release: dur * 0.75
                        });
                    }
                });
                break;
            }

            case 'sfx_serve': {
                // Cozy cafe service bell: bright bell partials 1 : 2.76 : 5.4 ratio with warm decay
                const base = 987.77; // B5 cozy counter bell
                noise(0, 0.014, 0.12, 'bandpass', 4600, {
                    filterQ: 2.5,
                    attack: 0.001,
                    release: 0.01
                });
                tone(0, base, 'sine', 0.62, 0.24, { attack: 0.002, release: 0.56 });
                tone(0, base * 2.76, 'sine', 0.36, 0.12, { attack: 0.002, release: 0.32 });
                tone(0, base * 5.4, 'sine', 0.15, 0.065, { attack: 0.001, release: 0.13 });
                tone(0.004, base * 0.5, 'triangle', 0.28, 0.07, { attack: 0.004, release: 0.25 });
                break;
            }

            case 'sfx_wave_clear': {
                // Bell + short upbeat major flourish
                const bellBase = 880;
                tone(0, bellBase, 'sine', 0.42, 0.2, { attack: 0.002, release: 0.38 });
                tone(0, bellBase * 2.76, 'sine', 0.24, 0.09, { attack: 0.002, release: 0.21 });
                tone(0, bellBase * 5.4, 'sine', 0.1, 0.05, { attack: 0.001, release: 0.085 });

                phrase(
                    [
                        { offset: 0.08, freq: 523.25, duration: 0.072 },
                        { offset: 0.155, freq: 659.25, duration: 0.072 },
                        { offset: 0.23, freq: 783.99, duration: 0.075 },
                        { offset: 0.31, freq: 1046.5, duration: 0.34 }
                    ],
                    'pulse25',
                    0.15,
                    { attack: 0.004, release: 0.18, filterType: 'lowpass', filterFreq: 3400 }
                );
                tone(0.31, 659.25, 'triangle', 0.34, 0.12, { attack: 0.006, release: 0.26 });
                break;
            }

            case 'sfx_victory': {
                // Bright 16-bit fanfare ~1.15s: pulse lead + harmony + bass + bell finish
                phrase(
                    [
                        { offset: 0.0, freq: 523.25, duration: 0.115 },
                        { offset: 0.13, freq: 659.25, duration: 0.115 },
                        { offset: 0.26, freq: 783.99, duration: 0.115 },
                        { offset: 0.39, freq: 880.0, duration: 0.1 },
                        { offset: 0.5, freq: 783.99, duration: 0.12 },
                        { offset: 0.64, freq: 1046.5, duration: 0.51 }
                    ],
                    'pulse25',
                    0.17,
                    { attack: 0.005, release: 0.26, filterType: 'lowpass', filterFreq: 3500 }
                );

                // Warm harmony channel
                phrase(
                    [
                        { offset: 0.0, freq: 392.0, duration: 0.24 },
                        { offset: 0.26, freq: 523.25, duration: 0.23 },
                        { offset: 0.64, freq: 659.25, duration: 0.5 }
                    ],
                    'triangle',
                    0.13,
                    { attack: 0.008, release: 0.28 }
                );
                tone(0.64, 783.99, 'warmKeys', 0.49, 0.11, { attack: 0.01, release: 0.34 });

                // Bass foundation channel
                phrase(
                    [
                        { offset: 0.0, freq: 130.81, duration: 0.24 },
                        { offset: 0.26, freq: 196.0, duration: 0.35 },
                        { offset: 0.64, freq: 130.81, duration: 0.51 }
                    ],
                    'triangle',
                    0.2,
                    { attack: 0.006, release: 0.3 }
                );

                // Cafe bell finish at final chord
                tone(0.64, 1046.5, 'sine', 0.52, 0.16, { attack: 0.002, release: 0.46 });
                tone(0.64, 1046.5 * 2.76, 'sine', 0.28, 0.075, { attack: 0.002, release: 0.24 });
                break;
            }

            case 'sfx_defeat': {
                // Gentle cozy descending minor sting ~0.95s
                phrase(
                    [
                        { offset: 0.0, freq: 440.0, duration: 0.2 },
                        { offset: 0.21, freq: 392.0, duration: 0.2 },
                        { offset: 0.42, freq: 349.23, duration: 0.2 },
                        { offset: 0.63, freq: 329.63, duration: 0.34, endFreq: 316.0 }
                    ],
                    'triangle',
                    0.19,
                    { attack: 0.012, release: 0.22, filterType: 'lowpass', filterFreq: 2100 }
                );
                phrase(
                    [
                        { offset: 0.0, freq: 146.83, duration: 0.4 },
                        { offset: 0.42, freq: 116.54, duration: 0.2 },
                        { offset: 0.63, freq: 110.0, duration: 0.34 }
                    ],
                    'warmKeys',
                    0.16,
                    { attack: 0.014, release: 0.24 }
                );
                tone(0.63, 261.63, 'sine', 0.32, 0.11, { attack: 0.015, release: 0.25 });
                break;
            }

            case 'sfx_stamp': {
                // Receipt rubber-stamp slam: low thump + crisp paper slap noise
                tone(0, 165, 'triangle', 0.115, 0.32, {
                    endFreq: 46,
                    attack: 0.002,
                    release: 0.09
                });
                noise(0.003, 0.052, 0.26, 'bandpass', 1680, {
                    filterQ: 1.4,
                    attack: 0.002,
                    release: 0.04
                });
                noise(0.001, 0.022, 0.16, 'highpass', 3200, {
                    attack: 0.001,
                    release: 0.017
                });
                break;
            }

            case 'sfx_print_tick': {
                // Tiny thermal printer mechanical tick
                noise(0, 0.015, 0.13, 'bandpass', 2700, {
                    filterQ: 3.0,
                    attack: 0.001,
                    release: 0.012
                });
                tone(0, 1120, 'triangle', 0.014, 0.09, {
                    endFreq: 640,
                    attack: 0.001,
                    release: 0.011
                });
                break;
            }

            case 'sfx_score_tick': {
                // Very short bright tick supporting rising opts.pitch for count-ups
                tone(0, 784, 'pulse25', 0.036, 0.13, {
                    attack: 0.002,
                    release: 0.028,
                    filterType: 'lowpass',
                    filterFreq: 4400
                });
                tone(0, 1568, 'sine', 0.028, 0.075, {
                    attack: 0.002,
                    release: 0.022
                });
                break;
            }

            case 'sfx_turn_player': {
                // Upbeat warm two-note cue
                tone(0, 392.0, 'triangle', 0.095, 0.17, { attack: 0.005, release: 0.06 });
                tone(0, 392.0, 'pulse25', 0.085, 0.09, {
                    attack: 0.005,
                    release: 0.055,
                    filterType: 'lowpass',
                    filterFreq: 2600
                });
                tone(0.078, 523.25, 'triangle', 0.18, 0.19, { attack: 0.005, release: 0.13 });
                tone(0.078, 659.25, 'sine', 0.17, 0.11, { attack: 0.008, release: 0.13 });
                break;
            }

            case 'sfx_turn_enemy': {
                // Low tense two-note cue
                tone(0, 164.81, 'sawtooth', 0.115, 0.14, {
                    attack: 0.006,
                    release: 0.07,
                    filterType: 'lowpass',
                    filterFreq: 920
                });
                tone(0, 164.81, 'triangle', 0.12, 0.15, { attack: 0.006, release: 0.075 });
                tone(0.105, 130.81, 'sawtooth', 0.2, 0.15, {
                    endFreq: 122,
                    attack: 0.006,
                    release: 0.14,
                    filterType: 'lowpass',
                    filterFreq: 780
                });
                tone(0.105, 185.0, 'triangle', 0.18, 0.08, { attack: 0.01, release: 0.13 });
                break;
            }

            case 'sfx_portal': {
                // Magical shimmering arpeggio swirl
                const swirl = [523.25, 587.33, 659.25, 783.99, 987.77, 1174.66, 1318.51];
                swirl.forEach((freq, idx) => {
                    const offset = idx * 0.048;
                    const dur = idx === swirl.length - 1 ? 0.3 : 0.18;
                    tone(offset, freq, 'sine', dur, 0.13, {
                        attack: 0.008,
                        release: dur * 0.8
                    });
                });
                phrase(
                    swirl.map((freq, idx) => ({
                        offset: idx * 0.048 + 0.006,
                        freq,
                        duration: idx === swirl.length - 1 ? 0.24 : 0.042
                    })),
                    'pulse125',
                    0.06,
                    { attack: 0.005, release: 0.14, filterType: 'lowpass', filterFreq: 3600 }
                );
                noise(0, 0.36, 0.1, 'bandpass', 720, {
                    filterEndFreq: 2700,
                    filterQ: 3.0,
                    attack: 0.04,
                    release: 0.22
                });
                break;
            }

            case 'sfx_whoosh': {
                // Soft air swish
                noise(0, 0.15, 0.18, 'bandpass', 620, {
                    filterEndFreq: 2350,
                    filterQ: 1.5,
                    attack: 0.028,
                    release: 0.095
                });
                tone(0.01, 300, 'sine', 0.12, 0.06, {
                    endFreq: 560,
                    attack: 0.02,
                    release: 0.08
                });
                break;
            }

            default: {
                // Pleasant deterministic blip based on key hash
                const h = hashString(key);
                const pentatonic = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
                const root = pentatonic[h % pentatonic.length];
                const wave: SynthWave = (h & 1) === 0 ? 'triangle' : 'pulse25';
                tone(0, root, wave, 0.08, 0.16, {
                    endFreq: root * 1.12,
                    attack: 0.004,
                    release: 0.06,
                    filterType: 'lowpass',
                    filterFreq: 2800
                });
                tone(0.032, root * 1.5, 'sine', 0.065, 0.08, {
                    attack: 0.004,
                    release: 0.05
                });
                break;
            }
        }
    }

    private spawnMonoPhrase(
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
        if (!ctx || ctx.state !== 'running' || notes.length === 0) return false;
        if (opts?.trackSfxVoice && this.activeSynthVoices >= MAX_SYNTH_VOICES) {
            return false;
        }

        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        let filter: BiquadFilterNode | null = null;

        if (wave === 'pulse25' && this.pulse25Wave) {
            osc.setPeriodicWave(this.pulse25Wave);
        } else if (wave === 'pulse125' && this.pulse125Wave) {
            osc.setPeriodicWave(this.pulse125Wave);
        } else if (wave === 'warmKeys' && this.warmKeysWave) {
            osc.setPeriodicWave(this.warmKeysWave);
        } else {
            osc.type = wave === 'pulse25' || wave === 'pulse125' || wave === 'warmKeys' ? 'triangle' : wave;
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
            this.activeSynthVoices += 1;
        }

        osc.onended = () => {
            if (opts?.trackSfxVoice) {
                this.activeSynthVoices = Math.max(0, this.activeSynthVoices - 1);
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

    private spawnTone(params: ToneParams): boolean {
        const ctx = this.ctx;
        if (!ctx || ctx.state !== 'running') return false;
        if (params.trackSfxVoice && this.activeSynthVoices >= MAX_SYNTH_VOICES) {
            return false;
        }

        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        let filter: BiquadFilterNode | null = null;

        if (params.wave === 'pulse25' && this.pulse25Wave) {
            osc.setPeriodicWave(this.pulse25Wave);
        } else if (params.wave === 'pulse125' && this.pulse125Wave) {
            osc.setPeriodicWave(this.pulse125Wave);
        } else if (params.wave === 'warmKeys' && this.warmKeysWave) {
            osc.setPeriodicWave(this.warmKeysWave);
        } else {
            osc.type =
                params.wave === 'pulse25' || params.wave === 'pulse125' || params.wave === 'warmKeys'
                    ? 'triangle'
                    : params.wave;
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
            this.activeSynthVoices += 1;
        }

        osc.onended = () => {
            if (params.trackSfxVoice) {
                this.activeSynthVoices = Math.max(0, this.activeSynthVoices - 1);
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

    private spawnNoise(params: NoiseParams): boolean {
        const ctx = this.ctx;
        if (!ctx || !this.noiseBuffer || ctx.state !== 'running') return false;
        if (params.trackSfxVoice && this.activeSynthVoices >= MAX_SYNTH_VOICES) {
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
            this.activeSynthVoices += 1;
        }

        src.onended = () => {
            if (params.trackSfxVoice) {
                this.activeSynthVoices = Math.max(0, this.activeSynthVoices - 1);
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

    public startBgm(scene: Scene, bgmKey: string, config: GameConfig): void {
        this.bindWebViewLifecycle();
        this.bindAutoUnlockListeners();

        this.lastRequestedBgmKey = bgmKey;
        this.lastBgmScene = scene;

        const bgmEnabled = config?.audioSettings?.bgmEnabled ?? this.getAudioSettings().bgmEnabled;
        const bgmVolume = clamp(config?.audioSettings?.bgmVolume ?? this.getAudioSettings().bgmVolume, 0, 2);
        const preset = resolvePreset(config?.audioSettings?.synthFallbackPreset);

        if (!GameStore.isSoundEnabled() || !bgmEnabled) {
            this.fadeOutActiveBgm(0.12);
            this.activeBgmKey = null;
            return;
        }

        // 0. Layered tune from the config
        const track = config.assets.music[bgmKey];
        const ctx = track && !this.brokenMusic.has(JSON.stringify(track)) && !isForceFallbackEnabled() ? this.ensureContext() : null;
        if (track && ctx && this.musicBus) {
            this.syncBusGains(true);
            this.fadeOutActiveBgm(CROSSFADE_SEC, true);
            this.activeBgmKey = bgmKey;
            void this.layered.play(ctx, this.musicBus, bgmKey, track).then((ok) => {
                if (ok) return;
                this.brokenMusic.add(JSON.stringify(track));
                if (this.lastRequestedBgmKey === bgmKey) this.startBgm(scene, bgmKey, config);
            });
            return;
        }
        this.layered.stop(CROSSFADE_SEC);

        // If already playing this exact track, just sync live volumes/preset
        if (this.activeBgmKey === bgmKey) {
            if (this.activePhaserBgm && !this.activePhaserBgm.pendingRemove && this.activePhaserBgm.isPlaying) {
                setPhaserSoundVolume(this.activePhaserBgm, bgmVolume);
                return;
            }
            if (this.activeBgmTrack && !this.activeBgmTrack.fadingOut) {
                this.activeBgmTrack.preset = preset;
                this.syncBusGains(true);
                this.ensureBgmSchedulerRunning();
                return;
            }
        }

        this.activeBgmKey = bgmKey;

        // 1. External Phaser BGM if loaded in cache
        let hasExternal = false;
        try {
            hasExternal = Boolean(scene?.cache?.audio?.exists(bgmKey));
        } catch {
            hasExternal = false;
        }

        if (hasExternal) {
            try {
                const previousPhaser = this.activePhaserBgm;
                this.activePhaserBgm = null;
                if (previousPhaser) {
                    this.fadeOutPhaserSound(previousPhaser, CROSSFADE_SEC);
                }
                if (this.activeBgmTrack) {
                    this.fadeOutSynthTrack(this.activeBgmTrack, CROSSFADE_SEC);
                    this.activeBgmTrack = null;
                }

                const snd = scene.sound.add(bgmKey, {
                    loop: true,
                    volume: 0
                }) as AdjustablePhaserSound;
                snd.play();
                this.activePhaserBgm = snd;
                this.fadeInPhaserSound(snd, bgmVolume, CROSSFADE_SEC);
                return;
            } catch {
                // Fall back to procedural synth BGM
            }
        }

        // 2. Procedural 16-bit BGM with smooth crossfade
        this.startSynthBgmTrack(bgmKey, preset);
    }

    private startSynthBgmTrack(bgmKey: string, preset: SynthPreset): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.bgmBus) return;
        this.syncBusGains(true);

        // Crossfade out any previous Phaser BGM
        if (this.activePhaserBgm) {
            const prevPhaser = this.activePhaserBgm;
            this.activePhaserBgm = null;
            this.fadeOutPhaserSound(prevPhaser, CROSSFADE_SEC);
        }

        // Crossfade out any previous synth track
        const hadPreviousTrack = this.activeBgmTrack !== null;
        if (this.activeBgmTrack) {
            this.fadeOutSynthTrack(this.activeBgmTrack, CROSSFADE_SEC);
            this.activeBgmTrack = null;
        }

        const trackGain = ctx.createGain();
        trackGain.gain.setValueAtTime(EPS, ctx.currentTime);
        trackGain.connect(this.bgmBus);

        const track: SynthBgmTrack = {
            id: this.nextTrackId++,
            key: bgmKey,
            mood: resolveBgmMood(bgmKey),
            preset,
            gainNode: trackGain,
            step: 0,
            nextNoteTime: ctx.currentTime + 0.04,
            fadingOut: false,
            fadeStarted: false,
            cleanupTimerId: null
        };

        this.activeBgmTrack = track;

        if (ctx.state === 'running') {
            this.fadeInSynthTrack(track, hadPreviousTrack ? CROSSFADE_SEC : 0.35);
        }

        this.ensureBgmSchedulerRunning();
    }

    private fadeInSynthTrack(track: SynthBgmTrack, fadeSec: number): void {
        const ctx = this.ctx;
        if (!ctx || track.fadingOut) return;
        track.fadeStarted = true;
        const now = ctx.currentTime;
        track.gainNode.gain.cancelScheduledValues(now);
        track.gainNode.gain.setValueAtTime(Math.max(EPS, track.gainNode.gain.value), now);
        track.gainNode.gain.linearRampToValueAtTime(1, now + Math.max(0.03, fadeSec));
    }

    private fadeOutSynthTrack(track: SynthBgmTrack, fadeSec: number): void {
        if (track.fadingOut) return;
        track.fadingOut = true;
        this.fadingOutTracks.add(track);

        const ctx = this.ctx;
        if (ctx && ctx.state === 'running') {
            const now = ctx.currentTime;
            track.gainNode.gain.cancelScheduledValues(now);
            track.gainNode.gain.setValueAtTime(Math.max(EPS, track.gainNode.gain.value), now);
            track.gainNode.gain.linearRampToValueAtTime(EPS, now + Math.max(0.03, fadeSec));
        }

        if (typeof window !== 'undefined') {
            track.cleanupTimerId = window.setTimeout(() => {
                track.cleanupTimerId = null;
                this.disposeSynthTrack(track);
            }, Math.round((fadeSec + 0.08) * 1000));
        } else {
            this.disposeSynthTrack(track);
        }
    }

    private disposeSynthTrack(track: SynthBgmTrack): void {
        if (track.cleanupTimerId !== null && typeof window !== 'undefined') {
            window.clearTimeout(track.cleanupTimerId);
            track.cleanupTimerId = null;
        }
        this.fadingOutTracks.delete(track);
        try {
            track.gainNode.disconnect();
        } catch {
            // Already disconnected
        }
    }

    private fadeInPhaserSound(sound: AdjustablePhaserSound, targetVol: number, fadeSec: number): void {
        if (typeof window === 'undefined') {
            setPhaserSoundVolume(sound, targetVol);
            return;
        }
        const steps = Math.max(4, Math.round((fadeSec * 1000) / 30));
        let currentStep = 0;
        const timerId = window.setInterval(() => {
            if (sound.pendingRemove || !sound.manager || this.activePhaserBgm !== sound) {
                window.clearInterval(timerId);
                this.phaserFadeTimers.delete(timerId);
                return;
            }
            currentStep += 1;
            const liveTarget = clamp(this.getAudioSettings().bgmVolume, 0, 1.5);
            const t = Math.min(1, currentStep / steps);
            setPhaserSoundVolume(sound, liveTarget * t);
            if (t >= 1) {
                window.clearInterval(timerId);
                this.phaserFadeTimers.delete(timerId);
            }
        }, 30);
        this.phaserFadeTimers.add(timerId);
    }

    private fadeOutPhaserSound(sound: AdjustablePhaserSound, fadeSec: number): void {
        if (sound.pendingRemove || !sound.manager) return;
        if (typeof window === 'undefined') {
            try {
                sound.stop();
                sound.destroy();
            } catch {
                // Ignore
            }
            return;
        }
        const startVol = typeof sound.volume === 'number' ? sound.volume : this.getAudioSettings().bgmVolume;
        const steps = Math.max(3, Math.round((fadeSec * 1000) / 30));
        let currentStep = 0;
        const timerId = window.setInterval(() => {
            if (sound.pendingRemove || !sound.manager) {
                window.clearInterval(timerId);
                this.phaserFadeTimers.delete(timerId);
                return;
            }
            currentStep += 1;
            const t = Math.min(1, currentStep / steps);
            setPhaserSoundVolume(sound, startVol * (1 - t));
            if (t >= 1) {
                window.clearInterval(timerId);
                this.phaserFadeTimers.delete(timerId);
                try {
                    sound.stop();
                    sound.destroy();
                } catch {
                    // Already destroyed
                }
            }
        }, 30);
        this.phaserFadeTimers.add(timerId);
    }

    private fadeOutActiveBgm(fadeSec: number, keepLayered = false): void {
        if (!keepLayered) this.layered.stop(fadeSec);
        if (this.activePhaserBgm) {
            const snd = this.activePhaserBgm;
            this.activePhaserBgm = null;
            this.fadeOutPhaserSound(snd, fadeSec);
        }
        if (this.activeBgmTrack) {
            this.fadeOutSynthTrack(this.activeBgmTrack, fadeSec);
            this.activeBgmTrack = null;
        }
        this.stopBgmScheduler();
    }

    private ensureBgmSchedulerRunning(): void {
        if (this.bgmSchedulerId !== null || typeof window === 'undefined') return;
        this.bgmSchedulerId = window.setInterval(() => {
            this.tickBgmScheduler();
        }, SCHEDULER_INTERVAL_MS);
    }

    private stopBgmScheduler(): void {
        if (this.bgmSchedulerId !== null && typeof window !== 'undefined') {
            window.clearInterval(this.bgmSchedulerId);
            this.bgmSchedulerId = null;
        }
    }

    private tickBgmScheduler(): void {
        const track = this.activeBgmTrack;
        if (!track || track.fadingOut) {
            this.stopBgmScheduler();
            return;
        }

        const settings = this.getAudioSettings();
        if (!GameStore.isSoundEnabled() || !settings.bgmEnabled) {
            this.fadeOutSynthTrack(track, MUTE_RAMP_SEC);
            this.activeBgmTrack = null;
            this.activeBgmKey = null;
            this.stopBgmScheduler();
            return;
        }

        // Support live hot-swap of preset & volumes
        const livePreset = resolvePreset(settings.synthFallbackPreset);
        if (track.preset !== livePreset) {
            track.preset = livePreset;
        }
        this.syncBusGains(true);

        const ctx = this.ctx;
        // Never schedule when AudioContext is not actively running
        if (!ctx || ctx.state !== 'running') {
            return;
        }

        if (!track.fadeStarted) {
            this.fadeInSynthTrack(track, 0.35);
        }

        // Resync clock cleanly after suspend/resume or background tab sleep
        if (track.nextNoteTime < ctx.currentTime - 0.14) {
            track.nextNoteTime = ctx.currentTime + 0.03;
        }

        const bpm = getBgmBpm(track.mood, track.preset);
        const sixteenthSec = 60 / bpm / 4;
        const swingRatio = getBgmSwing(track.mood, track.preset);

        while (track.nextNoteTime < ctx.currentTime + LOOKAHEAD_SEC) {
            const isOffbeat = track.step % 2 === 1;
            const swingOffset = isOffbeat ? sixteenthSec * swingRatio : 0;
            this.scheduleBgmStep(track, track.step, track.nextNoteTime + swingOffset, sixteenthSec);
            track.step = (track.step + 1) % 64;
            track.nextNoteTime += sixteenthSec;
        }
    }

    private scheduleBgmStep(track: SynthBgmTrack, step: number, time: number, stepSec: number): void {
        if (track.mood === 'title') {
            this.scheduleTitleStep(track, step, time, stepSec);
        } else if (track.mood === 'board') {
            this.scheduleBoardStep(track, step, time, stepSec);
        } else {
            this.scheduleBattleStep(track, step, time, stepSec);
        }
    }

    private scheduleTitleStep(track: SynthBgmTrack, step: number, time: number, stepSec: number): void {
        const bus = track.gainNode;
        const preset = track.preset;
        const bar = Math.floor(step / 16);
        const stepInBar = step % 16;
        const isTaiko = preset === 'taiko_dojo';
        const isArcade = preset === 'arcade_bright';

        // 1. Warm Rhodes-like maj7/min7 chords on beat 1 + gentle syncopation
        const chords = isTaiko ? TITLE_CHORDS_TAIKO : TITLE_CHORDS_CAFE;
        const chord = chords[bar % chords.length];
        if (stepInBar === 0 || (stepInBar === 10 && (bar === 1 || bar === 3))) {
            const chordDur = stepInBar === 0 ? stepSec * 9.5 : stepSec * 5.2;
            const wave: SynthWave = isArcade ? 'triangle' : 'warmKeys';
            for (let i = 0; i < chord.length; i++) {
                this.spawnTone({
                    bus,
                    startTime: time + i * 0.012,
                    duration: chordDur,
                    freq: midiToFreq(chord[i]),
                    wave,
                    gain: stepInBar === 0 ? 0.042 : 0.028,
                    attack: 0.024,
                    decay: 0.14,
                    sustainLevel: 0.52,
                    release: chordDur * 0.55,
                    filterType: 'lowpass',
                    filterFreq: isArcade ? 2600 : 1900
                });
            }
        }

        // 2. Cozy warm bass
        const bassMap = isTaiko ? TITLE_BASS_TAIKO : TITLE_BASS_CAFE;
        const bassMidi = bassMap[step];
        if (bassMidi !== undefined) {
            this.spawnTone({
                bus,
                startTime: time,
                duration: stepSec * 5.5,
                freq: midiToFreq(bassMidi),
                wave: 'sine',
                gain: 0.115,
                attack: 0.012,
                sustainLevel: 0.68,
                release: stepSec * 2.5
            });
        }

        // 3. Soft sparse melody
        const melodyMap = isTaiko ? TITLE_MELODY_TAIKO : TITLE_MELODY_CAFE;
        const note = melodyMap[step];
        if (note) {
            const dur = stepSec * Math.max(2, note.steps + 0.6);
            this.spawnTone({
                bus,
                startTime: time,
                duration: dur,
                freq: midiToFreq(note.midi),
                wave: isArcade ? 'pulse25' : 'triangle',
                gain: isArcade ? 0.055 : 0.072,
                attack: 0.014,
                decay: 0.08,
                sustainLevel: 0.58,
                release: dur * 0.5,
                filterType: 'lowpass',
                filterFreq: isArcade ? 2800 : 2300
            });
        }

        // 4. Gentle percussion
        if (isTaiko) {
            if (stepInBar === 0 || stepInBar === 10) {
                this.scheduleTaikoTom(bus, time, stepInBar === 0 ? 112 : 148, 0.095);
            }
            if (stepInBar === 4 || stepInBar === 12) {
                this.scheduleWoodRim(bus, time, 0.048);
            }
        } else {
            if (stepInBar === 0 || stepInBar === 10) {
                this.scheduleSoftKick(bus, time, 0.095);
            }
            if (stepInBar === 4 || stepInBar === 12) {
                this.scheduleSoftSnare(bus, time, 0.036);
            }
            if (stepInBar % 2 === 0) {
                this.scheduleHat(bus, time, stepInBar % 4 === 2 ? 0.02 : 0.013, 0.028);
            }
        }
    }

    private scheduleBoardStep(track: SynthBgmTrack, step: number, time: number, stepSec: number): void {
        const bus = track.gainNode;
        const preset = track.preset;
        const bar = Math.floor(step / 16);
        const stepInBar = step % 16;
        const isTaiko = preset === 'taiko_dojo';
        const isArcade = preset === 'arcade_bright';

        // 1. Pizzicato-like upbeat chord plucks
        const chords = isTaiko ? BOARD_CHORDS_TAIKO : BOARD_CHORDS_CAFE;
        const chord = chords[bar % chords.length];
        if (stepInBar === 0 || stepInBar === 6 || stepInBar === 12) {
            const pluckDur = stepSec * 1.9;
            for (let i = 0; i < chord.length; i++) {
                this.spawnTone({
                    bus,
                    startTime: time + i * 0.005,
                    duration: pluckDur,
                    freq: midiToFreq(chord[i]),
                    wave: isArcade ? 'pulse25' : 'triangle',
                    gain: stepInBar === 0 ? 0.038 : 0.028,
                    attack: 0.004,
                    decay: 0.06,
                    sustainLevel: 0.3,
                    release: pluckDur * 0.65,
                    filterType: 'lowpass',
                    filterFreq: isArcade ? 3000 : 2300
                });
            }
        }

        // 2. Cheerful walking bass (quarter notes)
        if (stepInBar % 4 === 0) {
            const quarterIdx = bar * 4 + Math.floor(stepInBar / 4);
            const bassSeq = isTaiko ? BOARD_WALKING_BASS_TAIKO : BOARD_WALKING_BASS_CAFE;
            const bassMidi = bassSeq[quarterIdx % bassSeq.length];
            this.spawnTone({
                bus,
                startTime: time,
                duration: stepSec * 3.2,
                freq: midiToFreq(bassMidi),
                wave: 'triangle',
                gain: 0.115,
                attack: 0.006,
                decay: 0.06,
                sustainLevel: 0.62,
                release: stepSec * 1.4
            });
        }

        // 3. Bouncy melody plucks
        const melodyMap = isTaiko ? BOARD_MELODY_TAIKO : BOARD_MELODY_CAFE;
        const note = melodyMap[step];
        if (note) {
            const dur = stepSec * Math.max(1.6, note.steps + 0.25);
            this.spawnTone({
                bus,
                startTime: time,
                duration: dur,
                freq: midiToFreq(note.midi),
                wave: isArcade ? 'pulse25' : isTaiko ? 'pulse125' : 'triangle',
                gain: isArcade ? 0.07 : 0.082,
                attack: 0.004,
                decay: 0.055,
                sustainLevel: 0.45,
                release: dur * 0.55,
                filterType: 'lowpass',
                filterFreq: isArcade ? 3400 : 2800
            });
        }

        // 4. Bouncy percussion
        if (isTaiko) {
            if (stepInBar === 0 || stepInBar === 8 || stepInBar === 14) {
                this.scheduleTaikoTom(bus, time, stepInBar === 0 ? 118 : 165, 0.11);
            }
            if (stepInBar === 4 || stepInBar === 12) {
                this.scheduleWoodRim(bus, time, 0.065);
            }
        } else {
            if (stepInBar === 0 || stepInBar === 8) {
                this.scheduleSoftKick(bus, time, 0.105);
            }
            if (stepInBar === 4 || stepInBar === 12) {
                this.scheduleWoodRim(bus, time, 0.055);
                this.scheduleSoftSnare(bus, time, 0.032);
            }
            if (stepInBar % 4 === 2) {
                this.scheduleHat(bus, time, 0.026, 0.038);
            }
        }
    }

    private scheduleBattleStep(track: SynthBgmTrack, step: number, time: number, stepSec: number): void {
        const bus = track.gainNode;
        const preset = track.preset;
        const bar = Math.floor(step / 16);
        const stepInBar = step % 16;
        const isTaiko = preset === 'taiko_dojo';
        const isArcade = preset === 'arcade_bright';

        // 1. Driving 16-bit pulse25 lead melody
        const leadMap = isTaiko ? BATTLE_LEAD_TAIKO : BATTLE_LEAD_CAFE;
        const note = leadMap[step];
        if (note) {
            const dur = stepSec * Math.max(1.5, note.steps * 0.92);
            this.spawnTone({
                bus,
                startTime: time,
                duration: dur,
                freq: midiToFreq(note.midi),
                wave: 'pulse25',
                gain: isArcade ? 0.088 : 0.075,
                attack: 0.004,
                decay: 0.05,
                sustainLevel: 0.65,
                release: Math.min(0.09, dur * 0.35),
                filterType: 'lowpass',
                filterFreq: isArcade ? 3800 : 3000
            });
        }

        // 2. Punchy octave bass (8th notes)
        if (stepInBar % 2 === 0) {
            const eighthIdx = Math.floor(step / 2);
            const bassSeq = isTaiko ? BATTLE_BASS_8TH_TAIKO : BATTLE_BASS_8TH_CAFE;
            const bassMidi = bassSeq[eighthIdx % bassSeq.length];
            const bassFreq = midiToFreq(bassMidi);
            this.spawnTone({
                bus,
                startTime: time,
                duration: stepSec * 1.75,
                freq: bassFreq,
                wave: 'triangle',
                gain: 0.135,
                attack: 0.004,
                decay: 0.04,
                sustainLevel: 0.65,
                release: stepSec * 0.65
            });
            // Subtle warm sawtooth edge on low bass notes
            if (stepInBar % 4 === 0) {
                this.spawnTone({
                    bus,
                    startTime: time,
                    duration: stepSec * 1.4,
                    freq: bassFreq,
                    wave: 'sawtooth',
                    gain: 0.036,
                    attack: 0.004,
                    release: stepSec * 0.6,
                    filterType: 'lowpass',
                    filterFreq: 680
                });
            }
        }

        // 3. Rhythmic chord stabs & shimmering offbeat arp
        const chords = isTaiko ? BATTLE_CHORDS_TAIKO : BATTLE_CHORDS_CAFE;
        const chord = chords[bar % chords.length];
        if (stepInBar === 0 || stepInBar === 6) {
            for (let i = 0; i < 3; i++) {
                this.spawnTone({
                    bus,
                    startTime: time,
                    duration: stepSec * 2.2,
                    freq: midiToFreq(chord[i]),
                    wave: 'warmKeys',
                    gain: 0.032,
                    attack: 0.006,
                    sustainLevel: 0.45,
                    release: stepSec * 1.1,
                    filterType: 'lowpass',
                    filterFreq: 2200
                });
            }
        } else if (stepInBar % 2 === 1) {
            const arpNote = chord[Math.floor(stepInBar / 2) % chord.length] + 12;
            this.spawnTone({
                bus,
                startTime: time,
                duration: stepSec * 1.15,
                freq: midiToFreq(arpNote),
                wave: 'pulse125',
                gain: isArcade ? 0.032 : 0.022,
                attack: 0.003,
                release: stepSec * 0.7,
                filterType: 'lowpass',
                filterFreq: 3000
            });
        }

        // 4. Driving percussion
        if (isTaiko) {
            if (stepInBar === 0 || stepInBar === 6 || stepInBar === 8) {
                this.scheduleTaikoTom(bus, time, stepInBar === 0 ? 108 : 138, 0.14);
            }
            if (stepInBar === 4 || stepInBar === 12) {
                this.scheduleTaikoTom(bus, time, 225, 0.095);
                this.scheduleWoodRim(bus, time, 0.065);
            }
            if (bar === 3 && (stepInBar === 10 || stepInBar === 12 || stepInBar === 14 || stepInBar === 15)) {
                this.scheduleTaikoTom(bus, time, 180 + (stepInBar - 10) * 18, 0.11);
            }
        } else {
            if (stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 14) {
                this.scheduleSoftKick(bus, time, stepInBar === 0 || stepInBar === 8 ? 0.14 : 0.105);
            }
            if (stepInBar === 4 || stepInBar === 12) {
                this.scheduleSoftSnare(bus, time, 0.075);
            }
            if (bar === 3 && (stepInBar === 13 || stepInBar === 14 || stepInBar === 15)) {
                this.scheduleSoftSnare(bus, time, 0.06);
            }
            if (stepInBar % 2 === 0) {
                this.scheduleHat(bus, time, stepInBar % 4 === 2 ? 0.032 : 0.018, stepInBar === 14 ? 0.065 : 0.028);
            }
        }
    }

    private scheduleSoftKick(bus: AudioNode, time: number, gain: number): void {
        this.spawnTone({
            bus,
            startTime: time,
            duration: 0.115,
            freq: 132,
            endFreq: 42,
            wave: 'sine',
            gain,
            attack: 0.002,
            release: 0.095
        });
    }

    private scheduleSoftSnare(bus: AudioNode, time: number, gain: number): void {
        this.spawnNoise({
            bus,
            startTime: time,
            duration: 0.095,
            gain,
            filterType: 'bandpass',
            filterFreq: 1850,
            filterEndFreq: 1100,
            filterQ: 1.1,
            attack: 0.002,
            release: 0.08
        });
        this.spawnTone({
            bus,
            startTime: time,
            duration: 0.055,
            freq: 210,
            endFreq: 120,
            wave: 'triangle',
            gain: gain * 0.7,
            attack: 0.002,
            release: 0.045
        });
    }

    private scheduleHat(bus: AudioNode, time: number, gain: number, duration: number): void {
        this.spawnNoise({
            bus,
            startTime: time,
            duration,
            gain,
            filterType: 'highpass',
            filterFreq: 5600,
            filterQ: 0.8,
            attack: 0.001,
            release: duration * 0.85
        });
    }

    private scheduleTaikoTom(bus: AudioNode, time: number, startFreq: number, gain: number): void {
        this.spawnTone({
            bus,
            startTime: time,
            duration: 0.19,
            freq: startFreq,
            endFreq: Math.max(48, startFreq * 0.52),
            wave: 'triangle',
            gain,
            attack: 0.003,
            release: 0.16,
            filterType: 'lowpass',
            filterFreq: 900
        });
        this.spawnNoise({
            bus,
            startTime: time,
            duration: 0.035,
            gain: gain * 0.42,
            filterType: 'bandpass',
            filterFreq: 950,
            filterQ: 1.6,
            attack: 0.001,
            release: 0.028
        });
    }

    private scheduleWoodRim(bus: AudioNode, time: number, gain: number): void {
        this.spawnTone({
            bus,
            startTime: time,
            duration: 0.036,
            freq: 1380,
            endFreq: 920,
            wave: 'triangle',
            gain,
            attack: 0.001,
            release: 0.03
        });
        this.spawnNoise({
            bus,
            startTime: time,
            duration: 0.018,
            gain: gain * 0.65,
            filterType: 'bandpass',
            filterFreq: 2600,
            filterQ: 2.5,
            attack: 0.001,
            release: 0.014
        });
    }

    /** 0 is calm, 1 is a full blaze; layered tunes add or drop parts to match. */
    public setMusicHeat(heat: number): void {
        this.layered.setHeat(heat);
    }

    public getMusicState(): { key: string | null; heat: number; levels: number[] } {
        return this.layered.getState();
    }

    public stopBgm(clearRequested = true): void {
        this.layered.stop(MUTE_RAMP_SEC);
        this.stopBgmScheduler();

        if (this.phaserDuckTimerId !== null && typeof window !== 'undefined') {
            window.clearTimeout(this.phaserDuckTimerId);
            this.phaserDuckTimerId = null;
        }

        if (typeof window !== 'undefined') {
            for (const timerId of this.phaserFadeTimers) {
                window.clearInterval(timerId);
            }
            this.phaserFadeTimers.clear();
        }

        if (this.activePhaserBgm) {
            const snd = this.activePhaserBgm;
            this.activePhaserBgm = null;
            if (!snd.pendingRemove && snd.manager) {
                try {
                    snd.stop();
                    snd.destroy();
                } catch {
                    // Already destroyed
                }
            }
        }

        if (this.activeBgmTrack) {
            this.fadeOutSynthTrack(this.activeBgmTrack, MUTE_RAMP_SEC);
            this.activeBgmTrack = null;
        }

        for (const track of Array.from(this.fadingOutTracks)) {
            if (!this.ctx || this.ctx.state !== 'running') {
                this.disposeSynthTrack(track);
            }
        }

        this.activeBgmKey = null;
        if (clearRequested) {
            this.lastRequestedBgmKey = null;
        }
    }

    public syncSoundState(scene: Scene, config: GameConfig): void {
        this.bindWebViewLifecycle();
        this.bindAutoUnlockListeners();
        this.lastBgmScene = scene;

        if (!GameStore.isSoundEnabled()) {
            this.syncBusGains(true);
            this.stopBgm(false);
            return;
        }

        this.ensureContext();
        this.syncBusGains(true);

        const bgmEnabled = config?.audioSettings?.bgmEnabled ?? this.getAudioSettings().bgmEnabled;
        if (!bgmEnabled) {
            this.stopBgm(false);
            return;
        }

        if (this.lastRequestedBgmKey) {
            const key = this.lastRequestedBgmKey;
            this.activeBgmKey = null;
            this.startBgm(scene, key, config);
        }
    }
}

export const AudioManager: {
    unlock(): void;
    playSfx(scene: Scene, key: string, opts?: SfxOptions): void;
    startBgm(scene: Scene, bgmKey: string, config: GameConfig): void;
    stopBgm(clearRequested?: boolean): void;
    setMusicHeat(heat: number): void;
    getMusicState(): { key: string | null; heat: number; levels: number[] };
    syncSoundState(scene: Scene, config: GameConfig): void;
} = new AudioManagerImpl();
