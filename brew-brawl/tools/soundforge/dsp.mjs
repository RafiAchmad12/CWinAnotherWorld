/** Offline synthesis: every voice is rendered sample by sample, so quality is not limited by the phone. */
import { spawnSync } from 'node:child_process';

export const SR = 44100;
export const TAU = Math.PI * 2;
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
export const buf = (sec) => new Float32Array(Math.max(1, Math.round(sec * SR)));

// ---- Building blocks ----
/** Band-limited saw / pulse (polyBLEP), so high notes stay clean. */
const blep = (t, dt) => (t < dt ? ((t /= dt), t + t - t * t - 1) : t > 1 - dt ? ((t = (t - 1) / dt), t * t + t + t + 1) : 0);
export function osc(out, f, { shape = 'saw', gain = 1, detune = 0, duty = 0.5, phase = 0, vib = 0, vibHz = 5.4, glide = 0 } = {}) {
    const base = f * 2 ** (detune / 1200); let p = phase % 1;
    for (let i = 0; i < out.length; i++) {
        const t = i / SR;
        const k = (vib ? 1 + vib * Math.sin(TAU * vibHz * t) * clamp((t - 0.18) * 4, 0, 1) : 1) * (glide ? 2 ** ((glide * Math.exp(-t * 40)) / 12) : 1);
        const dt = (base * k) / SR; p += dt; if (p >= 1) p -= 1;
        let v;
        if (shape === 'sine') v = Math.sin(TAU * p);
        else if (shape === 'tri') v = 1 - 4 * Math.abs(p - 0.5);
        else if (shape === 'saw') v = 2 * p - 1 - blep(p, dt);
        else { const q = (p + 1 - duty) % 1; v = (p < duty ? 1 : -1) + blep(p, dt) - blep(q, dt) - (2 * duty - 1); }
        out[i] += v * gain;
    }
    return out;
}
/** RBJ biquad; freq may be a function of time for sweeps. */
export function filt(x, type, freq, q = 0.707) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0, b1, b2, a1, a2;
    const set = (f) => {
        const w = (TAU * clamp(f, 20, SR * 0.45)) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
        if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); } else { b0 = al; b1 = 0; b2 = -al; }
        b0 /= a0; b1 /= a0; b2 /= a0; a1 = (-2 * c) / a0; a2 = (1 - al) / a0;
    };
    const moving = typeof freq === 'function'; if (!moving) set(freq);
    for (let i = 0; i < x.length; i++) {
        if (moving && i % 16 === 0) set(freq(i / SR));
        const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
    }
    return x;
}
export function env(x, f) { for (let i = 0; i < x.length; i++) x[i] *= f(i / SR); return x; }
export const adsr = (a, d, s, r, len) => (t) => (t < a ? t / a : t < a + d ? 1 - (1 - s) * ((t - a) / d) : s) * (t > len ? Math.max(0, 1 - (t - len) / r) ** 2 : 1);
export const decay = (k, a = 0.001) => (t) => Math.min(1, t / a) * Math.exp(-t * k);
export function noise(sec, seed = 7) { const r = rng(seed * 7919), b = buf(sec); for (let i = 0; i < b.length; i++) b[i] = r() * 2 - 1; return b; }
export function drive(x, k) { const n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / n; return x; }
export function mix(...parts) { const o = new Float32Array(Math.max(...parts.map((p) => p[0].length + Math.round((p[2] ?? 0) * SR)))); for (const [b, g = 1, at = 0] of parts) { const s = Math.round(at * SR); for (let i = 0; i < b.length; i++) o[s + i] += b[i] * g; } return o; }
/** Struck object: a set of decaying partials. */
export function modal(f, partials, sec, seed = 1) { const o = buf(sec), r = rng(seed); for (const [ratio, g, k] of partials) { const w = (TAU * f * ratio) / SR, ph = r() * 0.4; if (f * ratio > SR * 0.45) continue; for (let i = 0; i < o.length; i++) o[i] += Math.sin(w * i + ph) * g * Math.exp((-k * i) / SR); } return o; }

// ---- Instruments: (midi, seconds, velocity) -> mono buffer ----
function string(midi, sec, vel, { bright, damp, tail, snap = 0, body = 1 }) {
    const f = hz(midi), n = SR / f - 0.5, N = Math.floor(n), fr = n - N, line = new Float32Array(N + 2), r = rng(midi * 131 + 7);
    let lp = 0; for (let i = 0; i < line.length; i++) { lp += (r() * 2 - 1 - lp) * clamp(bright * (0.5 + vel * 0.6), 0.05, 1); line[i] = lp; }
    // pluck position comb gives the hollow lute tone
    const pos = Math.max(1, Math.floor(N * 0.18)); for (let i = line.length - 1; i >= pos; i--) line[i] -= line[i - pos] * 0.6;
    const o = buf(sec + tail); let at = 0, prev = 0; const loss = damp ** (110 / f) * 0.9995;
    for (let i = 0; i < o.length; i++) { const j = (at + 1) % line.length, v = line[at] * (1 - fr) + line[j] * fr, y = (v * 0.5 + prev * 0.5) * loss; prev = v; o[i] = v; line[(at + N + 1) % line.length] = y; at = j; }
    if (snap) { const s = env(filt(noise(0.03, midi), 'bp', 2600, 1.2), decay(160)); for (let i = 0; i < s.length; i++) o[i] += s[i] * snap; }
    if (body) { const b = filt(Float32Array.from(o), 'bp', 210, 1.4), c = filt(Float32Array.from(o), 'bp', 520, 2); for (let i = 0; i < o.length; i++) o[i] += b[i] * 0.7 * body + c[i] * 0.35 * body; }
    return env(o, (t) => (t > sec ? Math.exp(-(t - sec) * 9) : 1) * vel);
}
const stack = (midi, len, { n = 5, spread = 14, shape = 'saw', vib = 0.003 }) => { const o = buf(len), r = rng(midi); for (let i = 0; i < n; i++) osc(o, hz(midi), { shape, gain: 1 / n, detune: ((i / (n - 1 || 1)) * 2 - 1) * spread, phase: r(), vib, vibHz: 4.7 + r() }); return o; };
export const I = {
    lute: (m, s, v) => string(m, s, v, { bright: 0.55, damp: 0.985, tail: 0.5 }),
    pizz: (m, s, v) => string(m, Math.min(s, 0.16), v, { bright: 0.3, damp: 0.95, tail: 0.25, body: 1.4 }),
    shami: (m, s, v) => string(m, Math.min(s, 0.5), v, { bright: 0.95, damp: 0.965, tail: 0.3, snap: 1.6, body: 0.8 }),
    marimba: (m, s, v) => mix([modal(hz(m), [[1, 1, 7], [3.93, 0.28, 18], [9.2, 0.1, 40]], 0.9), v], [env(filt(noise(0.02, m), 'bp', 1800, 1), decay(220)), 0.3 * v]),
    kalimba: (m, s, v) => mix([modal(hz(m), [[1, 1, 4.2], [2.01, 0.12, 8], [5.4, 0.22, 16], [8.9, 0.06, 30]], 1.4), v * 0.9]),
    ocarina(m, s, v) {
        const len = s + 0.12, o = buf(len), f = hz(m); osc(o, f, { shape: 'sine', vib: 0.006, glide: -0.35 }); osc(o, f * 2, { shape: 'sine', gain: 0.14, vib: 0.006 }); osc(o, f * 3, { shape: 'sine', gain: 0.05, vib: 0.006 });
        const b = filt(noise(len, m), 'bp', f * 2, 3); for (let i = 0; i < o.length; i++) o[i] += b[i] * 0.16;
        return env(o, (t) => adsr(0.045, 0.1, 0.82, 0.11, s)(t) * v * 0.8);
    },
    reed: (m, s, v) => { const o = stack(m, s + 0.1, { n: 3, spread: 9, shape: 'pulse', vib: 0.002 }); return env(filt(filt(o, 'lp', 2600), 'hp', 180), (t) => adsr(0.03, 0.08, 0.8, 0.09, s)(t) * v * 0.7); },
    strings: (m, s, v) => env(filt(filt(stack(m, s + 0.5, { n: 6, spread: 15 }), 'lp', 900 + v * 2200), 'hp', 120), (t) => adsr(0.14, 0.2, 0.85, 0.48, s)(t) * v),
    stab: (m, s, v) => env(filt(stack(m, s + 0.12, { n: 5, spread: 12, vib: 0 }), 'lp', (t) => 700 + 3600 * v * Math.exp(-t * 14)), (t) => adsr(0.012, 0.09, 0.55, 0.1, s)(t) * v),
    brass: (m, s, v) => env(drive(filt(stack(m, s + 0.18, { n: 4, spread: 9 }), 'lp', (t) => 380 + 3400 * v * Math.min(1, t * 16) * (0.55 + 0.45 * Math.exp(-t * 3)), 0.9), 1.6), (t) => adsr(0.028, 0.12, 0.8, 0.16, s)(t) * v),
    choir(m, s, v) { const src = stack(m, s + 0.6, { n: 6, spread: 18, vib: 0.005 }), o = new Float32Array(src.length); for (const [f, q, g] of [[640, 6, 1], [1080, 8, 0.6], [2500, 9, 0.22]]) { const b = filt(Float32Array.from(src), 'bp', f, q); for (let i = 0; i < o.length; i++) o[i] += b[i] * g * 2.4; } return env(o, (t) => adsr(0.2, 0.2, 0.9, 0.55, s)(t) * v); },
    pulse: (m, s, v) => { const o = buf(s + 0.06); osc(o, hz(m), { shape: 'pulse', duty: 0.25, vib: 0.005, gain: 0.6 }); osc(o, hz(m), { shape: 'pulse', duty: 0.5, detune: 7, gain: 0.35 }); return env(filt(o, 'lp', 5200), (t) => adsr(0.004, 0.1, 0.6, 0.05, s)(t) * v * 0.75); },
    bass: (m, s, v) => { const o = buf(s + 0.07); osc(o, hz(m), { shape: 'saw', gain: 0.55 }); osc(o, hz(m), { shape: 'pulse', detune: -8, gain: 0.3 }); filt(o, 'lp', (t) => 220 + 1500 * v * Math.exp(-t * 11), 1.1); osc(o, hz(m), { shape: 'sine', gain: 0.6 }); return env(drive(o, 1.4), (t) => adsr(0.005, 0.08, 0.75, 0.06, s)(t) * v); },
    upright: (m, s, v) => mix([string(m, s, v, { bright: 0.22, damp: 0.978, tail: 0.15, body: 0.6 }), 1.3], [env(osc(buf(s + 0.1), hz(m), { shape: 'sine' }), (t) => adsr(0.006, 0.2, 0.4, 0.1, s)(t) * v), 0.5]),
    /** Palm-muted or ringing power chord through a small amp. */
    guitar(m, s, v) { const mute = s < 0.17, o = buf(s + 0.06); for (const [iv, g] of [[0, 1], [7, 0.8], [12, 0.55]]) for (const d of [-6, 6]) osc(o, hz(m + iv), { gain: g * 0.4, detune: d, phase: d > 0 ? 0.3 : 0 }); if (mute) filt(o, 'lp', (t) => 500 + 2600 * Math.exp(-t * 24)); drive(filt(o, 'hp', 110), 5 + v * 5); filt(filt(filt(o, 'lp', 3600, 0.9), 'lp', 4800), 'hp', 85); return env(o, (t) => adsr(0.003, mute ? 0.09 : 0.2, mute ? 0.25 : 0.8, 0.05, s)(t) * v * 0.8); }
};
// ---- Drums: (velocity, tune) -> mono buffer ----
const sweep = (f0, f1, k, sec) => { const o = buf(sec); let p = 0; for (let i = 0; i < o.length; i++) { p += (f1 + (f0 - f1) * Math.exp((-k * i) / SR)) / SR; o[i] = Math.sin(TAU * p); } return o; };
const METAL = [[1, 1, 9], [1.47, 0.7, 11], [2.09, 0.55, 14], [2.56, 0.5, 17], [3.41, 0.35, 22], [4.77, 0.25, 30]];
export const D = {
    kick: (v) => mix([drive(env(sweep(190, 47, 34, 0.42), decay(9)), 1.8), v], [env(filt(noise(0.02), 'hp', 2000), decay(260)), 0.35 * v]),
    taiko: (v, t = 0) => mix([drive(env(sweep(150 * 2 ** (t / 12), 66 * 2 ** (t / 12), 22, 0.9), decay(5.2)), 1.5), v], [env(filt(noise(0.14, 3), 'lp', 900), decay(34)), 1.1 * v], [modal(66 * 2 ** (t / 12), [[1.59, 0.4, 9], [2.14, 0.25, 12], [2.65, 0.15, 15]], 0.5), v * 0.7]),
    frame: (v, t = 0) => mix([env(sweep(260 * 2 ** (t / 12), 130 * 2 ** (t / 12), 50, 0.35), decay(13)), v * 0.8], [env(filt(noise(0.08, 5), 'bp', 900, 0.8), decay(55)), 0.8 * v]),
    snare: (v) => mix([env(sweep(320, 185, 60, 0.2), decay(24)), v * 0.7], [env(filt(filt(noise(0.26, 9), 'hp', 1300), 'lp', 8500), decay(19)), v * 0.85]),
    rim: (v) => mix([modal(1650, [[1, 1, 70], [1.6, 0.6, 90]], 0.08), v * 0.7], [env(filt(noise(0.02, 2), 'bp', 3000, 1), decay(200)), v * 0.5]),
    hat: (v) => env(filt(noise(0.07, 11), 'hp', 7200), (t) => decay(70)(t) * v * 0.6),
    open: (v) => env(filt(noise(0.35, 12), 'hp', 6400), (t) => decay(12)(t) * v * 0.5),
    shaker: (v) => env(filt(noise(0.09, 13), 'bp', 6200, 1), (t) => Math.min(1, t * 60) * Math.exp(-t * 40) * v),
    crash: (v) => mix([env(filt(noise(2.4, 14), 'hp', 3600), decay(2.1)), v * 0.5], [modal(820, METAL.map(([r, g]) => [r, g, 3]), 2), v * 0.06]),
    clap: (v) => { const n = filt(noise(0.24, 15), 'bp', 1500, 0.9); return env(n, (t) => (t < 0.03 ? Math.exp(-(t % 0.01) * 260) : Math.exp(-(t - 0.03) * 24)) * v * 1.5); },
    /** Kitchen percussion: cooking pot, pan lid and cleaver on board. */
    pot: (v, t = 0) => mix([modal(410 * 2 ** (t / 12), METAL, 0.5), v * 0.34], [env(filt(noise(0.02, 4), 'hp', 2500), decay(200)), v * 0.4]),
    pan: (v, t = 0) => mix([modal(930 * 2 ** (t / 12), METAL.map(([r, g, k]) => [r, g, k * 0.5]), 0.9), v * 0.26], [env(filt(noise(0.03, 6), 'hp', 4000), decay(120)), v * 0.4]),
    chop: (v) => mix([env(filt(noise(0.05, 8), 'bp', 1900, 0.8), decay(95)), v * 1.4], [env(sweep(420, 210, 90, 0.09), decay(48)), v * 0.7])
};

// ---- Stereo stems that wrap around the loop point ----
export class Stem {
    constructor(sec) { this.n = Math.round(sec * SR); for (const k of ['l', 'r', 'sl', 'sr']) this[k] = new Float32Array(this.n); }
    add(b, at, gain = 1, pan = 0, send = 0.2) {
        const s = Math.round(at * SR), a = ((pan + 1) * Math.PI) / 4, gl = Math.cos(a) * gain * 1.2, gr = Math.sin(a) * gain * 1.2, { n } = this;
        // a hair of delay on the far ear widens each part
        const far = Math.round(Math.abs(pan) * 18);
        for (let i = 0; i < b.length; i++) { const L = (((s + i + (pan > 0 ? far : 0)) % n) + n) % n, R = (((s + i + (pan < 0 ? far : 0)) % n) + n) % n; this.l[L] += b[i] * gl; this.r[R] += b[i] * gr; if (send) { this.sl[L] += b[i] * gl * send; this.sr[R] += b[i] * gr * send; } }
    }
    /** Reverb and tempo echo run around the loop twice, so the tail of the last bar is already under the first. */
    finish({ room = 0.84, wet = 0.9, echo = 0, echoGain = 0.3 } = {}) {
        if (echo) { const d = Math.round(echo * SR); for (let pass = 0; pass < 2; pass++) { const sl = Float32Array.from(this.sl); for (let i = 0; i < this.n; i++) { const j = (i - d + this.n) % this.n; this.sl[i] += this.sr[j] * echoGain * (pass ? 0.4 : 1); this.sr[i] += sl[j] * echoGain * (pass ? 0.4 : 1); } } }
        const [L, R] = reverb(this.sl, this.sr, room, true); for (let i = 0; i < this.n; i++) { this.l[i] += L[i] * wet; this.r[i] += R[i] * wet; }
        return this;
    }
}
export function reverb(inL, inR, room = 0.84, wrap = false) {
    const out = [0, 23].map((sp, ch) => {
        const src = ch ? inR : inL, n = src.length, o = new Float32Array(n);
        const comb = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((d) => ({ b: new Float32Array(d + sp), i: 0, s: 0 })), ap = [556, 441, 341, 225].map((d) => ({ b: new Float32Array(d + sp), i: 0 }));
        let hp = 0; const pre = Math.round(0.018 * SR);
        for (let pass = wrap ? 0 : 1; pass < 2; pass++) for (let k = 0; k < n; k++) {
            const j = k - pre, raw = j >= 0 ? src[j] : wrap ? src[j + n] : 0; hp += (raw - hp) * 0.03; const x = (raw - hp) * 0.03; let y = 0;
            for (const c of comb) { const v = c.b[c.i]; y += v; c.s = v * 0.7 + c.s * 0.3; c.b[c.i] = x + c.s * room; if (++c.i >= c.b.length) c.i = 0; }
            for (const a of ap) { const v = a.b[a.i]; a.b[a.i] = y + v * 0.5; y = v - y; if (++a.i >= a.b.length) a.i = 0; }
            if (pass) o[k] = y;
        }
        return o;
    });
    return out;
}

// ---- Files ----
export function wav(chans, rate = SR) {
    const n = chans[0].length, c = chans.length, b = Buffer.alloc(44 + n * c * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * c * 2, 40);
    for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeInt16LE(Math.round(clamp(chans[k][i], -1, 1) * 32767), 44 + (i * c + k) * 2);
    return b;
}
export function ff(args, input) { const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], { input, maxBuffer: 1 << 28 }); if (r.error || r.status) throw new Error(`ffmpeg failed: ${r.error ?? r.stderr.toString().slice(-400)}`); return r; }
export function lufs(chans) { const t = ff(['-i', '-', '-af', 'ebur128', '-f', 'null', '-'], wav(chans)).stderr.toString(); return Number(/Integrated loudness:\s+I:\s+(-?[\d.]+)/.exec(t.slice(t.lastIndexOf('Summary')))[1]); }
