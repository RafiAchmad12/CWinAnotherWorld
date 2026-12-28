import { Fig, M, ell, cap, box, poly, tube, uni, smin, cut, inter, furry, ik, noise, lerp, ring } from './core.mjs';
import { R } from './ramps.mjs';

export const FW = 144, FH = 120, GROUND = 108, CX = 72;
const sin = (t) => Math.sin(t * Math.PI * 2);
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i / n, i));
const base = (x, y, sx = 1, sy = 1, rot = 0) => new M().t(CX + x, GROUND + y).r(rot).s(sx, sy);
/** Effects are authored on a 128x112 grid; this centres them in the wider frame. */
const ABS = () => new M().t(8, 6);
const eyeStyle = { fx: false, noSeam: true };

function limb(f, m, ax, ay, bx, by, l1, l2, r1, r2, bend, mat, o = {}) {
    const [jx, jy] = ik(ax, ay, bx, by, l1, l2, bend);
    f.add(m, uni(cap(ax, ay, r1, jx, jy, (r1 + r2) / 2), cap(jx, jy, (r1 + r2) / 2, bx, by, r2)), mat, o);
    return [jx, jy];
}
/** Swoosh drawn as an arc band; used on the fast frames of attacks. */
function swoosh(f, cx, cy, rad, a0, a1, wid, mats) {
    const pt = (a, r) => [cx + Math.cos((a * Math.PI) / 180) * r, cy + Math.sin((a * Math.PI) / 180) * r];
    mats.forEach((mat, k) => {
        const out = [], inn = [];
        for (let i = 0; i <= 12; i++) {
            const t = i / 12, a = lerp(a0, a1, t), w = wid * (1 - k * 0.38) * t;
            out.push(pt(a, rad)); inn.unshift(pt(a, rad - w));
        }
        f.add(ABS(), poly([...out, ...inn]), mat, { fx: true });
    });
}
function sparkle(f, x, y, s, c = '#fff5b0') {
    f.add(ABS().t(x, y), poly([[0, -s], [s * 0.22, -s * 0.22], [s, 0], [s * 0.22, s * 0.22], [0, s], [-s * 0.22, s * 0.22], [-s, 0], [-s * 0.22, -s * 0.22]]), c, { fx: true });
}

// ------------------------------------------------------------------ HERO
export function heroFig(p = {}, w = FW, h = FH, root = null) {
    p = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, lean: 0, crouch: 0, head: 0, hx: 0, hand: [12, -40], off: [-11, -29], ham: -62, hamBack: false,
        fl: -8, fr: 8, flY: 0, frY: 0, eye: 'open', mouth: 'smile', scarf: 0, noHam: false, cup: false, ...p };
    const f = new Fig(w, h), m = (root ?? new M().t(CX, GROUND)).t(p.x, p.y).r(p.rot).s(p.sx, p.sy);
    const hipY = -21 + p.crouch;
    const T = m.t(0, hipY).r(p.lean);            // torso space, origin at hips
    const H = T.t(1 + p.hx, -23).r(p.head);      // head space, origin at neck
    const toT = (x, y) => [x, y - hipY];
    const shR = [8, -17], shL = [-8, -17];
    const hd = toT(...p.hand), of = toT(...p.off);
    const hammer = () => {
        if (p.noHam) return;
        const g = T.t(hd[0], hd[1]).r(p.ham);
        f.add(g, cap(-7, 0, 1.9, 22, 0, 1.7), R.wood, { g: 'ham' });
        f.add(g, box(-7, 0, 2.2, 2.6, 1), R.gold, { g: 'pom' });
        f.add(g, box(25, 0, 5.4, 10.5, 2), R.steel, { spec: 1.2, r: 5 });
        f.add(g, box(25, -9.6, 6.6, 3, 1.4), R.steel, { spec: 1 });
        f.add(g, box(25, 9.6, 6.6, 3, 1.4), R.steel, { spec: 1 });
        f.add(g, box(25, 0, 5.8, 1.5, 0.6), R.gold);
        f.add(g, cap(31, 0, 1.6, 33, 0, 1.2), R.steel);
    };
    // Far arm
    limb(f, T, shL[0], shL[1], of[0], of[1], 9, 9, 4.6, 3.8, 1, R.cloth, { tone: -0.12, g: 'armL' });
    f.add(T, ell(of[0], of[1], 3.9, 3.7), R.skin, { tone: -0.05 });
    if (p.hamBack) hammer();
    // Scarf tail + apron strings behind
    f.add(T, tube([[-5, -20], [-13, -17 + p.scarf], [-19, -18 + p.scarf * 1.8]], 2.6, 1.3), R.red, { tone: -0.08 });
    f.add(T, tube([[-8, -5], [-13, -3 + p.scarf * 0.6], [-15, 1 + p.scarf]], 1.4, 0.9), R.cloth);
    // Legs
    for (const [hx, fx, fy, tn, gg] of [[-4, p.fl, p.flY, -0.14, 'l'], [4, p.fr, p.frY, 0, 'r']]) {
        const [kx, ky] = ik(hx, hipY + 2, fx, -5 + fy, 9.5, 9.5, -1);
        f.add(m, uni(cap(hx, hipY + 1, 5, kx, ky, 4.4), cap(kx, ky, 4.4, fx, -6 + fy, 3.9)), R.navy, { tone: tn, g: 'leg' + gg });
        f.add(m, smin(2, ell(fx + 1, -3.4 + fy, 5, 3.9), ell(fx + 4, -2.7 + fy, 4.6, 3)), R.boot, { tone: tn, spec: 0.6 });
        f.add(m, box(fx + 2.6, -0.6 + fy, 6.2, 1, 0.4), R.hair);
    }
    // Torso, apron, scarf
    f.add(T, smin(3, ell(0, -14, 10.5, 9), box(0, -5, 8.5, 7, 4)), R.cloth, { r: 9 });
    f.add(T, smin(1, box(1.4, -7, 7.6, 8.5, 2.5), poly([[-6.6, -4], [9.2, -4], [11, 10], [-8, 10]], 0.8)), R.green, { r: 9 });
    f.add(T, tube([[-4.5, -14], [-5.6, -20]], 1.2), R.green, { tone: -0.05 });
    f.add(T, tube([[7.5, -14], [7.4, -20]], 1.2), R.green, { tone: -0.05 });
    f.add(T, box(1.8, 3.2, 5.2, 3.6, 1), R.green, { tone: -0.2, r: 2 });
    f.add(T, box(1.8, 0.2, 5.2, 0.7), R.green, { tone: 0.3 });
    f.add(T, ell(5, -10.2, 2.5, 2.6), R.gold, { spec: 1 });
    f.add(T, ell(5, -10.2, 0.7, 1.4), '#7a4326');
    f.add(T, smin(2, ell(0.8, -20.6, 8, 3.2), ell(4.5, -18, 3, 2.6)), R.red);
    // Head
    f.add(H, ell(-4, -13.5, 13.4, 12.6), R.hair, { g: 'hair' });
    f.add(H, smin(3, ell(2.6, -12, 11.6, 11), ell(5.4, -7.8, 8.6, 6.6)), R.skin, { r: 12, tone: 0.05 });
    f.add(H, ell(-6.6, -9.4, 2.9, 3.5), R.skin, { tone: -0.02 });
    f.add(H, ell(-6.3, -9.2, 1.2, 1.8), '#b0603f');
    // Face
    const ink = '#2a1218';
    for (const ex of [3.2, 11]) {
        const nr = ex > 5 ? 0.82 : 1;
        if (p.eye === 'open') {
            f.add(H, ell(ex, -10.6, 2.2 * nr, 3.3), ink, eyeStyle);
            f.add(H, ell(ex + 0.1, -9.6, 1.4 * nr, 1.7), '#7a4326', eyeStyle);
            f.add(H, ell(ex - 0.6, -12, 1 * nr, 1.1), '#ffffff', eyeStyle);
        } else if (p.eye === 'shut') f.add(H, tube([[ex - 2, -10], [ex, -9.2], [ex + 2, -10]], 0.75), ink);
        else if (p.eye === 'happy') f.add(H, tube([[ex - 2.1, -9.4], [ex, -11.6], [ex + 2.1, -9.4]], 0.8), ink);
        else if (p.eye === 'ouch') f.add(H, tube(ex < 5 ? [[ex - 2, -12], [ex + 1.6, -10.3], [ex - 2, -8.6]] : [[ex + 1.8, -12], [ex - 1.6, -10.3], [ex + 1.8, -8.6]], 0.75), ink);
        else {
            f.add(H, ell(ex, -10, 2.1 * nr, 2.5), ink, eyeStyle);
            f.add(H, ell(ex - 0.5, -10.8, 0.8, 0.8), '#ffffff', eyeStyle);
        }
        const by = p.eye === 'fierce' ? [-15, -13] : p.eye === 'ouch' ? [-13.6, -15.4] : [-15.8, -15.8];
        f.add(H, tube(ex < 5 ? [[ex - 2.4, by[0]], [ex + 2, by[1]]] : [[ex - 1.8, by[1]], [ex + 2, by[0]]], 0.85), '#3a1b1c');
    }
    f.add(H, ell(0.4, -6.2, 2, 1.1), '#f0906e');
    f.add(H, ell(12, -6.2, 1.4, 1.1), '#f0906e');
    f.add(H, ell(8, -7.8, 0.9, 0.7), '#dc9060');
    if (p.mouth === 'smile') f.add(H, tube([[5.2, -4.6], [7.2, -3.7], [9.4, -4.8]], 0.65), '#7a2a2c');
    else if (p.mouth === 'open') { f.add(H, ell(7.4, -4, 2.6, 2.2), '#7a2a2c'); f.add(H, ell(7.4, -3, 1.6, 0.9), '#f3835a'); }
    else if (p.mouth === 'grit') { f.add(H, box(7.4, -4.2, 2.8, 1.5, 0.6), '#7a2a2c'); f.add(H, box(7.4, -4.5, 2.2, 0.6), '#fff5df'); }
    else f.add(H, ell(7.4, -4, 1.3, 1.5), '#7a2a2c');
    // Fringe + flat cap
    f.add(H, smin(1, poly([[-11, -17], [-8, -11], [-5.6, -14.4], [-3.4, -11.6], [-0.6, -16], [4, -14.2], [7, -17.4], [12, -15.4], [13, -20], [-8, -22]], 0.8)), R.hair, { g: 'hair', r: 5 });
    f.add(H, smin(4, ell(-3.4, -22.4, 15, 7.4), ell(-8, -20.6, 9, 6)), R.cap, { r: 8, tex: (x, y, v) => v + (Math.abs(((x + y * 0.25 + 40) % 7) - 3.5) < 0.42 ? -0.16 : 0) });
    f.add(H, poly([[2, -19.6], [16.5, -18.4], [18.6, -15.8], [9, -16.8], [1.4, -17]], 1.1), R.cap, { tone: -0.12, r: 3 });
    f.add(H, ell(-4, -29.3, 1.9, 1.3), R.cap, { tone: 0.1 });
    f.add(H, ell(8.6, -21.5, 1.9, 1.9), R.gold, { spec: 1 });
    // Near arm + hammer
    if (!p.hamBack) hammer();
    if (p.cup) {
        const c = T.t(hd[0] + 2, hd[1] - 5);
        f.add(c, poly([[-5, -5], [5, -5], [3.4, 4], [-3.4, 4]], 1), R.cloth, { spec: 1 });
        f.add(c, ell(0, -5.3, 4.8, 1.4), R.coffee);
        for (const s of [-2, 1.6]) f.add(c, tube([[s, -8], [s + 1.4, -11 - p.scarf], [s, -14 - p.scarf]], 0.8, 0.5), '#ffffff', { fx: true });
    }
    limb(f, T, shR[0], shR[1], hd[0], hd[1], 9.5, 9.5, 5, 4, p.bend ?? 1, R.cloth, { g: 'armR' });
    if (p.palm) {
        const Q = T.t(hd[0], hd[1]).r(p.palm);
        for (const [a, l] of [[-34, 6.4], [-12, 7.6], [10, 7.4], [31, 6.2]]) { const q = (a * Math.PI) / 180; f.add(Q, cap(Math.cos(q) * 2, Math.sin(q) * 2, 1.7, Math.cos(q) * l, Math.sin(q) * l, 1.35), R.skin, { g: 'hand' }); }
        f.add(Q, cap(0, -2, 1.7, 2.4, -6, 1.4), R.skin, { g: 'hand' });
        f.add(Q, ell(0, 0, 4, 4.2), R.skin, { g: 'hand' });
    } else f.add(T, ell(hd[0], hd[1], 4.3, 4.1), R.skin);
    return f;
}
const heroPoses = () => {
    const idle = range(8, (t) => {
        const s = sin(t), c = sin(t + 0.12);
        return heroFig({ sy: 1 + s * 0.012, crouch: 0.8 - s * 0.8, head: -c * 1.6, hand: [17, -31 + c], off: [-12, -27 + c], ham: -54 + c * 3, scarf: sin(t + 0.3) * 2, eye: t === 0.5 ? 'shut' : 'open' });
    });
    const A = (o) => { const f = heroFig(o); o.fxf?.(f); return f; };
    const steel = ['#ffffff', '#ffdc55', '#f3835a'].reverse();
    const attack = [
        A({ crouch: 4, lean: -8, head: 4, hand: [-4, -42], off: [4, -32], ham: -150, hamBack: true, eye: 'fierce', mouth: 'grit', scarf: -2, fl: -11, fr: 7 }),
        A({ crouch: 5, lean: -16, head: 10, hand: [-10, -48], off: [10, -34], ham: -165, hamBack: true, eye: 'fierce', mouth: 'grit', scarf: -4, fl: -13, fr: 6, x: -3 }),
        A({ y: -7, lean: 2, head: 0, hand: [4, -56], off: [12, -36], ham: -100, eye: 'fierce', mouth: 'open', scarf: 4, fl: -13, fr: 9, flY: 1, frY: -3, x: 3 }),
        A({ y: -3, crouch: 1, lean: 14, head: -6, hand: [23, -42], off: [-12, -30], ham: -10, eye: 'fierce', mouth: 'open', scarf: 6, fl: -15, fr: 13, x: 8, fxf: (f) => swoosh(f, 79, 60, 46, -118, 12, 20, steel) }),
        A({ crouch: 6, lean: 24, head: -14, hand: [24, -31], off: [-16, -32], ham: 16, eye: 'fierce', mouth: 'open', scarf: 7, fl: -17, fr: 14, x: 10, fxf: (f) => { swoosh(f, 84, 66, 46, -46, 50, 15, steel); sparkle(f, 118, 92, 8); } }),
        A({ crouch: 7, lean: 24, head: -14, hand: [23, -29], off: [-15, -30], ham: 20, eye: 'fierce', mouth: 'grit', scarf: 3, fl: -17, fr: 14, x: 9, fxf: (f) => sparkle(f, 121, 88, 5) }),
        A({ crouch: 4, lean: 10, head: -5, hand: [20, -28], off: [-13, -29], ham: -20, eye: 'open', mouth: 'smile', scarf: -1, fl: -12, fr: 11, x: 5 }),
        A({ crouch: 2, lean: 1, head: 0, hand: [18, -32], off: [-12, -27], ham: -48, scarf: -2, x: 1 })
    ];
    const hit = [
        A({ x: -5, lean: -16, head: -14, hand: [15, -40], off: [-18, -38], ham: -70, eye: 'ouch', mouth: 'open', scarf: 5, crouch: 3, fl: -11, fr: 11, frY: -3 }),
        A({ x: -7, lean: -20, head: -10, hand: [15, -36], off: [-19, -34], ham: -62, eye: 'ouch', mouth: 'grit', scarf: 3, crouch: 5, fl: -13, fr: 9 }),
        A({ x: -4, lean: -9, head: -4, hand: [14, -34], off: [-15, -29], ham: -80, eye: 'ouch', mouth: 'grit', crouch: 4 }),
        A({ x: -1, lean: -2, hand: [16, -32], off: [-12, -27], ham: -58, eye: 'fierce', mouth: 'grit', crouch: 2 })
    ];
    const guard = [0, 1, 2, 3].map((i) => A({ crouch: [3, 5, 5, 3][i], lean: [2, 6, 6, 3][i], head: -4, hand: [[16, -36], [18, -38], [18, -38], [16, -36]][i], off: [10, -26], ham: [-88, -92, -92, -96][i], eye: 'fierce', mouth: 'grit', scarf: i, fl: -11, fr: 9,
        fxf: (f) => { if (i === 1 || i === 2) f.add(ABS().t(84, 58), inter(ring(ell(0, 0, 21, 38), i === 1 ? 2.2 : 1.2), box(14, 0, 14, 40)), i === 1 ? '#c9efff' : '#79c6ee', { fx: true }); } }));
    const cast = range(6, (t, i) => A({ crouch: [2, 1, 0, 0, 0, 1][i], lean: [0, -3, -6, -6, -4, -1][i], head: [0, -5, -13, -13, -8, -2][i], noHam: true, cup: true, hand: [[14, -34], [15, -42], [13, -47], [13, -47], [15, -42], [14, -34]][i], off: [-12, -28], eye: i > 0 && i < 5 ? 'happy' : 'open', scarf: i % 3,
        fxf: (f) => { if (i > 1) [[38, 78], [92, 66], [44, 44], [96, 88]].forEach(([x, y], k) => sparkle(f, x, y - i * 5, 2 + ((i + k) % 3), k % 2 ? '#a6e386' : '#fff5b0')); } }));
    const dead = [
        A({ x: -5, lean: -18, head: -12, hand: [16, -38], off: [-18, -36], ham: -60, eye: 'ouch', mouth: 'open', crouch: 4 }),
        A({ x: -3, crouch: 9, lean: -4, head: 12, hand: [15, -22], off: [-12, -20], ham: 20, eye: 'ouch', mouth: 'grit', fl: -11, fr: 11 }),
        A({ x: -2, crouch: 13, lean: 10, head: 16, hand: [18, -15], off: [4, -12], ham: -14, eye: 'shut', mouth: 'o', fl: -13, fr: 9 }),
        A({ x: -2, crouch: 14, lean: 18, head: 20, hand: [20, -14], off: [8, -8], ham: -26, eye: 'shut', mouth: 'o', fl: -14, fr: 8 })
    ];
    const cheer = range(6, (t, i) => A({ y: -[0, 4, 8, 7, 3, 0][i], crouch: [4, 0, 0, 0, 1, 4][i], hand: [[14, -40], [15, -52], [14, -57], [14, -57], [15, -52], [14, -40]][i], off: [[-13, -36], [-15, -48], [-15, -53], [-15, -52], [-15, -46], [-13, -36]][i], ham: -80, eye: 'happy', mouth: 'open', scarf: [0, -3, -5, 3, 5, 2][i], flY: i > 0 && i < 4 ? 2 : 0 }));
    return { idle, attack, hit, guard, dead, cast, cheer };
};
export function mascotFrames() {
    const W = 168, H = 136;
    const mk = (o) => heroFig({ noHam: true, ...o }, W, H, new M().t(92, 194).s(-2.3, 2.3));
    const idle = range(8, (t) => { const s = sin(t); return mk({ sy: 1 + s * 0.008, head: s * 1.6, hand: [24, -33 + s * 0.8], palm: -8 + s * 4, off: [-13, -32], bend: 1, scarf: s * 1.5, eye: t === 0.625 ? 'shut' : 'open' }); });
    const wave = range(8, (t, i) => mk({ head: -5, lean: -1, hand: [26 + sin(t * 2) * 1.2, -46], palm: -58 + sin(t * 2) * 20, off: [-13, -32], bend: -1, scarf: sin(t * 2), eye: 'happy', mouth: 'open', sy: 1 + Math.abs(sin(t)) * 0.012 }));
    return { idle, wave };
}

// ------------------------------------------------------------------ BEAR
const bearTex = (x, y, v) => v + (noise(x * 0.55, y * 0.28, 3) - 0.5) * 0.34;
function bear(p = {}) {
    p = { x: 0, y: 0, rot: 0, sx: 1, sy: 1, lean: 0, head: 0, hy: 0, near: [-24, -26], far: [14, -30], jaw: 0, eye: 'angry', glow: 0, feet: [-11, 13], nb: -1, ...p };
    const f = new Fig(FW, FH), m = base(p.x + 4, p.y, p.sx, p.sy, p.rot), T = m.t(0, -20).r(p.lean);
    const claw = (M0, x, y, a, tn = 0) => { for (const o of [-3.2, 0, 3.2]) f.add(M0.t(x, y).r(a), poly([[4, o - 1.5], [11, o + 1], [4, o + 1.5]], 0.5), R.cream, { tone: tn }); };
    const F = (M0, s, mat, o = {}) => f.add(M0, furry(s, 1.8, 0.5, 4), mat, { tex: bearTex, ...o });
    // far arm
    const a1 = [19, -30];
    let fp = [p.far[0] + 12, p.far[1] + 20];
    let j = ik(...a1, ...fp, 13, 13, 1);
    F(T, uni(cap(...a1, 8, ...j, 7.4), cap(...j, 7.4, ...fp, 6.8)), R.fur, { tone: -0.16 });
    claw(T, ...fp, Math.atan2(fp[1] - j[1], fp[0] - j[0]) * 57.3, -0.15);
    // legs
    for (const [x, tn] of [[p.feet[1], -0.12], [p.feet[0], 0]]) {
        F(m, smin(4, ell(x, -11, 9.5, 11), ell(x - 3, -4.4, 10, 5)), R.fur, { tone: tn });
        for (const o of [-10, -5.6, -1.2]) f.add(m, ell(x + o, -2.2, 1.7, 1.5), R.cream, { tone: tn });
    }
    F(T, smin(8, ell(1, -10, 25, 24), ell(0, -31, 19.5, 15)), R.fur, { r: 24 });
    // roasted-bean belly with a glowing seam
    const seam = (x, y) => Math.abs(x + 5 - Math.sin(y * 0.2 + 2.2) * 2.6);
    f.add(T, ell(-5, -10, 15, 17.5), R.tan, { r: 15, tex: (x, y, v) => { const s = seam(x, y); if (s < 1.1 + p.glow) return p.glow > 0.4 ? '#fff0a8' : '#ff8a24'; if (s < 2.3 + p.glow * 2) return '#a82b12'; return v - (s < 4.4 ? 0.22 : 0); } });
    // ember cracks on shoulders
    for (const pts of [[[12, -34], [16, -29], [14, -25], [19, -20]], [[17, -8], [21, -4], [19, 1]]]) f.add(T, tube(pts, 0.95, 0.5), p.glow > 0.4 ? '#ffc04a' : '#e25717');
    // head
    const H = T.t(-6, -44 + p.hy).r(p.head);
    for (const [x, tn] of [[13, -0.12], [-13, 0]]) { F(H, ell(x, -14, 7, 7), R.fur, { tone: tn }); f.add(H, ell(x - 0.5, -13, 3.8, 4), R.tan, { tone: tn - 0.1 }); }
    F(H, smin(5, ell(0, -3, 19, 16), ell(-3, 5, 15, 9)), R.fur, { r: 17 });
    f.add(H, tube([[-2, -18], [1, -13], [-1, -9]], 1.1, 0.5), p.glow > 0.4 ? '#ffc04a' : '#e25717');
    if (p.jaw > 0) { f.add(H, ell(-9, 9 + p.jaw * 0.5, 8, 3.5 + p.jaw), '#5c1410'); f.add(H, ell(-9, 11 + p.jaw, 4.6, 2.2), '#da513d'); }
    f.add(H, smin(3, ell(-9, 3.4, 10.5, 6.8), ell(-10, 6, 8, 5)), R.tan, { r: 8, tone: 0.06 });
    if (p.jaw > 0) for (const x of [-14, -4.6]) f.add(H, poly([[x - 1.6, 9], [x + 1.6, 9], [x, 14]], 0.4), R.cream);
    else f.add(H, tube([[-15, 7.6], [-10, 6.6], [-5, 8.2]], 0.7), '#43201a');
    f.add(H, smin(1, ell(-11.4, -1.6, 4, 2.7), ell(-11.4, 0.4, 2, 1.8)), R.bean, { spec: 1.4 });
    for (const x of [-13, 4]) {
        if (p.eye === 'ko') { f.add(H, uni(cap(x - 2, -9, 0.8, x + 2, -5, 0.8), cap(x + 2, -9, 0.8, x - 2, -5, 0.8)), '#23100f'); continue; }
        if (p.eye === 'ouch') { f.add(H, tube([[x - 2.4, -8], [x, -6.4], [x + 2.4, -8]], 0.9), '#23100f'); continue; }
        f.add(H, ell(x, -7, 2.9, 2.7), '#23100f');
        f.add(H, ell(x - 0.4, -6.8, 1.9, 1.7), p.glow > 0.4 ? '#fff0a8' : '#ffc04a');
        f.add(H, ell(x - 0.8, -6.8, 0.8, 1.3), '#5c1410');
        f.add(H, tube(x < 0 ? [[x - 3.4, -11.6], [x + 3, -8.8]] : [[x - 3, -8.8], [x + 3.6, -11.6]], 1.25), '#43201a');
    }
    // near arm
    const a2 = [-20, -25], np = [p.near[0], p.near[1] + 20];
    j = ik(...a2, ...np, 13, 13, p.nb);
    F(T, uni(cap(...a2, 8, ...j, 7.4), cap(...j, 7.4, ...np, 7)), R.fur);
    claw(T, ...np, Math.atan2(np[1] - j[1], np[0] - j[0]) * 57.3);
    p.fxf?.(f);
    return f;
}
const cl = ['#fff0a8', '#ff8a24', '#a82b12'].reverse();
const bearPoses = () => ({
    idle: range(8, (t) => { const s = sin(t); return bear({ sy: 1 + s * 0.018, sx: 1 - s * 0.01, hy: -s * 0.9, head: sin(t + 0.15) * 1.6, near: [-26, -23 + s * 1.4], far: [16, -24 + s], glow: Math.max(0, s) * 0.45, eye: 'angry' }); }),
    attack: [
        bear({ lean: 6, head: -4, near: [-20, -46], far: [16, -28], sy: 0.96, glow: 0.3 }),
        bear({ x: 4, lean: 12, head: -10, near: [-8, -74], far: [18, -34], jaw: 2, glow: 0.6, nb: 1 }),
        bear({ x: 5, lean: 14, head: -12, near: [-4, -78], far: [20, -36], jaw: 4, glow: 0.9, nb: 1 }),
        bear({ x: -4, lean: -6, head: 4, near: [-38, -52], far: [14, -30], jaw: 4, glow: 0.9, fxf: (f) => [0, 7, 14].forEach((o) => swoosh(f, 58 - o * 0.3, 62, 50 - o, -100, -186, 6, cl)) }),
        bear({ x: -8, lean: -16, head: 8, near: [-34, -10], far: [16, -34], jaw: 5, glow: 0.9, sy: 0.97, fxf: (f) => [0, 7, 14].forEach((o) => swoosh(f, 54 - o * 0.3, 62, 50 - o, -140, -232, 6, cl)) }),
        bear({ x: -8, lean: -14, head: 8, near: [-28, -8], far: [16, -32], jaw: 3, glow: 0.5 }),
        bear({ x: -4, lean: -7, head: 3, near: [-28, -16], far: [16, -28], glow: 0.3 }),
        bear({ x: -1, lean: -2, near: [-26, -22], far: [16, -25] })
    ],
    hit: [
        bear({ x: 6, lean: 13, head: 12, near: [-24, -44], far: [22, -40], eye: 'ouch', jaw: 4 }), bear({ x: 8, lean: 15, head: 8, near: [-22, -38], far: [22, -34], eye: 'ouch', jaw: 2 }),
        bear({ x: 4, lean: 7, head: 3, near: [-24, -28], far: [18, -28], eye: 'ouch' }), bear({ x: 1, lean: 2, near: [-26, -23], far: [16, -25] })
    ],
    guard: [0, 1, 2, 3].map((i) => bear({ lean: -5, sy: [0.97, 0.94, 0.94, 0.97][i], head: 6, hy: 3, near: [-20, -42], far: [-8, -46], glow: [0.2, 0.7, 0.9, 0.4][i] })),
    dead: [
        bear({ x: 6, lean: 13, head: 12, near: [-24, -44], far: [22, -40], eye: 'ko', jaw: 4 }), bear({ x: 6, sy: 0.92, lean: 6, head: 14, near: [-26, -20], far: [20, -20], eye: 'ko', jaw: 3 }),
        bear({ x: 4, sy: 0.72, sx: 1.08, lean: -4, head: -8, near: [-28, -8], far: [18, -10], eye: 'ko' }), bear({ x: 4, sy: 0.6, sx: 1.14, lean: -6, head: -12, near: [-30, -7], far: [18, -8], eye: 'ko' })
    ]
});

// ------------------------------------------------------------------ SLIME
function slime(p = {}) {
    p = { x: 0, y: 0, sx: 1, sy: 1, lean: 0, eye: 'sly', t: 0, leaf: 0, mouth: 1, ...p };
    const f = new Fig(FW, FH), m = base(p.x, p.y, p.sx, p.sy).mul(new M(1, 0, p.lean, 1, 0, 0));
    const wob = (k) => sin(p.t + k) * 1.2;
    f.add(m, inter(smin(9, ell(0, -24, 30, 25), ell(-21, -8, 17, 11 + wob(0)), ell(21, -8, 18, 11 + wob(0.4)), ell(0, -7, 34, 9)), box(0, -30, 60, 30)), R.matcha, {
        r: 27, spec: 1,
        tex: (x, y, v) => {
            // light collects low in the body, like translucent jelly
            const g = Math.max(0, 1 - Math.hypot((x - 9) / 27, (y + 12) / 14));
            let o = v * 0.86 + g * 0.55 + Math.max(0, Math.min(1, (y + 9) / 7)) * (x < -6 ? 0.42 : 0.2);
            if (noise(x * 0.3 + 9, y * 0.3, 8) > 0.8) o += 0.1;
            return Math.min(o, v > 1 ? 1.4 : 0.99);
        }
    });
    [[-18, -20, 2.4], [17, -30, 3], [23, -16, 1.8], [-8, -9, 2], [8, -40, 1.8], [12, -12, 2.6]].forEach(([x, y, r], i) => {
        const by = y - ((p.t * 6 + i * 2) % 5);
        f.add(m, ell(x, by, r), '#86d669'); f.add(m, ell(x - r * 0.3, by - r * 0.3, r * 0.45), '#effcc8');
    });
    // milk-foam cap with drips
    f.add(m, smin(4, ell(-1, -46, 21, 6.6), ell(-14, -42, 6.6, 7 + wob(0.2)), ell(12, -41, 7, 8.4 - wob(0.1)), ell(-2, -42, 6, 6)), R.cream, { r: 7, spec: 0.7 });
    f.add(m, ell(-11, -49, 1.2), R.cream, { tone: -0.3 }); f.add(m, ell(7, -47, 1.4), R.cream, { tone: -0.3 });
    // sprout
    const S = m.t(0, -51).r(p.leaf);
    f.add(S, tube([[0, 2], [0.6, -4], [0, -9]], 1.7, 1.3), R.leaf);
    const leaf = (M0, tn) => f.add(M0, inter(ell(9, 7.5, 13, 12.5), ell(9, -7.5, 13, 12.5)), R.leaf, { r: 5, tone: tn, tex: (x, y, v) => v + (Math.abs(y) < 0.6 ? 0.3 : Math.abs(((x - Math.abs(y) + 60) % 4) - 2) < 0.4 ? -0.15 : 0) });
    leaf(S.t(1, -9).r(-24 + p.leaf * 0.7), 0.04); leaf(S.t(-1, -9).r(204 + p.leaf * 0.5), -0.04);
    // face
    for (const x of [-16, 3]) {
        if (p.eye === 'ko') { f.add(m, uni(cap(x - 2.6, -28, 0.9, x + 2.6, -23, 0.9), cap(x + 2.6, -28, 0.9, x - 2.6, -23, 0.9)), '#0d2a2a'); continue; }
        if (p.eye === 'ouch') { f.add(m, tube(x < -5 ? [[x - 2.6, -28.5], [x + 2.2, -26], [x - 2.6, -23.5]] : [[x + 2.6, -28.5], [x - 2.2, -26], [x + 2.6, -23.5]], 0.95), '#0d2a2a'); continue; }
        const o = p.eye === 'shut' ? 0.8 : 4.6;
        f.add(m, ell(x, -26, 3.5, o), '#0d2a2a');
        if (o > 1) { f.add(m, ell(x - 1.1, -28, 1.4, 1.6), '#ffffff'); f.add(m, ell(x + 1, -23.8, 1.2, 0.9), '#4db35a'); }
        if (p.eye === 'mad') f.add(m, tube(x < -5 ? [[x - 4, -33], [x + 3.4, -29.6]] : [[x - 3.4, -29.6], [x + 4, -33]], 1.3), '#0d2a2a');
    }
    f.add(m, ell(-22, -20, 2.7, 1.5), '#f0a06e'); f.add(m, ell(9.4, -20, 2.7, 1.5), '#f0a06e');
    if (p.mouth === 1) f.add(m, tube([[-10, -19.6], [-6.6, -17.6], [-3, -19.8]], 0.9), '#0d2a2a');
    else if (p.mouth === 2) { f.add(m, ell(-6.6, -16, 6, 5), '#0d2a2a'); f.add(m, ell(-6.6, -13.4, 3.8, 2), '#f3835a'); f.add(m, poly([[-11, -19], [-8.4, -19], [-9.7, -16]], 0.3), '#ffffff'); }
    else f.add(m, ell(-6.6, -17.6, 2, 2.2), '#0d2a2a');
    p.fxf?.(f);
    return f;
}
const drops = (list) => (f) => list.forEach(([x, y, r]) => f.add(ABS(), ell(x, y, r), R.matcha, { spec: 1 }));
const slimePoses = () => ({
    idle: range(8, (t) => { const s = sin(t); return slime({ sy: 1 + s * 0.06, sx: 1 - s * 0.045, t, leaf: sin(t + 0.2) * 7, eye: t === 0.75 ? 'shut' : 'sly' }); }),
    attack: [
        slime({ sx: 1.12, sy: 0.82, eye: 'mad', leaf: 8 }), slime({ x: 4, sx: 1.2, sy: 0.68, eye: 'mad', leaf: 14 }),
        slime({ x: -4, y: -9, sx: 0.8, sy: 1.18, lean: 0.24, eye: 'mad', mouth: 2, leaf: 18 }),
        slime({ x: -16, y: -13, sx: 0.98, sy: 1, lean: 0.34, eye: 'mad', mouth: 2, leaf: 26, fxf: drops([[104, 92, 3], [112, 84, 2], [96, 98, 2]]) }),
        slime({ x: -18, sx: 1.24, sy: 0.72, eye: 'mad', mouth: 2, leaf: -16, fxf: drops([[6, 70, 3], [14, 58, 2.4], [4, 88, 2], [92, 78, 2.4]]) }),
        slime({ x: -14, sx: 1.14, sy: 0.84, eye: 'mad', leaf: -10, fxf: drops([[4, 82, 2.4], [12, 74, 1.8]]) }),
        slime({ x: -7, sx: 0.94, sy: 1.08, leaf: 8 }), slime({ x: -2, sx: 1.03, sy: 0.97, leaf: -4 })
    ],
    hit: [slime({ x: 7, lean: -0.24, sx: 0.88, sy: 1.08, eye: 'ouch', mouth: 2, leaf: -26 }), slime({ x: 9, lean: -0.16, sx: 1.1, sy: 0.86, eye: 'ouch', mouth: 3, leaf: 18 }), slime({ x: 4, sx: 0.95, sy: 1.06, eye: 'ouch', mouth: 3, leaf: -9 }), slime({ x: 1, sx: 1.03, sy: 0.97, leaf: 4 })],
    guard: [0, 1, 2, 3].map((i) => slime({ sx: [1.06, 1.1, 1.1, 1.05][i], sy: [0.92, 0.86, 0.87, 0.94][i], eye: 'mad', leaf: 3, t: i / 4, fxf: (f) => f.add(ABS().t(64, 74), ring(ell(0, 0, 44 + (i % 2), 36), i === 1 ? 1.8 : 0.9), i === 1 ? '#effcc8' : '#86d669', { fx: true }) })),
    dead: [slime({ x: 7, lean: -0.2, sy: 1.04, eye: 'ko', mouth: 2, leaf: -26 }), slime({ x: 6, sx: 1.16, sy: 0.72, eye: 'ko', mouth: 3, leaf: 30 }), slime({ x: 4, sx: 1.3, sy: 0.46, eye: 'ko', mouth: 3, leaf: 52 }), slime({ x: 4, sx: 1.36, sy: 0.36, eye: 'ko', mouth: 3, leaf: 66 })]
});

// ------------------------------------------------------------------ BUTTER GOLEM
function croissant(f, m, len, r, dir = 1, tn = 0) {
    for (let i = 4; i >= 0; i--) {
        const t = i / 4, a = t * 62 * dir, x = Math.sin((a * Math.PI) / 180) * len, y = (1 - Math.cos((a * Math.PI) / 180)) * len;
        f.add(m.t(x, y).r(a), ell(0, 0, r * 0.62 + 2.4, r * (1 - t * 0.5)), R.crust, { tone: tn + 0.03, spec: 0.5, tex: (X, Y, v) => v + (Math.abs(X) < 0.7 ? -0.12 : 0) + (noise(X, Y * 0.4, 5) - 0.5) * 0.14 });
    }
}
function golem(p = {}) {
    p = { x: 0, y: 0, sx: 1, sy: 1, lean: 0, head: 0, hy: 0, near: [-29, -24], far: [29, -26], eye: 1, glow: 0, melt: 0, ko: false, ...p };
    const f = new Fig(FW, FH), m = base(p.x, p.y, p.sx, p.sy), T = m.t(0, -18).r(p.lean);
    const loaf = (x, tn) => { f.add(m, box(x, -9, 9.6, 9.4, 4), R.crust, { r: 7, tone: tn }); f.add(m, ell(x - 2, -2.2, 12, 3.2), R.crust, { tone: tn - 0.06 }); };
    loaf(12, -0.1); loaf(-12, 0);
    const arm = (sx, sy, hx, hy, tn, dir) => {
        const [jx, jy] = ik(sx, sy, hx, hy, 14, 14, dir);
        for (let i = 0; i <= 4; i++) { const t = i / 4, x = t < 0.5 ? lerp(sx, jx, t * 2) : lerp(jx, hx, t * 2 - 1), y = t < 0.5 ? lerp(sy, jy, t * 2) : lerp(jy, hy, t * 2 - 1); f.add(T, ell(x, y, 7.4 + t * 2, 7.4 + t * 2), R.crust, { tone: tn, spec: 0.4, tex: (X, Y, v) => v + (noise(X * 0.9, Y * 0.5, 7) - 0.5) * 0.16 }); }
        f.add(T, smin(3, ell(hx, hy, 11, 10), ell(hx - 4, hy + 5, 6, 5), ell(hx + 4, hy + 5, 6, 5)), R.crust, { tone: tn + 0.04, r: 9, spec: 0.4 });
        for (const o of [-4, 0.6, 5]) f.add(T, cap(hx + o, hy + 3.4, 0.6, hx + o, hy + 8, 0.6), '#7d3413');
    };
    arm(22, -28, p.far[0], p.far[1] + 18, -0.14, -1);
    // butter-block torso
    f.add(T, box(0, -20, 25, 21, 5), R.butter, { r: 7, tex: (x, y, v) => { if (Math.abs(y + 6) < 0.7 || Math.abs(y + 7.2) < 0.5) return v - 0.2; return v + (y < -36 ? 0.12 : 0) + (noise(x * 0.14, y * 0.5, 2) > 0.72 ? 0.12 : 0); } });
    f.add(T, box(0, -20, 12, 10, 3), R.crust, { tone: -0.12, r: 4 });
    f.add(T, box(0, -20, 9.4, 7.4, 2), p.glow > 0.5 ? '#ff8a24' : '#a82b12');
    f.add(T, ell(0, -16.4, 7.4, 4 + p.glow * 2.4), p.glow > 0.5 ? '#ffc04a' : '#e25717');
    f.add(T, ell(0, -14.8, 4.4, 2.2 + p.glow * 2), '#fff0a8');
    for (const x of [-4.6, 0, 4.6]) f.add(T, box(x, -20, 0.9, 7.6), '#42190e');
    // melting butter over the shoulders
    f.add(T, smin(4, ell(0, -40, 25, 5.4), ell(-19, -35 + p.melt, 5.4, 8), ell(17, -36, 5, 6.6 + p.melt), ell(-7, -37, 4.4, 5.6), ell(6, -36 + p.melt * 0.5, 4.4, 5)), R.butter, { tone: 0.16, r: 6, spec: 1.2 });
    // head
    const H = T.t(-2, -42 + p.hy).r(p.head);
    croissant(f, H.t(11, -10).s(1, -1), 19, 8, 1, -0.06);
    croissant(f, H.t(-11, -10).s(-1, -1), 19, 8, 1, 0.02);
    f.add(H, smin(4, ell(0, -9, 17, 12.6), box(0, -3, 15, 6, 4)), R.crust, { r: 12, spec: 0.5, tex: (x, y, v) => v + (Math.abs(((x * 0.8 + y + 60) % 9) - 4.5) < 0.5 && y < -13 ? 0.24 : 0) });
    [[-8, -18], [-1, -19.4], [6, -18], [-4, -15.6], [3, -15.4], [10, -14.4]].forEach(([x, y]) => f.add(H, ell(x, y, 1.3, 0.9), '#fff5df'));
    f.add(H, box(-2, -6, 14, 4.4, 3), '#42190e');
    for (const x of [-9, 4.6]) {
        if (p.ko) f.add(H, uni(cap(x - 2, -8, 0.8, x + 2, -4, 0.8), cap(x + 2, -8, 0.8, x - 2, -4, 0.8)), '#b3591c');
        else { f.add(H, ell(x, -6, 3.6, p.eye * 2.6), '#e25717'); f.add(H, ell(x - 0.3, -6, 2.5, p.eye * 1.8), '#ffc04a'); f.add(H, ell(x - 0.6, -6.3, 1.2, p.eye), '#fffbc4'); }
    }
    arm(-22, -28, p.near[0], p.near[1] + 18, 0, 1);
    p.fxf?.(f);
    return f;
}
const crumbs = (l) => (f) => l.forEach(([x, y, r]) => f.add(ABS(), box(x, y, r, r, 1), R.crust));
const golemPoses = () => ({
    idle: range(8, (t) => { const s = sin(t); return golem({ sy: 1 + s * 0.012, hy: -s, head: sin(t + 0.2), near: [-31, -21 + s * 1.5], far: [31, -22 + s * 1.5], glow: 0.35 + s * 0.3, melt: s * 1.5, eye: t === 0.5 ? 0.35 : 1 }); }),
    attack: [
        golem({ lean: 4, near: [-28, -40], glow: 0.6 }), golem({ x: 4, lean: 10, near: [-14, -72], far: [30, -30], head: -4, glow: 0.9 }), golem({ x: 6, lean: 13, near: [-6, -78], far: [32, -34], head: -6, glow: 1 }),
        golem({ x: -5, lean: -6, near: [-39, -48], far: [28, -34], glow: 1, fxf: (f) => swoosh(f, 58, 62, 54, -96, -190, 18, ['#e39f26', '#ffe473', '#fffbc4']) }),
        golem({ x: -8, lean: -15, sy: 0.96, near: [-37, -15], far: [26, -36], head: 5, glow: 1, fxf: (f) => { swoosh(f, 56, 62, 54, -150, -232, 14, ['#e39f26', '#ffe473', '#fffbc4']); crumbs([[6, 72, 2.4], [16, 62, 2], [10, 84, 1.8], [30, 66, 1.8]])(f); } }),
        golem({ x: -8, lean: -14, near: [-36, -15], far: [27, -33], head: 4, glow: 0.7, fxf: crumbs([[4, 66, 1.8], [20, 56, 1.6]]) }), golem({ x: -4, lean: -6, near: [-33, -14], glow: 0.5 }), golem({ x: -1, lean: -1, near: [-31, -20] })
    ],
    hit: [golem({ x: 6, lean: 10, head: 10, near: [-26, -38], far: [34, -36], eye: 0.4, fxf: crumbs([[30, 40, 2.2], [24, 52, 1.8], [98, 30, 2]]) }), golem({ x: 8, lean: 11, head: 7, near: [-26, -32], far: [34, -30], eye: 0.4, fxf: crumbs([[22, 50, 2], [104, 40, 1.8]]) }), golem({ x: 4, lean: 5, head: 3, near: [-29, -25], eye: 0.6 }), golem({ x: 1, lean: 1 })],
    guard: [0, 1, 2, 3].map((i) => golem({ sy: [0.97, 0.95, 0.95, 0.98][i], near: [-14, -44], far: [12, -46], hy: 3, glow: [0.3, 0.9, 0.8, 0.5][i] })),
    dead: [golem({ x: 6, lean: 10, head: 10, near: [-26, -38], far: [34, -36], ko: true }), golem({ x: 5, sy: 0.86, lean: 5, head: 14, near: [-34, -10], far: [34, -12], ko: true, melt: 4, fxf: crumbs([[28, 30, 2.4], [100, 36, 2]]) }), golem({ x: 4, sy: 0.62, sx: 1.08, head: -10, near: [-36, -6], far: [36, -6], ko: true, melt: 8, fxf: crumbs([[18, 98, 2.6], [112, 97, 2.6]]) }), golem({ x: 4, sy: 0.48, sx: 1.14, head: -14, near: [-36, -5], far: [36, -5], ko: true, melt: 10, fxf: crumbs([[12, 99, 2.6], [116, 99, 2.6], [104, 99, 2]]) })]
});

// ------------------------------------------------------------------ CHASHU BOAR
function boar(p = {}) {
    p = { x: 0, y: 0, sx: 1, sy: 1, rot: 0, head: 0, hx: 0, hy: 0, legs: [0, 0, 0, 0], eye: 'mad', tail: 0, steam: 0, mouth: 0, ...p };
    const f = new Fig(FW, FH), m = base(p.x + 4, p.y, p.sx, p.sy), B = m.t(6, -30).r(p.rot);
    [[-10, 1, -0.16], [26, 3, -0.16], [-17, 0, 0], [19, 2, 0]].forEach(([x, k, tn]) => {
        const o = p.legs[k], [kx, ky] = ik(x + 6, -20, x + 6 + o, -5, 9, 9, k < 2 ? 1 : -1);
        f.add(m, uni(cap(x + 6, -20, 7, kx, ky, 5), cap(kx, ky, 5, x + 6 + o, -5, 3.8)), R.pork, { tone: tn - 0.05 });
        f.add(m, poly([[x + 2 + o, -5], [x + 10 + o, -5], [x + 11 + o, 0], [x + o, 0]], 0.6), R.bean, { tone: tn, spec: 0.7 });
    });
    f.add(B, tube([[31, -8], [37, -13 + p.tail], [41, -9 + p.tail], [38, -6 + p.tail]], 1.8, 1.2), R.pork);
    // rolled pork body, glazed and tied with twine
    f.add(B, smin(8, ell(4, -4, 31, 21), ell(-13, -7, 20, 20)), R.pork, { r: 21, spec: 1.3, tex: (x, y, v) => v - Math.max(0, y) * 0.012 + (noise(x * 0.13, y * 0.4, 6) > 0.66 ? -0.13 : 0) });
    const spiral = (x, y) => { const X = x - 17, Y = (y + 3) * 1.02, r = Math.hypot(X, Y), a = Math.atan2(Y, X) / 6.283; return Math.abs((((r / 5.4 - a) % 1) + 1) % 1 - 0.5); };
    f.add(B, ell(17, -3, 14.5, 15), R.fat, { r: 15, tex: (x, y, v) => (spiral(x, y) < 0.24 ? '#bd6240' : v) });
    for (const x of [-10, 1.5]) { f.add(B, tube([[x + 3, -24], [x - 1.4, -13], [x - 2, 0], [x + 2, 15.4]], 1.25), R.cream); f.add(B, ell(x - 1.6, -8, 2, 1.7), R.cream, { tone: 0.1 }); }
    // scallion mane
    [[-24, -20, -52], [-18, -24, -64], [-11, -26.4, -76], [-3, -27, -88], [5, -26, -100]].forEach(([x, y, a], i) => {
        const g = B.t(x, y).r(a + sin(p.steam + i * 0.2) * 5);
        f.add(g, poly([[-2, -3.6], [9, -3], [15 - i, 0], [9, 3], [-2, 3.6]], 0.8), R.leaf, { r: 3 }); f.add(g, box(-1, 0, 2.4, 3.8, 1), R.cream);
    });
    // head
    const H = B.t(-26 + p.hx, 0 + p.hy).r(p.head);
    f.add(H, poly([[9, -14], [15, -25], [4, -19]], 2), R.pork, { tone: -0.14 });
    f.add(H, smin(6, ell(0, -2, 17, 15.4), ell(-11, 4.4, 10, 8.4)), R.pork, { r: 14, tone: 0.05, spec: 0.7 });
    f.add(H, poly([[-3, -14], [0, -27], [8, -16]], 2), R.pork, { tone: 0.02 }); f.add(H, poly([[-0.6, -16], [1, -23], [4.6, -16.6]], 0.8), '#8a3a2d');
    if (p.mouth) { f.add(H, ell(-11, 11, 6, 2 + p.mouth), '#4a1a1c'); f.add(H, ell(-10, 12 + p.mouth * 0.5, 3.4, 1.6), '#da513d'); }
    f.add(H, ell(-19, 3.6, 5.6, 7.4), R.pork, { tone: 0.16 }); f.add(H, ell(-20.6, 1.4, 1.3, 2), '#4a1a1c'); f.add(H, ell(-20, 6, 1.3, 1.7), '#4a1a1c');
    f.add(H, poly([[-12, 9], [-6.4, 10], [-9, 2], [-13.4, -5], [-14.4, 3]], 0.9), R.cream, { spec: 1, r: 3 });
    f.add(H, poly([[-1, 9.6], [3.8, 9], [1.4, 1.4], [-2.6, -3], [-3, 4]], 0.8), R.cream, { tone: -0.1, r: 3 });
    for (const x of [-9.6, 3]) {
        if (p.eye === 'ko') { f.add(H, uni(cap(x - 2, -8, 0.8, x + 2, -4, 0.8), cap(x + 2, -8, 0.8, x - 2, -4, 0.8)), '#23100f'); continue; }
        if (p.eye === 'ouch') { f.add(H, tube([[x - 2.4, -7], [x, -5], [x + 2.4, -7]], 0.9), '#23100f'); continue; }
        f.add(H, ell(x, -5.4, 2.7, 2.6), '#23100f'); f.add(H, ell(x - 0.5, -5.3, 1.6, 1.4), '#ffdc55'); f.add(H, ell(x - 0.8, -5.2, 0.7, 1), '#23100f');
        f.add(H, tube(x < 0 ? [[x - 3.4, -9.6], [x + 3, -7]] : [[x - 3, -7], [x + 3.4, -9.8]], 1.2), '#4a1a1c');
    }
    // snort steam
    if (p.steam > 0) for (const [ox, oy, r] of [[-25, 6, 3], [-30, 4, 2.4], [-34, 7, 1.7]]) f.add(H.t(-p.steam * 5, -p.steam * 2), ell(ox, oy, r * (1 - p.steam * 0.4)), '#fff5df', { fx: true });
    p.fxf?.(f);
    return f;
}
const dust = (l) => (f) => l.forEach(([x, y, r]) => { f.add(ABS(), ell(x, y, r, r * 0.8), '#e4c59c', { fx: true }); f.add(ABS(), ell(x - 1, y - 1, r * 0.6, r * 0.45), '#fff5df', { fx: true }); });
const lines = (l) => (f) => l.forEach(([x, y, w]) => f.add(ABS(), box(x + w / 2, y, w / 2, 0.9), '#fff5df', { fx: true }));
const boarPoses = () => ({
    idle: range(8, (t, i) => { const s = sin(t); return boar({ sy: 1 + s * 0.016, hy: s * 1.2, head: sin(t + 0.15) * 2, tail: sin(t * 2) * 2.4, steam: i >= 4 ? (i - 3) / 5 : 0 }); }),
    attack: [
        boar({ x: 5, head: 10, hy: 4, legs: [2, 0, 3, 2], rot: 2, steam: 0.3 }), boar({ x: 10, head: 16, hy: 7, rot: 5, sx: 0.96, sy: 0.96, legs: [-6, 0, 4, 3], steam: 0.7 }), boar({ x: 12, head: 18, hy: 8, rot: 6, sx: 0.94, sy: 0.95, legs: [3, 0, 5, 4], fxf: dust([[104, 98, 5], [113, 94, 3.6]]) }),
        boar({ x: -6, y: -3, head: 14, hy: 5, sx: 1.08, sy: 0.95, legs: [-9, -6, 9, 7], mouth: 2, fxf: (f) => { lines([[96, 48, 30], [102, 62, 24], [92, 76, 32]])(f); dust([[112, 96, 6]])(f); } }),
        boar({ x: -14, y: -4, head: -14, hy: -5, hx: -3, sx: 1.08, sy: 0.97, rot: 4, legs: [-10, -7, 8, 9], mouth: 3, fxf: (f) => { lines([[92, 52, 34], [98, 68, 28]])(f); sparkle(f, 9, 48, 8); } }),
        boar({ x: -13, y: -1, head: -18, hy: -6, hx: -2, rot: 4, legs: [-7, -4, 5, 6], mouth: 2, fxf: (f) => { sparkle(f, 7, 44, 5); dust([[108, 98, 4]])(f); } }), boar({ x: -7, head: -6, hy: -2, legs: [-3, 0, 3, 2] }), boar({ x: -2, head: -1 })
    ],
    hit: [boar({ x: 7, rot: 7, head: -16, hy: -5, eye: 'ouch', mouth: 3, legs: [-5, -3, 3, 4], tail: 6 }), boar({ x: 9, rot: 5, head: -10, hy: -3, eye: 'ouch', mouth: 2, tail: -4 }), boar({ x: 5, rot: 2, head: -4, eye: 'ouch', tail: 3 }), boar({ x: 1 })],
    guard: [0, 1, 2, 3].map((i) => boar({ x: 3, sy: [0.95, 0.92, 0.92, 0.96][i], head: 14, hy: 7, hx: 3, legs: [-2, 0, 2, 2], steam: i / 5 })),
    dead: [boar({ x: 7, rot: 7, head: -16, hy: -5, eye: 'ko', mouth: 3 }), boar({ x: 6, y: 1, sy: 0.84, rot: 3, head: 10, hy: 4, eye: 'ko', mouth: 2, legs: [-7, -5, 7, 6] }), boar({ x: 4, y: 2, sy: 0.68, sx: 1.06, head: 16, hy: 9, eye: 'ko', legs: [-11, -9, 11, 9] }), boar({ x: 4, y: 2, sy: 0.6, sx: 1.1, head: 18, hy: 12, eye: 'ko', legs: [-12, -10, 12, 10] })]
});

// ------------------------------------------------------------------ NORI KRAKEN
function kraken(p = {}) {
    p = { x: 0, y: 0, sx: 1, sy: 1, lean: 0, t: 0, amp: 1, eye: 'mad', mouth: 1, whip: null, whip2: null, bowl: 0, by: 0, curl: 0, ...p };
    const f = new Fig(FW, FH), m = base(p.x, p.y, p.sx, p.sy), T = m.t(0, -34).r(p.lean);
    const tentacle = (x0, y0, x1, y1, k, tn, r = 5.6, space = m) => {
        const pts = Array.from({ length: 11 }, (_, i) => { const t = i / 10, w = sin(t * 0.9 - p.t + k) * 5 * t * p.amp; return [lerp(x0, x1, t) + w * 0.6, lerp(y0, y1, Math.pow(t, 0.75)) + w * 0.25 - Math.max(0, t - 0.75) * 16 * (1 + p.curl)]; });
        f.add(space, tube(pts, r, 1.9), R.tent, { tone: tn, spec: 0.5, tex: (x, y, v) => v + (noise(x * 0.5, y * 0.5, 11) > 0.74 ? -0.14 : 0) });
        for (let i = 3; i < 10; i += 2) f.add(space, ell(pts[i][0] + 0.6, pts[i][1] + 1.6, 1.9 - i * 0.1, 1.5 - i * 0.07), R.sucker, { tone: tn });
    };
    const whipT = (w, tn) => {
        f.add(ABS(), tube(w, 6, 2.2), R.tent, { tone: tn, spec: 0.5 });
        for (let i = 1; i < w.length; i++) f.add(ABS(), ell((w[i][0] + w[i - 1][0]) / 2, (w[i][1] + w[i - 1][1]) / 2 + 1.6, 2, 1.6), R.sucker);
    };
    tentacle(10, -22, 25, -3, 0.5, -0.18); tentacle(-6, -22, -14, -4, 0.1, -0.18);
    if (p.whip2) whipT(p.whip2, -0.1); else tentacle(16, -26, 41, -6, 0.75, -0.08);
    // head
    f.add(T, smin(8, ell(3, -18, 25, 23), ell(0, 2, 20, 13)), R.tent, { r: 23, spec: 1, tex: (x, y, v) => v + (noise(x * 0.24, y * 0.24, 9) > 0.74 ? -0.14 : 0) });
    // nori hood with toasted edge
    const hood = inter(smin(6, ell(4, -20, 26.4, 23.6), ell(20, -4, 11, 14)), cut(box(4, -20, 34, 40), ell(-10, 6, 22, 21)));
    f.add(T, hood, R.nori, { r: 16, tex: (x, y, v) => { const n = noise(x * 0.8, y * 0.8, 21); return v + (n > 0.72 ? 0.2 : n < 0.24 ? -0.16 : 0) + (Math.abs(((x + 70) % 9) - 4.5) < 0.45 ? -0.12 : 0); } });
    f.add(T, tube([[-20, -20], [-12, -15.4], [-2, -15], [7, -10], [11.4, 0], [10.6, 9]], 1.25), '#c0904a');
    // ramen-bowl hat with naruto and noodles
    const B = T.t(4, -39 + p.by).r(8 + p.bowl);
    f.add(B, tube([[-9, -3], [-12, 3], [-10.6, 9]], 1.3), R.broth); f.add(B, tube([[5, -3], [8, 4], [7, 8]], 1.3), R.broth); f.add(B, tube([[-3, -3], [-5, 5]], 1.3), R.broth);
    f.add(B, ell(-6.6, -4, 4.4, 4), R.cloth); f.add(B, tube([[-8, -4], [-6.6, -5.6], [-5, -4.2], [-6.4, -3]], 0.75), '#e8708a');
    f.add(B, poly([[-13.6, -5], [13.6, -5], [9.6, -15], [-9.6, -15]], 2), R.red, { r: 8, spec: 1.2, tex: (x, y, v) => (y > -8 && y < -6.4 ? '#ffdc55' : v) });
    f.add(B, box(0, -18, 6, 1.6, 0.8), R.red); f.add(B, box(0, -4, 15.4, 1.8, 1), R.red, { tone: 0.24 });
    // eyes
    for (const x of [-15, -0.6]) {
        if (p.eye === 'ko') { f.add(T, uni(cap(x - 2.6, -7, 1, x + 2.6, -1, 1), cap(x + 2.6, -7, 1, x - 2.6, -1, 1)), '#1a1838'); continue; }
        if (p.eye === 'ouch') { f.add(T, tube([[x - 3, -5], [x, -2.6], [x + 3, -5]], 1.1), '#1a1838'); continue; }
        const h = p.eye === 'shut' ? 0.9 : 4.7;
        f.add(T, ell(x, -4, 4.7, h), '#1a1838');
        if (h > 1) { f.add(T, ell(x - 0.2, -3.8, 3.5, 3.5), '#f5b91f'); f.add(T, ell(x - 0.9, -4.4, 2.2, 2), '#fff5b0'); f.add(T, box(x - 0.7, -3.8, 1.9, 0.9, 0.5), '#1a1838'); }
        f.add(T, tube(x < -5 ? [[x - 5, -11], [x + 4, -7.4]] : [[x - 4, -7.4], [x + 5, -11]], 1.5), '#1a1838');
    }
    if (p.mouth === 2) { f.add(T, ell(-9, 6, 4.6, 4.6), '#1a1838'); f.add(T, ell(-9, 6.6, 2.4, 2.6), '#5d3b6b'); } else f.add(T, tube([[-12, 6], [-9, 4.6], [-5.6, 6]], 0.9), '#1a1838');
    // front tentacles
    tentacle(8, -20, 12, 0, 0.3, 0); tentacle(-12, -20, -25, -1, 0.6, 0.03);
    if (p.whip) whipT(p.whip, 0.04); else tentacle(-15, -24, -42, -7, 0.9, 0.06);
    p.fxf?.(f);
    return f;
}
const ink = (l) => (f) => l.forEach(([x, y, r]) => { f.add(ABS(), ell(x, y, r), '#2e2c5e', { fx: true }); f.add(ABS(), ell(x - r * 0.3, y - r * 0.3, r * 0.4), '#90a0d8', { fx: true }); });
const krakenPoses = () => ({
    idle: range(8, (t) => { const s = sin(t); return kraken({ t, sy: 1 + s * 0.02, by: -Math.max(0, s) * 1.4, bowl: sin(t + 0.2) * 1.6, eye: t === 0.625 ? 'shut' : 'mad' }); }),
    attack: [
        kraken({ x: 2, lean: 4, t: 0.1, whip: [[52, 74], [38, 66], [32, 54], [36, 44]] }), kraken({ x: 5, lean: 9, t: 0.2, whip: [[54, 72], [44, 54], [48, 36], [60, 24]], sy: 0.97 }), kraken({ x: 6, lean: 11, t: 0.25, whip: [[54, 72], [46, 48], [56, 26], [74, 14], [84, 15]], sy: 0.96, mouth: 2 }),
        kraken({ x: -4, lean: -5, t: 0.35, whip: [[48, 74], [30, 54], [18, 38], [10, 24]], mouth: 2, fxf: (f) => swoosh(f, 52, 66, 52, -78, -160, 16, ['#47498a', '#90a0d8', '#ffffff']) }),
        kraken({ x: -7, lean: -11, t: 0.45, whip: [[46, 78], [30, 78], [16, 84], [5, 94]], mouth: 2, by: -3, fxf: (f) => { swoosh(f, 50, 66, 52, -130, -214, 13, ['#47498a', '#90a0d8', '#ffffff']); ink([[10, 74, 3], [20, 66, 2]])(f); } }),
        kraken({ x: -7, lean: -9, t: 0.5, whip: [[46, 78], [31, 80], [18, 88], [7, 95]], mouth: 2 }), kraken({ x: -3, lean: -4, t: 0.7 }), kraken({ x: -1, lean: -1, t: 0.85 })
    ],
    hit: [kraken({ x: 7, lean: 13, eye: 'ouch', mouth: 2, by: -6, bowl: 12, amp: 1.8, t: 0.2 }), kraken({ x: 9, lean: 12, eye: 'ouch', mouth: 2, by: -4, bowl: 8, amp: 1.6, t: 0.4 }), kraken({ x: 4, lean: 5, eye: 'ouch', t: 0.6 }), kraken({ x: 1, lean: 1, t: 0.8 })],
    guard: [0, 1, 2, 3].map((i) => kraken({ sy: [0.97, 0.94, 0.94, 0.97][i], lean: -3, t: i / 8, whip: [[50, 78], [34, 74], [30, 58], [44, 52], [56, 58]], whip2: [[82, 76], [96, 68], [92, 52], [80, 54]] })),
    dead: [kraken({ x: 7, lean: 13, eye: 'ko', mouth: 2, by: -7, bowl: 14, amp: 1.8 }), kraken({ x: 5, sy: 0.82, lean: 8, eye: 'ko', mouth: 2, by: -3, bowl: 22, amp: 0.6 }), kraken({ x: 4, sy: 0.6, sx: 1.1, lean: 3, eye: 'ko', bowl: 30, by: 3, amp: 0.4, curl: -1 }), kraken({ x: 4, sy: 0.48, sx: 1.16, eye: 'ko', bowl: 38, by: 6, amp: 0.3, curl: -1 })]
});

export const UNITS = {
    hero_barista: heroPoses, enemy_bean_grizzly: bearPoses, enemy_leaf_slime: slimePoses,
    enemy_butter_golem: golemPoses, enemy_chashu_boar: boarPoses, enemy_nori_kraken: krakenPoses
};
