import type { SynthVoices, SynthWave } from './SynthVoices';
import { hashString, midiToFreq } from './pitch';

export type BgmMood = 'title' | 'board' | 'battle';
export type SynthPreset = 'lofi_cafe' | 'taiko_dojo' | 'arcade_bright';

/** What a step needs to know about the tune it belongs to. */
export interface SynthTune {
    mood: BgmMood;
    preset: SynthPreset;
    gainNode: GainNode;
}

export function resolvePreset(raw?: string): SynthPreset {
    if (raw === 'taiko_dojo' || raw === 'arcade_bright' || raw === 'lofi_cafe') {
        return raw;
    }
    return 'lofi_cafe';
}

export function resolveBgmMood(bgmKey: string): BgmMood {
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

export function getBgmFilterCutoff(preset: SynthPreset): number {
    if (preset === 'arcade_bright') return 4000;
    if (preset === 'taiko_dojo') return 3600;
    return 3500;
}

export function getBgmBpm(mood: BgmMood, preset: SynthPreset): number {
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

export function getBgmSwing(mood: BgmMood, preset: SynthPreset): number {
    if (preset === 'arcade_bright') {
        return mood === 'battle' ? 0.015 : 0.04;
    }
    if (mood === 'title') return 0.09;
    if (mood === 'board') return 0.065;
    return 0.025;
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

/** Plays one sixteenth note of a tune (0 to 63, four bars) at the given audio time. */
export function scheduleBgmStep(voices: SynthVoices, track: SynthTune, step: number, time: number, stepSec: number): void {
    if (track.mood === 'title') {
        scheduleTitleStep(voices, track, step, time, stepSec);
    } else if (track.mood === 'board') {
        scheduleBoardStep(voices, track, step, time, stepSec);
    } else {
        scheduleBattleStep(voices, track, step, time, stepSec);
    }
}

function scheduleTitleStep(voices: SynthVoices, track: SynthTune, step: number, time: number, stepSec: number): void {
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
            voices.spawnTone({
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
        voices.spawnTone({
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
        voices.spawnTone({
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
            scheduleTaikoTom(voices, bus, time, stepInBar === 0 ? 112 : 148, 0.095);
        }
        if (stepInBar === 4 || stepInBar === 12) {
            scheduleWoodRim(voices, bus, time, 0.048);
        }
    } else {
        if (stepInBar === 0 || stepInBar === 10) {
            scheduleSoftKick(voices, bus, time, 0.095);
        }
        if (stepInBar === 4 || stepInBar === 12) {
            scheduleSoftSnare(voices, bus, time, 0.036);
        }
        if (stepInBar % 2 === 0) {
            scheduleHat(voices, bus, time, stepInBar % 4 === 2 ? 0.02 : 0.013, 0.028);
        }
    }
}

function scheduleBoardStep(voices: SynthVoices, track: SynthTune, step: number, time: number, stepSec: number): void {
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
            voices.spawnTone({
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
        voices.spawnTone({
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
        voices.spawnTone({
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
            scheduleTaikoTom(voices, bus, time, stepInBar === 0 ? 118 : 165, 0.11);
        }
        if (stepInBar === 4 || stepInBar === 12) {
            scheduleWoodRim(voices, bus, time, 0.065);
        }
    } else {
        if (stepInBar === 0 || stepInBar === 8) {
            scheduleSoftKick(voices, bus, time, 0.105);
        }
        if (stepInBar === 4 || stepInBar === 12) {
            scheduleWoodRim(voices, bus, time, 0.055);
            scheduleSoftSnare(voices, bus, time, 0.032);
        }
        if (stepInBar % 4 === 2) {
            scheduleHat(voices, bus, time, 0.026, 0.038);
        }
    }
}

function scheduleBattleStep(voices: SynthVoices, track: SynthTune, step: number, time: number, stepSec: number): void {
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
        voices.spawnTone({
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
        voices.spawnTone({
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
            voices.spawnTone({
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
            voices.spawnTone({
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
        voices.spawnTone({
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
            scheduleTaikoTom(voices, bus, time, stepInBar === 0 ? 108 : 138, 0.14);
        }
        if (stepInBar === 4 || stepInBar === 12) {
            scheduleTaikoTom(voices, bus, time, 225, 0.095);
            scheduleWoodRim(voices, bus, time, 0.065);
        }
        if (bar === 3 && (stepInBar === 10 || stepInBar === 12 || stepInBar === 14 || stepInBar === 15)) {
            scheduleTaikoTom(voices, bus, time, 180 + (stepInBar - 10) * 18, 0.11);
        }
    } else {
        if (stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 14) {
            scheduleSoftKick(voices, bus, time, stepInBar === 0 || stepInBar === 8 ? 0.14 : 0.105);
        }
        if (stepInBar === 4 || stepInBar === 12) {
            scheduleSoftSnare(voices, bus, time, 0.075);
        }
        if (bar === 3 && (stepInBar === 13 || stepInBar === 14 || stepInBar === 15)) {
            scheduleSoftSnare(voices, bus, time, 0.06);
        }
        if (stepInBar % 2 === 0) {
            scheduleHat(voices, bus, time, stepInBar % 4 === 2 ? 0.032 : 0.018, stepInBar === 14 ? 0.065 : 0.028);
        }
    }
}

function scheduleSoftKick(voices: SynthVoices, bus: AudioNode, time: number, gain: number): void {
    voices.spawnTone({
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

function scheduleSoftSnare(voices: SynthVoices, bus: AudioNode, time: number, gain: number): void {
    voices.spawnNoise({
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
    voices.spawnTone({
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

function scheduleHat(voices: SynthVoices, bus: AudioNode, time: number, gain: number, duration: number): void {
    voices.spawnNoise({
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

function scheduleTaikoTom(voices: SynthVoices, bus: AudioNode, time: number, startFreq: number, gain: number): void {
    voices.spawnTone({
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
    voices.spawnNoise({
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

function scheduleWoodRim(voices: SynthVoices, bus: AudioNode, time: number, gain: number): void {
    voices.spawnTone({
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
    voices.spawnNoise({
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
