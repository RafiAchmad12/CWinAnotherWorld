import { Scene, Sound } from 'phaser';
import type { GameConfig } from '../types/config';
import { GameStore } from '../systems/GameStore';

type ToneWave = OscillatorType;

class AudioManagerImpl {
    private ctx: AudioContext | null = null;
    private bgmTimer: number | null = null;
    private activePhaserBgm: Sound.BaseSound | null = null;
    private activeBgmKey: string | null = null;
    private lastRequestedBgmKey: string | null = null;
    private bgmStep = 0;
    private lifecycleBound = false;
    private sfxTimeouts = new Set<number>();

    private scheduleSfxNote(fn: () => void, delayMs: number): void {
        if (typeof window === 'undefined') return;
        const id = window.setTimeout(() => {
            this.sfxTimeouts.delete(id);
            fn();
        }, delayMs);
        this.sfxTimeouts.add(id);
    }

    private clearPendingSfxNotes(): void {
        if (typeof window === 'undefined') return;
        for (const id of this.sfxTimeouts) {
            window.clearTimeout(id);
        }
        this.sfxTimeouts.clear();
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
            if (this.activePhaserBgm && this.activePhaserBgm.isPlaying) {
                this.activePhaserBgm.pause();
            }
        };

        const handleResume = () => {
            if (!GameStore.isSoundEnabled()) return;
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
            if (this.activePhaserBgm && this.activePhaserBgm.isPaused) {
                this.activePhaserBgm.resume();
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
        if (!this.ctx) {
            const Ctor =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (Ctor) {
                this.ctx = new Ctor();
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    public unlock(): void {
        this.ensureContext();
    }

    private playSynthTone(
        freq: number,
        wave: ToneWave,
        durationSec: number,
        volume: number,
        slideToFreq?: number
    ): void {
        if (!GameStore.isSoundEnabled()) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        const masterVol = GameStore.getConfig().audioSettings.sfxVolume;
        if (masterVol <= 0) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const finalVol = Math.max(0.005, volume * masterVol);

        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now);
        if (slideToFreq) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideToFreq), now + durationSec);
        }

        gain.gain.setValueAtTime(finalVol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durationSec);
    }

    public playSfx(scene: Scene, key: string): void {
        if (!GameStore.isSoundEnabled()) return;
        const config = GameStore.getConfig();

        if (scene.cache.audio.exists(key)) {
            try {
                scene.sound.play(key, { volume: config.audioSettings.sfxVolume });
                return;
            } catch {
                // Fall back to Web Audio synth if browser blocks or decode fails
            }
        }

        this.playSynthFallbackSfx(key);
    }

    private playSynthFallbackSfx(key: string): void {
        switch (key) {
            case 'sfx_ui_tap':
                this.playSynthTone(520, 'square', 0.06, 0.1, 680);
                break;
            case 'sfx_card_play':
                this.playSynthTone(460, 'triangle', 0.07, 0.14, 720);
                break;
            case 'sfx_hit':
                this.playSynthTone(190, 'sawtooth', 0.12, 0.2, 65);
                this.scheduleSfxNote(() => this.playSynthTone(115, 'square', 0.09, 0.14, 48), 35);
                break;
            case 'sfx_enemy_hit':
                this.playSynthTone(145, 'sawtooth', 0.16, 0.22, 52);
                break;
            case 'sfx_block':
                this.playSynthTone(420, 'triangle', 0.12, 0.16, 620);
                break;
            case 'sfx_buff':
                this.playSynthTone(440, 'square', 0.08, 0.12, 660);
                this.scheduleSfxNote(() => this.playSynthTone(660, 'square', 0.12, 0.12, 880), 70);
                break;
            case 'sfx_heal':
                this.playSynthTone(523, 'triangle', 0.1, 0.14, 659);
                this.scheduleSfxNote(() => this.playSynthTone(784, 'triangle', 0.14, 0.14, 1046), 80);
                break;
            case 'sfx_serve':
                this.playSynthTone(587, 'triangle', 0.09, 0.15, 784);
                this.scheduleSfxNote(() => this.playSynthTone(880, 'square', 0.15, 0.12, 1175), 90);
                break;
            case 'sfx_victory':
                [523, 659, 784, 1046].forEach((note, i) => {
                    this.scheduleSfxNote(() => this.playSynthTone(note, 'square', 0.14, 0.12), i * 95);
                });
                break;
            case 'sfx_defeat':
                [330, 294, 247, 196].forEach((note, i) => {
                    this.scheduleSfxNote(() => this.playSynthTone(note, 'sawtooth', 0.16, 0.12), i * 110);
                });
                break;
            default:
                this.playSynthTone(480, 'square', 0.06, 0.1);
                break;
        }
    }

    public startBgm(scene: Scene, bgmKey: string, config: GameConfig): void {
        this.bindWebViewLifecycle();
        this.lastRequestedBgmKey = bgmKey;
        if (this.activeBgmKey === bgmKey && (this.activePhaserBgm || this.bgmTimer !== null)) {
            return;
        }
        this.stopBgm(false);
        this.activeBgmKey = bgmKey;

        if (!GameStore.isSoundEnabled() || !config.audioSettings.bgmEnabled) {
            return;
        }

        if (scene.cache.audio.exists(bgmKey)) {
            try {
                const snd = scene.sound.add(bgmKey, {
                    loop: true,
                    volume: config.audioSettings.bgmVolume
                });
                snd.play();
                this.activePhaserBgm = snd;
                return;
            } catch {
                // Fall back to gentle chiptune pattern
            }
        }

        this.startSynthBgmLoop(bgmKey, config);
    }

    private startSynthBgmLoop(bgmKey: string, config: GameConfig): void {
        if (typeof window === 'undefined') return;
        const preset = config.audioSettings.synthFallbackPreset;
        const isBattle = bgmKey.includes('battle');

        const notes =
            preset === 'taiko_dojo'
                ? isBattle
                    ? [293.66, 329.63, 392.0, 440.0, 587.33, 440.0, 392.0, 329.63]
                    : [293.66, 0, 329.63, 392.0, 440.0, 0, 392.0, 329.63]
                : preset === 'arcade_bright'
                  ? isBattle
                      ? [329.63, 392.0, 523.25, 659.25, 587.33, 523.25, 392.0, 440.0]
                      : [329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 329.63, 0]
                  : isBattle
                    ? [261.63, 329.63, 392.0, 493.88, 523.25, 493.88, 392.0, 329.63]
                    : [261.63, 0, 329.63, 392.0, 440.0, 0, 392.0, 329.63];

        const intervalMs = preset === 'arcade_bright' ? (isBattle ? 220 : 340) : isBattle ? 260 : 420;
        const wave: ToneWave =
            preset === 'taiko_dojo' && isBattle
                ? 'triangle'
                : preset === 'arcade_bright'
                  ? 'square'
                  : 'sine';

        this.bgmStep = 0;
        this.bgmTimer = window.setInterval(() => {
            if (!GameStore.isSoundEnabled() || !GameStore.getConfig().audioSettings.bgmEnabled) {
                return;
            }
            const ctx = this.ctx;
            if (!ctx || ctx.state !== 'running') return;

            const freq = notes[this.bgmStep % notes.length];
            this.bgmStep += 1;
            if (freq <= 0) return;

            const bgmVol = GameStore.getConfig().audioSettings.bgmVolume;
            if (bgmVol <= 0) return;

            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const vol = Math.max(0.005, 0.045 * bgmVol);
            osc.type = wave;
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(vol, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + (intervalMs / 1000) * 0.85);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + (intervalMs / 1000) * 0.9);
        }, intervalMs);
    }

    public stopBgm(clearRequested = true): void {
        if (this.activePhaserBgm) {
            this.activePhaserBgm.stop();
            this.activePhaserBgm.destroy();
            this.activePhaserBgm = null;
        }
        if (this.bgmTimer !== null && typeof window !== 'undefined') {
            window.clearInterval(this.bgmTimer);
            this.bgmTimer = null;
        }
        this.activeBgmKey = null;
        if (clearRequested) {
            this.lastRequestedBgmKey = null;
        }
    }

    public syncSoundState(scene: Scene, config: GameConfig): void {
        if (!GameStore.isSoundEnabled()) {
            this.clearPendingSfxNotes();
            this.stopBgm(false);
        } else if (this.lastRequestedBgmKey) {
            const key = this.lastRequestedBgmKey;
            this.activeBgmKey = null;
            this.startBgm(scene, key, config);
        }
    }
}

export const AudioManager = new AudioManagerImpl();
