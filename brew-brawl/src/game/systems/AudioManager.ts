import type { Scene } from 'phaser';
import type { AudioSettingsConfig, GameConfig } from '../types/config';
import { isForceFallbackEnabled } from '../config/ConfigLoader';
import { GameStore } from '../systems/GameStore';
import { LayeredMusic } from './LayeredMusic';
import { musicTrack } from './MusicDirector';
import {
    getBgmBpm,
    getBgmFilterCutoff,
    getBgmSwing,
    resolveBgmMood,
    resolvePreset,
    scheduleBgmStep,
    type SynthPreset,
    type SynthTune
} from './audio/synthBgm';
import { synthesizeSfx, type SfxInstruments } from './audio/synthSfx';
import { clamp, EPS, SynthVoices } from './audio/SynthVoices';

interface SfxOptions {
    pitch?: number;     // semitone offset, default 0
    volume?: number;    // 0..2 multiplier, default 1
    intensity?: number; // 0..1 scaling (e.g. hit intensity / combo), default 0.5
}

interface SynthBgmTrack extends SynthTune {
    step: number;
    nextNoteTime: number;
    fadingOut: boolean;
    fadeStarted: boolean;
    cleanupTimerId: number | null;
}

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

/** Suspended, or on iOS "interrupted" by a call or another app; both can be resumed. */
function isPaused(ctx: AudioContext): boolean {
    return ctx.state !== 'running' && ctx.state !== 'closed';
}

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

    private voices: SynthVoices | null = null;
    private keyLastPlayedMs = new Map<string, number>();
    private keyActiveCount = new Map<string, number>();

    private bgmSchedulerId: number | null = null;
    private activeBgmTrack: SynthBgmTrack | null = null;
    private fadingOutTracks = new Set<SynthBgmTrack>();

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

        this.voices = new SynthVoices(ctx);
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
        return Boolean(scene?.sys && scene.cache);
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

        // 1. Check the external sound file first, then alias fallback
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
        const voices = this.voices;
        if (!ctx || !sfxBus || !voices || ctx.state !== 'running') return;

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
        if (voices.full) {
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

        const tone: SfxInstruments['tone'] = (offsetSec, freq, wave, duration, gain, extra) => {
            const spawned = voices.spawnTone({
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

        const noise: SfxInstruments['noise'] = (offsetSec, duration, gain, filterType, filterFreq, extra) => {
            const spawned = voices.spawnNoise({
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

        const phrase: SfxInstruments['phrase'] = (notes, wave, gain, extra) => {
            const scaled = notes.map((n) => ({
                startTime: t0 + n.offset,
                freq: Math.max(24, n.freq * pitchMult),
                endFreq: n.endFreq ? Math.max(24, n.endFreq * pitchMult) : undefined,
                duration: n.duration
            }));
            const spawned = voices.spawnMonoPhrase(sfxBus, scaled, wave, gain * velMult, {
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

        synthesizeSfx(key, intensity, { tone, noise, phrase });

        if (pendingVoices === 0) {
            releaseKeySlot();
        }
    }

    public startBgm(scene: Scene, bgmKey: string, config: GameConfig): void {
        this.bindWebViewLifecycle();
        this.bindAutoUnlockListeners();

        this.lastRequestedBgmKey = bgmKey;
        this.lastBgmScene = scene;

        const bgmEnabled = config?.audioSettings?.bgmEnabled ?? this.getAudioSettings().bgmEnabled;
        const preset = resolvePreset(config?.audioSettings?.synthFallbackPreset);

        if (!GameStore.isSoundEnabled() || !bgmEnabled) {
            this.fadeOutActiveBgm(0.12);
            this.activeBgmKey = null;
            return;
        }

        // 0. Layered tune from the config
        const track = musicTrack(config, bgmKey);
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
            if (this.activeBgmTrack && !this.activeBgmTrack.fadingOut) {
                this.activeBgmTrack.preset = preset;
                this.syncBusGains(true);
                this.ensureBgmSchedulerRunning();
                return;
            }
        }

        this.activeBgmKey = bgmKey;

        // 1. Procedural 16-bit BGM with smooth crossfade
        this.startSynthBgmTrack(bgmKey, preset);
    }

    private startSynthBgmTrack(bgmKey: string, preset: SynthPreset): void {
        const ctx = this.ensureContext();
        if (!ctx || !this.bgmBus) return;
        this.syncBusGains(true);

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

    private fadeOutActiveBgm(fadeSec: number, keepLayered = false): void {
        if (!keepLayered) this.layered.stop(fadeSec);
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
        if (!ctx || !this.voices || ctx.state !== 'running') {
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
            scheduleBgmStep(this.voices, track, track.step, track.nextNoteTime + swingOffset, sixteenthSec);
            track.step = (track.step + 1) % 64;
            track.nextNoteTime += sixteenthSec;
        }
    }

    /** 0 is calm, 1 is a full blaze; layered tunes add or drop parts to match. */
    public setMusicHeat(heat: number): void {
        this.layered.setHeat(heat);
    }

    public stopBgm(clearRequested = true): void {
        this.layered.stop(MUTE_RAMP_SEC);
        this.stopBgmScheduler();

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
    syncSoundState(scene: Scene, config: GameConfig): void;
} = new AudioManagerImpl();
