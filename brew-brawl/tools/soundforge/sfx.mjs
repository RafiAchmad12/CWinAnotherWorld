/** Sound effects, built like foley: a hard transient, a body, then a tail in a small stone room. */
import { I, D, SR, TAU, adsr, buf, clamp, decay, drive, env, filt, hz, mix, modal, noise, osc, reverb } from './dsp.mjs';

const sweep = (f, sec, a) => { const o = buf(sec); let p = 0; for (let i = 0; i < o.length; i++) { p += f(i / SR) / SR; o[i] = Math.sin(TAU * p) * a(i / SR); } return o; };
const air = (sec, seed, f, q, a) => env(filt(noise(sec, seed), 'bp', f, q), a);
const chime = (notes, gap, g = 0.4, inst = 'kalimba') => mix(...notes.map((n, i) => [I[inst](n, 0.4, 0.9), g, i * gap]));
const steel = (f, k, sec, seed = 1) => modal(f, [[1, 1, k], [1.51, 0.8, k * 1.2], [2.32, 0.6, k * 1.4], [3.17, 0.5, k * 1.8], [4.43, 0.35, k * 2.4], [6.1, 0.2, k * 3.2]], sec, seed);
const bump = (f0, f1, k, d, sec) => drive(sweep((t) => f1 + (f0 - f1) * Math.exp(-t * k), sec, decay(d)), 2);
/** Blade through air: a bright band that rises then falls. */
const slash = (sec, seed, top = 5200) => air(sec, seed, (t) => 700 + top * Math.sin((Math.PI * t) / sec) ** 2, 1.3, (t) => Math.sin((Math.PI * t) / sec) ** 1.6 * 1.5);

/** name -> [render(variant), variants, loudness (peak dB), room send] */
export const SFX = {
    sfx_ui_tap: [(v) => mix([I.marimba(79 + v * 2, 0.05, 0.7), 0.6], [D.chop(0.5), 0.35]), 2, -9, 0.1],
    sfx_ui_toggle: [() => mix([I.marimba(72, 0.05, 0.7), 0.6], [I.marimba(79, 0.05, 0.8), 0.6, 0.07]), 1, -9, 0.1],
    sfx_denied: [() => mix([I.marimba(52, 0.08, 0.8), 0.8], [I.marimba(51, 0.1, 0.8), 0.8, 0.09], [D.chop(0.6), 0.4]), 1, -8, 0.1],
    sfx_card_draw: [(v) => mix([air(0.13, 21 + v, (t) => 2400 + 9000 * t, 0.9, (t) => Math.min(1, t * 90) * Math.exp(-t * 26)), 1.2], [D.chop(0.3), 0.25, 0.07]), 3, -11, 0.08],
    sfx_card_select: [() => mix([air(0.07, 24, 3800, 1, decay(48)), 0.8], [I.kalimba(83, 0.1, 0.6), 0.35, 0.01]), 1, -11, 0.15],
    sfx_card_play: [(v) => mix([slash(0.2, 30 + v, 3800), 0.7], [D.frame(0.9, 3), 0.7, 0.08], [I.kalimba(74 + v * 3, 0.2, 0.7), 0.3, 0.09]), 3, -7, 0.2],
    sfx_whoosh: [(v) => slash(0.34, 40 + v, 3200), 2, -10, 0.2],
    sfx_hit: [(v) => mix([slash(0.1, 50 + v, 7000), 0.6], [bump(260 - v * 25, 70, 40, 15, 0.3), 0.9, 0.05], [steel(1700 + v * 190, 22, 0.35, v + 1), 0.2, 0.05], [air(0.12, 54 + v, 2400, 0.7, decay(42)), 1.3, 0.05]), 3, -4, 0.16],
    sfx_heavy_hit: [(v) => mix([bump(320, 38, 20, 5.5, 0.95), 1.1], [D.taiko(1, -5 + v), 0.7], [steel(620 + v * 60, 5, 1.1, v + 4), 0.28, 0.01], [drive(air(0.5, 60 + v, (t) => 3800 * Math.exp(-t * 7) + 200, 0.6, decay(9)), 3), 0.7], [D.crash(0.8), 0.35, 0.02]), 2, -1.5, 0.35],
    sfx_enemy_hit: [(v) => mix([bump(190 - v * 18, 52, 30, 11, 0.4), 1], [air(0.16, 70 + v, 900, 0.7, decay(28)), 1.6], [env(filt(osc(buf(0.22), 105 - v * 9, { shape: 'saw', glide: 5 }), 'bp', (t) => 900 - t * 2400, 1.6), (t) => Math.sin(Math.min(1, t / 0.22) * Math.PI) * 0.9), 0.55, 0.02]), 3, -4, 0.18],
    sfx_block: [(v) => mix([steel(540 + v * 70, 7, 0.9, 7 + v), 0.42], [steel(1240 + v * 90, 13, 0.4, 9), 0.2], [bump(210, 90, 50, 20, 0.2), 0.7], [air(0.05, 77, 5200, 0.8, decay(110)), 1]), 2, -5, 0.28],
    sfx_heal: [() => mix([chime([67, 71, 74, 79, 83], 0.07, 0.42), 1], [env(filt(noise(0.8, 81), 'bp', (t) => 1200 + 3600 * t, 2.2), (t) => Math.sin((Math.PI * t) / 0.8) * 0.5), 0.5], [I.choir(67, 0.5, 0.6), 0.16]), 1, -7, 0.5],
    sfx_buff: [() => mix([chime([62, 69, 74, 81], 0.055, 0.4), 1], [I.brass(62, 0.32, 0.9), 0.3, 0.1], [I.brass(69, 0.32, 0.9), 0.24, 0.1], [slash(0.35, 85, 6000), 0.4]), 1, -6, 0.35],
    sfx_windup: [() => mix([env(filt(osc(osc(buf(0.62), 55, { shape: 'saw' }), 55, { shape: 'saw', detune: 1200, gain: 0.5 }), 'lp', (t) => 200 + 5200 * (t / 0.62) ** 2, 3), (t) => (t / 0.62) ** 1.4), 0.5], [sweep((t) => 90 + 620 * (t / 0.62) ** 2, 0.62, (t) => (t / 0.62) ** 2 * 0.6), 0.6], [air(0.62, 90, (t) => 800 + 6800 * (t / 0.62), 1.4, (t) => (t / 0.62) ** 2 * 1.5), 0.6], [D.taiko(0.7, 4), 0.35, 0.02], [D.taiko(0.9, 6), 0.35, 0.28]), 1, -4, 0.25],
    sfx_serve: [() => mix([steel(1960, 3.4, 1.4, 3), 0.3], [I.kalimba(84, 0.4, 0.9), 0.45], [I.kalimba(88, 0.4, 0.9), 0.4, 0.1], [D.pot(0.5, 5), 0.3]), 1, -7, 0.4],
    sfx_wave_clear: [() => mix([I.brass(67, 0.12, 0.9), 0.4], [I.brass(72, 0.12, 0.9), 0.4, 0.13], [I.brass(76, 0.4, 1), 0.42, 0.26], [I.brass(67, 0.4, 0.9), 0.28, 0.26], [D.taiko(1), 0.6, 0.26], [D.crash(0.7), 0.3, 0.26], [chime([84, 88, 91], 0.06, 0.25), 1, 0.3]), 1, -5, 0.35],
    sfx_victory: [() => { const P = [[60, 0, 0.14], [64, 0.15, 0.14], [67, 0.3, 0.14], [72, 0.45, 0.3], [70, 0.8, 0.14], [74, 0.95, 0.14], [77, 1.1, 0.3], [76, 1.45, 1.1]]; return mix(...P.flatMap(([n, at, d]) => [[I.brass(n, d, 1), 0.36, at], [I.brass(n - 12, d, 0.9), 0.22, at], [I.pulse(n + 12, d, 0.7), 0.09, at]]), ...[60, 64, 67].map((n) => [I.brass(n, 1.1, 0.9), 0.2, 1.45]), ...[48, 60].map((n) => [I.strings(n, 1.2, 0.9), 0.2, 1.45]), [D.taiko(1), 0.6, 0.45], [D.taiko(0.9, 2), 0.5, 1.1], [D.taiko(1, -3), 0.8, 1.45], [D.crash(1), 0.45, 1.45], [chime([84, 88, 91, 96], 0.09, 0.28), 1, 1.55]); }, 1, -3, 0.35],
    sfx_defeat: [() => mix(...[[62, 0], [60, 0.32], [57, 0.64], [53, 1.0]].flatMap(([n, at], i) => [[I.brass(n, i === 3 ? 1 : 0.28, 0.55), 0.32, at], [I.strings(n - 12, i === 3 ? 1.1 : 0.3, 0.6), 0.28, at]]), [I.strings(50, 1.2, 0.7), 0.24, 1], [D.taiko(1, -7), 0.8, 1], [D.pan(0.7, -4), 0.35, 1.5], [D.pan(0.4, -3), 0.3, 1.72]), 1, -4, 0.45],
    sfx_stamp: [() => mix([bump(170, 60, 45, 18, 0.25), 1], [D.chop(1), 0.8], [air(0.1, 95, 1500, 0.6, decay(50)), 0.8]), 1, -4, 0.15],
    sfx_print_tick: [(v) => mix([air(0.035, 97 + v, 3400, 1.2, decay(130)), 1.2], [D.rim(0.5), 0.3]), 2, -14, 0.05],
    sfx_score_tick: [() => mix([I.kalimba(86, 0.05, 0.8), 0.5], [D.rim(0.3), 0.15]), 1, -12, 0.12],
    sfx_turn_player: [() => mix([I.marimba(74, 0.1, 0.9), 0.6], [I.marimba(81, 0.2, 0.9), 0.6, 0.09], [D.frame(0.7), 0.5]), 1, -8, 0.3],
    sfx_turn_enemy: [() => mix([D.taiko(0.9, -3), 0.8], [I.brass(43, 0.3, 0.6), 0.32], [I.brass(44, 0.3, 0.5), 0.2]), 1, -7, 0.35],
    /** Old hinges, a heavy latch, then the glow behind the door. */
    sfx_portal: [() => mix([D.chop(0.9), 0.6], [steel(410, 12, 0.4, 5), 0.25], [env(filt(osc(buf(0.5), 88, { shape: 'pulse', duty: 0.12, vib: 0.09, vibHz: 13 }), 'bp', (t) => 700 + 900 * Math.sin(t * 6), 5), (t) => Math.sin((Math.PI * t) / 0.5) * 0.8), 0.35, 0.06], [I.choir(62, 0.6, 0.8), 0.3, 0.2], [I.choir(69, 0.6, 0.8), 0.26, 0.2], [chime([74, 81, 86], 0.09, 0.25), 1, 0.25], [slash(0.7, 101, 2600), 0.5, 0.2]), 1, -6, 0.5],
    sfx_step: [(v) => mix([air(0.05, 110 + v, 700 + v * 120, 0.9, decay(75)), 1.2], [steel(2300 + v * 260, 60, 0.08, v + 2), 0.07]), 3, -17, 0.35],
    /** Loading story: the fall, each piece of armour snapping on, and the landing. */
    sfx_story_fall: [() => mix([sweep((t) => 1250 * Math.exp(-t * 0.62) * (1 + 0.012 * Math.sin(t * 34)), 2.6, (t) => Math.min(1, t * 5) * Math.exp(-t * 0.8) * 0.5), 0.5], [air(2.8, 120, (t) => 500 + 1700 * Math.sin(t * 1.2) ** 2, 0.9, (t) => Math.sin((Math.PI * t) / 2.8) * 1.3), 0.8], [chime([86, 83, 79, 76, 71, 67], 0.3, 0.2), 1, 0.2]), 1, -8, 0.6],
    sfx_story_piece: [(v) => mix([steel(760 + v * 120, 6, 0.8, 11 + v), 0.3], [D.chop(0.8), 0.5], [I.kalimba([74, 77, 81][v], 0.4, 0.9), 0.5, 0.02]), 3, -7, 0.4],
    sfx_story_land: [() => mix([bump(200, 40, 24, 6, 0.8), 1], [D.taiko(1, -4), 0.7], [steel(500, 5, 1, 15), 0.26], [air(0.4, 130, 500, 0.6, decay(10)), 1.2], [I.brass(62, 0.5, 1), 0.26, 0.1], [I.brass(69, 0.5, 1), 0.22, 0.1], [I.brass(74, 0.5, 1), 0.2, 0.1]), 1, -3, 0.45]
};
/** Peak-normalised stereo render with its room tail, trimmed where it falls silent. */
export function renderSfx([make, , peak, send], v) {
    const dry = make(v), n = dry.length + Math.round(SR * (send > 0.3 ? 0.9 : 0.35)), x = new Float32Array(n); x.set(dry);
    const s = x.map((q) => q * send), [L, R] = reverb(s, s, send > 0.3 ? 0.82 : 0.7), l = x.map((q, i) => q + L[i]), r = x.map((q, i) => q + R[i]);
    let top = 0; for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(l[i]), Math.abs(r[i])); const g = 10 ** (peak / 20) / top;
    let end = n; while (end > 1 && Math.max(Math.abs(l[end - 1]), Math.abs(r[end - 1])) * g < 0.0016) end--; const fade = Math.min(end, 600);
    return [l, r].map((c) => { const o = c.slice(0, end); for (let i = 0; i < end; i++) o[i] = clamp(o[i] * g * (i > end - fade ? (end - i) / fade : 1), -1, 1); return o; });
}
