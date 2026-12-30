import { hashString } from './pitch';
import type { SynthWave, ToneParams } from './SynthVoices';

/** What a recipe is written with; times and pitches are relative to the moment the sound starts. */
export interface SfxInstruments {
    tone: (
        offsetSec: number,
        freq: number,
        wave: SynthWave,
        duration: number,
        gain: number,
        extra?: Partial<Omit<ToneParams, 'bus' | 'startTime' | 'freq' | 'wave' | 'duration' | 'gain' | 'trackSfxVoice' | 'onEnded'>>
    ) => void;
    noise: (
        offsetSec: number,
        duration: number,
        gain: number,
        filterType: BiquadFilterType,
        filterFreq: number,
        extra?: { filterEndFreq?: number; filterQ?: number; attack?: number; release?: number }
    ) => void;
    phrase: (
        notes: ReadonlyArray<{ offset: number; freq: number; duration: number; endFreq?: number }>,
        wave: SynthWave,
        gain: number,
        extra?: { attack?: number; release?: number; filterType?: BiquadFilterType; filterFreq?: number }
    ) => void;
}

/** Synthesised version of every sound effect, for when its file is missing or not loaded yet. */
export function synthesizeSfx(key: string, intensity: number, { tone, noise, phrase }: SfxInstruments): void {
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
