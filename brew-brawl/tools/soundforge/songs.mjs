/** The score. Each place has its own tune; battle tunes come in three layers that stack as the fight heats up. */
import { I, D, Stem, SR, buf, clamp, decay, env, filt, modal, noise, rng, TAU } from './dsp.mjs';

const NAMES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const midi = (s) => { const m = /^([a-g])([#b]?)(\d)$/.exec(s); if (!m) throw new Error('note ' + s); return NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7, 12], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], m9: [0, 3, 7, 14], sus: [0, 5, 7] };
const chord = (s) => { const m = /^([A-G])([#b]?)(.*)$/.exec(s), root = NAMES[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); return { root, iv: QUAL[m[3]] }; };
/** Chord tones folded into one register so voices move by small steps. */
const voice = (c, low) => c.iv.map((i) => { let n = c.root + i; while (n < low) n += 12; while (n >= low + 12) n -= 12; return n; }).sort((a, b) => a - b);
const near = (root, low) => { let n = root; while (n < low) n += 12; return n; };

class Song {
    constructor({ bpm, chords, swing = 0, layers }) {
        Object.assign(this, { bpm, swing }); this.chords = chords.trim().split(/\s+/).map(chord); this.bars = this.chords.length;
        this.step = 60 / bpm / 4; this.sec = this.bars * 16 * this.step; this.stems = Array.from({ length: layers }, () => new Stem(this.sec)); this.r = rng(bpm * 977); this.cache = new Map();
    }
    /** Seconds at a 16th step, with swing and a touch of human timing. */
    at(s, loose = 0.004) { return (s + (s % 2 === 1 ? this.swing : 0)) * this.step + (this.r() - 0.5) * loose; }
    note(l, inst, s, m, d, v, o = {}) { const V = Math.round(clamp(v * (0.93 + this.r() * 0.14), 0, 1) * 12) / 12, k = `${inst} ${m} ${d} ${V}`; let b = this.cache.get(k); if (!b) this.cache.set(k, (b = I[inst](m, d * this.step * (o.gate ?? 0.92), V))); this.stems[l].add(b, this.at(s), o.g ?? 0.3, o.pan ?? 0, o.send ?? 0.25); }
    /** Every bar must add up, and long or accented notes must not rub against the chord. */
    lint(text, o) { text.split('|').forEach((bar, k) => { const t = bar.trim().split(/\s+/), b = (o.from ?? 0) + k; let s = 0; for (let i = 0; i < t.length; i += 2) { const d = +t[i + 1]; if (t[i] !== '.' && (d >= 4 || s % 8 === 0)) { const c = this.chords[b], n = (midi(t[i]) - c.root + 120) % 12; if (!c.iv.some((v) => v % 12 === n) && c.iv.some((v) => (n - v + 24) % 12 === 1 || (v % 12 && (v - n + 24) % 12 === 1))) (this.warn ??= []).push(`bar ${b + 1}: ${t[i]}`); } s += d; } if (s !== 16) throw new Error(`bar ${b + 1} has ${s} steps: ${bar}`); }); }
    /** "a4 4 c5 2 . 2": note and length in 16ths, dot is a rest, | is only for reading. */
    tune(l, inst, text, o = {}) { this.lint(text, o); let s = (o.from ?? 0) * 16; const t = text.replace(/\|/g, ' ').trim().split(/\s+/); for (let i = 0; i < t.length; i += 2) { const d = +t[i + 1]; if (t[i] !== '.') this.note(l, inst, s, midi(t[i]) + (o.up ?? 0), d, (o.v ?? 0.8) * (s % 4 === 0 ? 1 : 0.9), o); s += d; } return s / 16; }
    /** Step pattern per bar: X loud, x medium, o soft. Several rows alternate bar by bar. */
    beat(l, drum, rows, o = {}) { const R = [rows].flat(); for (let b = o.from ?? 0; b < (o.to ?? this.bars); b++) [...R[b % R.length]].forEach((ch, i) => { const v = { X: 1, x: 0.72, o: 0.42 }[ch]; if (v) { const V = v * (0.9 + this.r() * 0.2); this.stems[l].add(D[drum](V, o.tune ?? 0), this.at(b * 16 + i), o.g ?? 0.4, o.pan ?? 0, o.send ?? 0.12); } }); }
    /** Pattern of chord degrees: digits pick a chord tone, letters a.. the same an octave up. */
    arp(l, inst, rows, low, o = {}) { const R = [rows].flat(); this.chords.forEach((c, b) => { if (b < (o.from ?? 0) || b >= (o.to ?? 99)) return; const n = voice(c, low); [...R[b % R.length]].forEach((ch, i) => { if (ch === '.' || ch === '-') return; const hi = ch >= 'a', k = hi ? ch.charCodeAt(0) - 97 : +ch; this.note(l, inst, b * 16 + i, n[k % n.length] + 12 * (Math.floor(k / n.length) + (hi ? 1 : 0)), o.d ?? 2, (o.v ?? 0.7) * (i % 4 === 0 ? 1 : 0.82), o); }); }); }
    /** Bass line: digits are semitones over the root as 0 root, 5 fifth, 8 octave, 7 flat seventh, 3 walk-up. */
    low(l, inst, rows, low, o = {}) { const R = [rows].flat(), iv = { 0: 0, 5: 7, 8: 12, 7: 10, 3: 3, 4: 4 }; this.chords.forEach((c, b) => { const row = [...R[b % R.length]], n = near(c.root, low); row.forEach((ch, i) => { if (ch === '.' || ch === '-') return; let d = 1; while (row[i + d] === '-') d++; this.note(l, inst, b * 16 + i, n + iv[ch], d, (o.v ?? 0.85) * (i % 8 === 0 ? 1 : 0.88), { send: 0.04, ...o }); }); }); }
    pad(l, inst, low, o = {}) { this.chords.forEach((c, b) => { if (b < (o.from ?? 0) || b >= (o.to ?? 99)) return; voice(c, low).forEach((m, i, a) => this.note(l, inst, b * 16, m, 16, o.v ?? 0.5, { gate: 1, send: 0.45, pan: ((i / (a.length - 1)) * 2 - 1) * 0.55, ...o })); }); }
    crash(l, bars, g = 0.4) { bars.forEach((b, i) => this.stems[l].add(D.crash(0.9), b * 16 * this.step, g, i % 2 ? 0.4 : -0.4, 0.2)); }
    fill(l, bars, drum = 'taiko') { for (const b of bars) [8, 10, 12, 13, 14, 15].forEach((s, i) => this.stems[l].add(D[drum](0.6 + i * 0.07, 5 - i * 1.5), this.at(b * 16 + s), 0.42, -0.5 + i * 0.2, 0.2)); }
}

// ---- Places have a sound of their own ----
/** Looping wind or rumble: the first second fades from what would have followed the last one. */
const swell = (st, seed, type, f, q, g, periods) => ['l', 'r'].forEach((ch, c) => { const n = st.n, x = filt(noise(n / SR + 1.1, seed + c), type, f, q); for (let i = 0; i < n; i++) { const m = Math.min(1, i / SR), a = 0.6 + 0.4 * Math.sin((TAU * periods * i) / n + seed); st[ch][i] += (x[i] * Math.sqrt(m) + (m < 1 ? x[n + i] * Math.sqrt(1 - m) : 0)) * a * g; } });
const drips = (S, l, n, g) => { for (let i = 0; i < n; i++) { const f = 900 + S.r() * 1300, b = buf(0.12); let p = 0; for (let k = 0; k < b.length; k++) { p += (f * (1 + (k / b.length) * 0.7)) / SR; b[k] = Math.sin(TAU * p) * Math.exp((-26 * k) / SR); } S.stems[l].add(b, S.r() * S.sec, g * (0.4 + S.r() * 0.6), S.r() * 1.6 - 0.8, 0.9); } };
const crackle = (S, l, n, g) => { for (let i = 0; i < n; i++) S.stems[l].add(env(filt(noise(0.02, i + 1), 'bp', 1400 + S.r() * 3600, 1.4), decay(180 + S.r() * 300)), S.r() * S.sec, g * S.r() ** 2, S.r() * 1.6 - 0.8, 0.15); };
const bubbles = (S, l, n, g) => { for (let i = 0; i < n; i++) { const f = 180 + S.r() * 260, b = buf(0.09); let p = 0; for (let k = 0; k < b.length; k++) { p += (f * (1 + (k / b.length) * 1.3)) / SR; b[k] = Math.sin(TAU * p) * Math.sin((Math.PI * k) / b.length); } S.stems[l].add(b, S.r() * S.sec, g * (0.3 + S.r() * 0.7), S.r() * 1.4 - 0.7, 0.3); } };

export const SONGS = {
    /** The gate: wonder and a warm tavern light. */
    bgm_title: () => {
        const S = new Song({ bpm: 84, layers: 1, chords: 'Dm9 G Dm9 G BbM7 C Dm Asus Bb F Gm A7 Bb C Dm Dm' });
        S.arp(0, 'lute', ['0.1.2.a.2.1.a.b.', '0.2.a.1.2.a.b.a.'], 50, { g: 0.3, d: 5, v: 0.62, pan: -0.32 });
        S.tune(0, 'ocarina', 'a4 4 d5 4 e5 2 f5 2 e5 4 | d5 6 b4 2 g4 8 | a4 4 d5 4 f5 2 g5 2 a5 4 | g5 6 e5 2 d5 8 | f5 4 d5 4 bb4 4 d5 4 | e5 4 c5 4 g4 4 c5 4 | d5 4 f5 2 e5 2 d5 8 | d5 8 e5 8 | d5 4 f5 4 bb5 6 a5 2 | a5 4 f5 4 c5 8 | bb4 4 d5 4 g5 6 f5 2 | e5 6 f5 2 e5 4 c#5 4 | f5 4 g5 4 a5 4 bb5 4 | c6 4 g5 4 e5 4 g5 4 | f5 4 e5 2 f5 2 d5 8 | d5 12 . 4', { g: 0.27, pan: 0.14, send: 0.6 });
        S.pad(0, 'strings', 53, { g: 0.11 }); S.pad(0, 'choir', 57, { g: 0.05, from: 8 });
        S.low(0, 'upright', '0-------5---8---', 36, { g: 0.32 });
        S.arp(0, 'kalimba', '....a.......c...', 62, { g: 0.12, d: 4, pan: 0.5, send: 0.7 });
        S.beat(0, 'frame', ['x.....o.x..o..o.', 'x.....o.x.o...o.'], { g: 0.28, send: 0.3, from: 4 }); S.beat(0, 'shaker', 'o.x.o.x.o.x.o.xo', { g: 0.09, pan: 0.4, from: 8 });
        swell(S.stems[0], 3, 'lp', 420, 0.7, 0.05, 3); return S;
    },
    /** The stairs: tiptoeing underground; deeper doors add drums, then a choir. */
    bgm_board: () => {
        const S = new Song({ bpm: 100, layers: 3, swing: 0.16, chords: 'Am Am F E7 Am Am Dm E7 C G Am F Dm Am E7 E7' });
        S.low(0, 'pizz', ['0...5...8...5...', '0...5...8.7.5...'], 36, { g: 0.55, v: 0.9, send: 0.2 });
        S.arp(0, 'pizz', '..1...2...1...2.', 57, { g: 0.28, pan: -0.4 });
        S.tune(0, 'kalimba', 'a4 2 . 2 c5 2 . 2 e5 2 d#5 2 e5 4 | c5 2 . 2 a4 2 . 2 b4 2 c5 2 a4 4 | f4 2 . 2 a4 2 . 2 c5 2 b4 2 a4 4 | g#4 2 . 2 b4 2 . 2 e5 8 | a4 2 . 2 c5 2 . 2 e5 2 d#5 2 e5 4 | a5 2 . 2 e5 2 . 2 c5 2 b4 2 a4 4 | d5 2 . 2 f5 2 . 2 a5 2 g5 2 f5 4 | e5 2 d5 2 c5 2 b4 2 g#4 8', { g: 0.32, pan: 0.2, send: 0.6 });
        S.tune(0, 'ocarina', 'g5 6 e5 2 c5 4 e5 4 | d5 6 b4 2 g4 8 | c5 4 b4 2 a4 2 e5 8 | f5 4 e5 2 d5 2 c5 4 a4 4 | f5 4 d5 4 a4 4 d5 4 | e5 6 c5 2 a4 8 | b4 4 g#4 4 e5 6 d5 2 | b4 12 . 4', { from: 8, g: 0.22, send: 0.7 });
        S.beat(0, 'rim', ['....o.......o.o.', '....o.....o.o...'], { g: 0.16, pan: 0.45, send: 0.5 }); drips(S, 0, 26, 0.14); swell(S.stems[0], 5, 'bp', 300, 0.6, 0.06, 2);
        S.beat(1, 'taiko', ['X.....o.x.....o.', 'X.....o.x..o..o.'], { g: 0.42, send: 0.35 }); S.beat(1, 'shaker', 'x.oxx.oxx.oxx.ox', { g: 0.13, pan: -0.4 }); S.low(1, 'stab', '0.0.0.0.0.0.0.0.', 48, { g: 0.12, d: 1, v: 0.55 }); S.beat(1, 'frame', '..o...x...o...xo', { g: 0.24, tune: 4, pan: 0.35 });
        S.pad(2, 'choir', 57, { g: 0.16, v: 0.7 }); S.low(2, 'brass', '0-------------..', 36, { g: 0.2, v: 0.5, send: 0.3 }); S.beat(2, 'taiko', '..x...x...x.x.xx', { g: 0.32, tune: -4, pan: -0.2 }); S.arp(2, 'strings', 'a.a.a.a.b.b.b.b.', 57, { g: 0.08, d: 1, v: 0.8 }); return S;
    },
    /** Coffee store: a cheerful brawl with jugs on the bar. */
    bgm_battle_meadow: () => {
        const S = new Song({ bpm: 122, layers: 3, swing: 0.2, chords: 'G5 F C G G5 F C D Em C G D Em C D D7' });
        S.arp(0, 'lute', ['0.12a.210.12a.b.', '0.1.a.2.b.a.2.1.'], 55, { g: 0.3, d: 2, pan: -0.35 }); S.low(0, 'upright', ['0...5...0.5.8...', '0...5...0...5.7.'], 31, { g: 0.42 });
        S.tune(0, 'ocarina', 'd5 3 g5 3 a5 2 b5 4 a5 2 g5 2 | f5 3 a5 3 c6 2 a5 8 | g5 3 e5 3 c5 2 e5 4 g5 4 | d5 12 . 4 | d5 3 g5 3 a5 2 b5 4 d6 4 | c6 3 a5 3 f5 2 a5 8 | g5 3 a5 3 g5 2 e5 4 c5 4 | d5 6 e5 2 f#5 8 | g5 4 e5 4 b4 4 e5 4 | e5 4 g5 4 c6 6 b5 2 | b5 4 g5 4 d5 8 | f#5 4 a5 4 d5 8 | g5 4 e5 4 b5 6 a5 2 | g5 4 e5 4 c5 4 e5 4 | f#5 4 a5 4 d6 8 | c6 4 a5 4 f#5 4 d5 4', { g: 0.21, send: 0.4 });
        S.beat(0, 'frame', ['X..o..x.x..o..xo', 'X..o..x.x.oo..x.'], { g: 0.36 }); S.beat(0, 'shaker', 'o.x.o.x.o.x.o.x.', { g: 0.12, pan: 0.4 }); S.beat(0, 'pot', '....x.......x..o', { g: 0.22, pan: 0.3 });
        S.beat(1, 'kick', ['X.....x.X.......', 'X.....x.X..x....'], { g: 0.55, send: 0.03 }); S.beat(1, 'snare', ['....X.......X..o', '....X..o....X.o.'], { g: 0.4, send: 0.2 }); S.beat(1, 'hat', 'x.xox.xox.xox.xo', { g: 0.2, pan: 0.25 }); S.low(1, 'bass', '0.0.8.0.5.5.8.7.', 31, { g: 0.3 }); S.arp(1, 'stab', '..0...0...0..0..', 55, { g: 0.12, d: 1 }); S.arp(1, 'stab', '..1...1...1..1..', 55, { g: 0.1, d: 1, pan: 0.4 }); S.arp(1, 'reed', '0...........1...', 67, { g: 0.09, d: 4, pan: 0.5 }); S.crash(1, [0, 8], 0.25); S.fill(1, [7, 15], 'frame');
        fire(S, 2, { guitar: ['0..00.0.0..00.8.', '0..00.0.5..5.77.'], root: 43, brass: ['g4 6 d5 6 b4 4 | a4 6 c5 6 f4 4 | g4 6 e5 6 c5 4 | d5 8 b4 8', 'g4 6 d5 6 b4 4 | a4 6 c5 6 f4 4 | g4 6 e5 6 c5 4 | d5 8 a4 8', 'g4 6 b4 6 e5 4 | e5 6 c5 6 g4 4 | f#4 6 a4 6 d5 4 | f#5 8 a5 8'], lead: 'pulse', arp: 67 }); return S;
    },
    /** Flooded tea grotto: marimba ripples that turn into rapids. */
    bgm_battle_forest: () => {
        const S = new Song({ bpm: 114, layers: 3, chords: 'Em9 A Em9 A C D Em Bm C G Am B C D Em Em' });
        S.arp(0, 'marimba', ['0.2.a.1.2.a.b.a.', '0.a.2.b.a.2.1.2.'], 52, { g: 0.32, pan: -0.3, send: 0.4 }); S.arp(0, 'kalimba', '...a...c...b...a', 64, { g: 0.14, d: 3, pan: 0.5, send: 0.7 }); S.pad(0, 'strings', 55, { g: 0.09 }); S.low(0, 'upright', ['0-----5---0---5.', '0-----5---8---5.'], 28, { g: 0.42 });
        S.tune(0, 'ocarina', 'b4 6 e5 2 g5 6 f#5 2 | e5 6 c#5 2 a4 8 | b4 6 e5 2 g5 4 a5 4 | a5 6 e5 2 c#5 8 | g5 4 e5 4 c5 4 e5 4 | f#5 4 a5 4 d5 8 | e5 4 g5 2 f#5 2 e5 8 | d5 6 f#5 2 b4 8 | c5 4 e5 4 g5 6 a5 2 | b5 6 g5 2 d5 8 | c5 4 e5 4 a5 6 g5 2 | f#5 6 d#5 2 b4 8 | e5 4 g5 4 c6 4 b5 4 | a5 4 f#5 4 d5 4 f#5 4 | g5 4 f#5 2 g5 2 e5 8 | e5 12 . 4', { g: 0.23, send: 0.7, pan: 0.12 });
        S.beat(0, 'frame', ['X.....o.x...o...', 'X.....o.x..o..o.'], { g: 0.34, send: 0.35 }); S.beat(0, 'shaker', 'o.oxo.oxo.oxo.ox', { g: 0.1, pan: -0.45 }); drips(S, 0, 40, 0.13); swell(S.stems[0], 9, 'bp', 900, 0.4, 0.035, 4);
        S.beat(1, 'taiko', ['X..x..x.X..x..x.', 'X..x..x.X.x.x.xx'], { g: 0.44, send: 0.25 }); S.beat(1, 'clap', '....x.......x...', { g: 0.24, send: 0.4 }); S.beat(1, 'hat', 'xoxoxoxoxoxoxoxo', { g: 0.15, pan: 0.3 }); S.low(1, 'bass', '0..0..0.0..0..8.', 28, { g: 0.32 }); S.arp(1, 'marimba', 'a1c2b1a2c1b2a1c2', 64, { g: 0.16, d: 1, pan: 0.35 }); S.arp(1, 'stab', '0.0..0.00.0..0.0', 52, { g: 0.1, d: 1 }); S.crash(1, [0, 8], 0.22); S.fill(1, [7, 15]);
        fire(S, 2, { guitar: ['0..0..0.0..0..8.', '0..0..0.0.0.5.7.'], root: 40, brass: ['e5 6 b4 6 g4 4 | a4 6 c#5 6 e5 4 | e5 6 g5 6 b4 4 | c#5 8 a4 8', 'e5 6 c5 6 g4 4 | f#4 6 a4 6 d5 4 | e5 6 b4 6 g4 4 | f#4 8 b4 8', 'e5 6 c5 6 g4 4 | f#4 6 a4 6 d5 4 | e5 6 b4 6 g4 4 | g4 8 b4 8'], lead: 'pulse', arp: 64 }); return S;
    },
    /** Broth kitchen: shamisen, taiko, and every pot in the room. */
    bgm_battle_barren: () => {
        const S = new Song({ bpm: 130, layers: 3, chords: 'Am Am F G Am Am F E Dm Am F G Dm F E E7' });
        S.arp(0, 'shami', ['0..0a.0.2..0a.2.', '0..0a.0.b.a.2.1.'], 57, { g: 0.26, d: 2, pan: -0.3 }); S.low(0, 'upright', ['0..0..5.0..0..8.', '0..0..5.8.7.5...'], 33, { g: 0.42 });
        S.tune(0, 'shami', 'a5 3 b5 3 c6 2 b5 2 a5 2 e5 4 | e5 2 f5 2 e5 2 c5 2 b4 4 a4 4 | a4 3 c5 3 f5 2 e5 4 c5 4 | b4 3 d5 3 g5 2 e5 8 | a5 3 b5 3 c6 2 e6 4 c6 4 | b5 2 a5 2 f5 2 e5 2 c5 4 a4 4 | c5 3 f5 3 a5 2 f5 4 e5 4 | e5 8 g#5 4 b5 4 | a5 4 f5 4 d5 4 f5 4 | e5 4 c5 4 a4 8 | f5 3 e5 3 c5 2 a4 4 c5 4 | b4 3 d5 3 g5 2 b5 8 | d6 4 c6 2 a5 2 f5 4 a5 4 | c6 4 a5 4 f5 4 c5 4 | b4 4 e5 4 g#5 4 b5 4 | e6 6 d6 2 b5 4 g#5 4', { g: 0.3, send: 0.35, pan: 0.15 });
        S.tune(0, 'ocarina', 'd5 8 f5 8 | e5 16 | f5 8 a5 8 | g5 16 | a5 8 f5 8 | a5 8 c6 8 | b5 16 | g#5 12 . 4', { from: 8, g: 0.15, send: 0.7, pan: -0.2 });
        S.beat(0, 'taiko', ['X.....x...x.....', 'X.....x...x..x..'], { g: 0.4, send: 0.3 }); S.beat(0, 'pot', ['..o.x..o..o.x...', '..o.x..o..o.x.oo'], { g: 0.2, pan: 0.4 }); S.beat(0, 'chop', 'o.o.o.o.o.o.o.oo', { g: 0.12, pan: -0.5 }); bubbles(S, 0, 90, 0.09);
        S.beat(1, 'kick', 'X...x...X...x...', { g: 0.5, send: 0.03 }); S.beat(1, 'taiko', ['..x..x....x..x.x', '..x..x..x.x.x.xx'], { g: 0.4, tune: 4, pan: 0.2, send: 0.25 }); S.beat(1, 'pan', '....X.......X...', { g: 0.32, pan: -0.25, send: 0.3 }); S.beat(1, 'chop', 'xoxxxoxxxoxxxoxx', { g: 0.18, pan: 0.5 }); S.low(1, 'bass', '00.00.0.00.00.8.', 33, { g: 0.31 }); S.arp(1, 'strings', '0.0.0.0.1.1.1.1.', 57, { g: 0.1, d: 1, v: 0.8 }); S.crash(1, [0, 8], 0.22); S.fill(1, [7, 15]);
        fire(S, 2, { guitar: ['00.00.0.00.00.8.', '00.00.0.55.55.77'], root: 45, brass: ['a4 6 e5 6 c5 4 | e5 6 c5 6 a4 4 | f4 6 c5 6 a4 4 | g4 8 b4 8', 'a4 6 e5 6 c5 4 | e5 6 c5 6 a4 4 | f4 6 c5 6 a4 4 | g#4 8 b4 8', 'a4 6 d5 6 f5 4 | f5 6 c5 6 a4 4 | g#4 6 b4 6 e5 4 | d5 8 g#5 8'], lead: 'shami', arp: 69 }); return S;
    },
    /** The great oven: no calm left, only degrees of burning. */
    bgm_battle_volcano: () => {
        const S = new Song({ bpm: 148, layers: 3, chords: 'D5 D5 Eb D D5 D5 Cm D Gm Gm Eb D Gm Cm Eb D7' });
        S.low(0, 'bass', ['0.0.0.0.0.0.8.7.', '0.0.0.0.0.0.3.4.'], 26, { g: 0.32 }); S.arp(0, 'shami', ['0.0a0.0b0.0a0.b.', '0.0a0.0b0.a.b.a.'], 50, { g: 0.2, d: 1, pan: -0.35 });
        S.tune(0, 'reed', 'd5 6 eb5 2 f#5 4 eb5 4 | d5 4 c5 4 d5 8 | g5 6 f5 2 eb5 4 g5 4 | f#5 12 . 4 | a5 6 bb5 2 a5 4 f#5 4 | g5 4 f#5 4 eb5 4 d5 4 | c5 4 eb5 4 g5 4 eb5 4 | d5 12 . 4 | bb5 6 a5 2 g5 4 d5 4 | g5 4 a5 4 bb5 8 | g5 6 bb5 2 eb6 4 bb5 4 | a5 12 . 4 | bb5 4 g5 4 d5 4 g5 4 | c6 4 bb5 4 g5 4 eb5 4 | eb5 4 g5 4 bb5 4 eb6 4 | d6 6 c6 2 a5 4 f#5 4', { g: 0.2, send: 0.35 });
        S.beat(0, 'taiko', ['X..X..X.X..X..X.', 'X..X..X.X..x.xxx'], { g: 0.42, send: 0.25 }); S.beat(0, 'pan', '....o.......o...', { g: 0.2, pan: 0.4, send: 0.4 }); S.beat(0, 'shaker', 'xoxoxoxoxoxoxoxo', { g: 0.1, pan: 0.4 }); crackle(S, 0, 420, 0.3); swell(S.stems[0], 13, 'lp', 160, 0.8, 0.2, 5);
        S.beat(1, 'kick', ['X.X...X.X.X...X.', 'X.X...X.X.X.X.X.'], { g: 0.5, send: 0.03 }); S.beat(1, 'snare', ['....X.......X...', '....X..o.o..X.xx'], { g: 0.42, send: 0.2 }); S.beat(1, 'hat', 'x.x.x.x.x.x.x.x.', { g: 0.2, pan: 0.3 }); S.low(1, 'stab', '0.00.00.0.00.00.', 50, { g: 0.13, d: 1 }); S.arp(1, 'brass', '0.....0.....0...', 50, { g: 0.13, d: 3 }); S.arp(1, 'brass', '1.....1.....1...', 50, { g: 0.11, d: 3, pan: 0.4 }); S.crash(1, [0, 4, 8, 12], 0.24); S.fill(1, [7, 15]);
        fire(S, 2, { guitar: ['0000.000.0000.08', '0000.000.0055.77'], root: 38, brass: ['d5 6 a4 6 d5 4 | a4 6 d5 6 a5 4 | bb4 6 g4 6 eb5 4 | d5 8 f#5 8', 'd5 6 a4 6 d5 4 | a4 6 d5 6 a5 4 | c5 6 g4 6 eb5 4 | d5 8 f#5 8', 'd5 6 g4 6 bb4 4 | eb5 6 c5 6 g4 4 | bb4 6 g4 6 eb5 4 | c5 8 f#5 8'], lead: 'pulse', arp: 62, double: true }); return S;
    },
    /** The plain cellar, for rooms without a tune of their own. */
    bgm_battle: () => {
        const S = new Song({ bpm: 126, layers: 3, chords: 'Cm Ab Eb Bb Cm Ab Fm G Ab Bb Cm Gm Ab Fm G G7' });
        S.arp(0, 'lute', ['0.1.2.a.1.2.a.b.', '0.a.1.b.2.a.1.2.'], 48, { g: 0.28, d: 2, pan: -0.35 }); S.low(0, 'upright', ['0---0-5-0---8-5-', '0---0-5-8---7-5-'], 36, { g: 0.4 });
        S.tune(0, 'reed', 'g4 4 c5 4 eb5 6 d5 2 | c5 4 eb5 4 ab5 8 | g5 6 f5 2 eb5 4 bb4 4 | d5 12 . 4 | g5 4 eb5 4 c5 4 eb5 4 | ab5 6 g5 2 eb5 8 | f5 4 ab5 4 c6 4 ab5 4 | g5 8 b4 4 d5 4 | c5 4 eb5 4 ab5 6 g5 2 | f5 4 bb5 4 d5 8 | eb5 4 g5 4 c6 6 bb5 2 | bb5 4 g5 4 d5 8 | c6 4 ab5 4 eb5 4 c5 4 | ab5 4 f5 4 c5 4 f5 4 | g5 4 d5 4 b4 4 d5 4 | g5 6 f5 2 d5 4 b4 4', { g: 0.18, send: 0.4 });
        S.pad(0, 'strings', 55, { g: 0.08 }); S.beat(0, 'taiko', ['X.....x.x.......', 'X.....x.x..o..o.'], { g: 0.38, send: 0.3 }); S.beat(0, 'rim', '..o.x.o...o.x..o', { g: 0.15, pan: 0.4 });
        S.beat(1, 'kick', ['X...X...X...X...', 'X...X...X..xX...'], { g: 0.5, send: 0.03 }); S.beat(1, 'snare', '....X.......X..o', { g: 0.38, send: 0.2 }); S.beat(1, 'hat', '..x...x...x...xo', { g: 0.22, pan: 0.3 }); S.low(1, 'bass', '0.0.8.0.0.0.8.5.', 36, { g: 0.3 }); S.arp(1, 'stab', '0..0..0.0..0..0.', 55, { g: 0.1, d: 1 }); S.arp(1, 'stab', '2..2..2.2..2..2.', 55, { g: 0.1, d: 1, pan: 0.4 }); S.crash(1, [0, 8], 0.22); S.fill(1, [7, 15]);
        fire(S, 2, { guitar: ['0.00.00.0.00.00.', '0.00.00.0.55.77.'], root: 36, brass: ['c5 6 g4 6 eb4 4 | eb5 6 c5 6 ab4 4 | g4 6 bb4 6 eb5 4 | d5 8 bb4 8', 'c5 6 g4 6 eb5 4 | eb5 6 c5 6 ab4 4 | f4 6 ab4 6 c5 4 | b4 8 d5 8', 'eb5 6 c5 6 ab4 4 | c5 6 ab4 6 f4 4 | g4 6 b4 6 d5 4 | f5 8 b4 8'], lead: 'pulse', arp: 60 }); return S;
    },
    /** Back at the counter with the bill. */
    bgm_result: () => {
        const S = new Song({ bpm: 104, layers: 1, swing: 0.22, chords: 'F Bb C F Dm Gm C7 F Bb C Am Dm Bb F C7 F' });
        S.low(0, 'upright', '0...5...8...5...', 29, { g: 0.42 }); S.arp(0, 'lute', '..0.1.2...1.2.a.', 53, { g: 0.28, d: 2, pan: -0.35 }); S.arp(0, 'reed', '....0.......0...', 57, { g: 0.08, d: 2, pan: 0.4 }); S.arp(0, 'reed', '....1.......1...', 57, { g: 0.08, d: 2, pan: 0.5 });
        S.tune(0, 'kalimba', 'c5 3 f5 3 a5 2 g5 4 f5 4 | d5 3 f5 3 bb5 2 a5 8 | g5 3 e5 3 c5 2 e5 4 g5 4 | a5 12 . 4 | f5 3 a5 3 d6 2 c6 4 a5 4 | bb5 3 g5 3 d5 2 g5 8 | e5 3 g5 3 bb5 2 a5 4 g5 4 | f5 12 . 4', { g: 0.32, send: 0.5 });
        S.tune(0, 'ocarina', 'd5 4 f5 4 bb5 6 a5 2 | g5 6 e5 2 c5 8 | e5 4 a5 4 c6 6 b5 2 | a5 6 f5 2 d5 8 | bb5 4 a5 4 g5 4 f5 4 | a5 6 g5 2 f5 8 | e5 4 g5 4 bb5 4 g5 4 | f5 12 . 4', { from: 8, g: 0.23, send: 0.6 });
        S.beat(0, 'frame', ['x...o...x..o....', 'x...o...x..o..o.'], { g: 0.26 }); S.beat(0, 'pot', '....o.......o..o', { g: 0.16, pan: 0.4 }); S.beat(0, 'shaker', 'o.x.o.x.o.x.o.x.', { g: 0.1, pan: -0.4 }); crackle(S, 0, 160, 0.12); return S;
    }
};
/** Top layer shared by the battle tunes: driving power chords, a brass call, choir and rolling drums. */
function fire(S, l, { guitar, root, brass, lead, arp, double }) {
    for (const pan of [-0.6, 0.6]) S.low(l, 'guitar', guitar, root, { g: 0.17, v: 0.9, pan, send: 0.06 });
    [0, 4, 12].forEach((from, i) => S.tune(l, 'brass', brass[i], { from, g: 0.17, send: 0.35, v: 0.85 }));
    S.pad(l, 'choir', 60, { g: 0.12, v: 0.8 }); S.arp(l, lead, '0a1b2a1b0a1b2a1b', arp, { g: 0.09, d: 1, pan: 0.3, send: 0.3 });
    S.beat(l, 'taiko', double ? ['XxxxXxxxXxxxXxxx', 'XxxxXxxxXxXxXXXX'] : ['X.xxX.xxX.xxX.xx', 'X.xxX.xxX.xXXxXX'], { g: 0.36, tune: -3, pan: -0.15, send: 0.2 }); S.beat(l, 'open', '..x...x...x...x.', { g: 0.24, pan: 0.35 }); S.crash(l, [0, 4, 8, 12], 0.3);
}
/** Mix-bus settings per tune. */
export const FINISH = { bgm_title: { room: 0.88, echoSteps: 6 }, bgm_board: { room: 0.9, echoSteps: 3, echoGain: 0.35 }, bgm_battle_forest: { room: 0.88, echoSteps: 3 }, bgm_result: { room: 0.78 } };
