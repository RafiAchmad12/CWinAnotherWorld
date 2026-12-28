import { Fig, M, ell, cap, box, poly, tube, uni, smin, cut, inter, noise, ring, lerp } from './core.mjs';
import { R } from './ramps.mjs';
const sin = (t) => Math.sin(t * Math.PI * 2);
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i / n, i));
const O = (x = 24, y = 24) => new M().t(x, y);
const S = 48;
const fig = (s = S) => new Fig(s, s);
const star4 = (f, x, y, s, c = '#ffffff') => { if (s > 0.6) f.add(new M().t(x, y), poly([[0, -s], [s * 0.24, -s * 0.24], [s, 0], [s * 0.24, s * 0.24], [0, s], [-s * 0.24, s * 0.24], [-s, 0], [-s * 0.24, -s * 0.24]]), c, { fx: true }); };
const twinkle = (t, at) => Math.max(0, 1 - Math.abs(((t - at + 1.5) % 1) - 0.5) * 5);
function steam(f, t, xs, top, col = '#ffffff') {
    xs.forEach((x, i) => {
        const p = (t + i * 0.37) % 1, y = top - p * 8, r = 1.5 * (1 - p * 0.75);
        if (r > 0.45) f.add(new M(), tube([[x + sin(p) * 1.4, y], [x + sin(p + 0.3) * 1.8, y - 3], [x + sin(p + 0.6) * 1.4, y - 6]], r, r * 0.5), col, { fx: true });
    });
}
const bean = (f, m, r, mat = R.bean, tn = 0) => { f.add(m, ell(0, 0, r * 0.76, r), mat, { spec: 1, tone: tn }); f.add(m, tube([[r * 0.1, -r * 0.8], [-r * 0.16, -r * 0.2], [r * 0.18, r * 0.25], [0, r * 0.8]], Math.max(0.55, r * 0.09)), mat[1] === R.gold[1] ? '#a35a13' : '#170a0c'); };

// ---------------- MENU (animated, 8 frames) ----------------
export const MENU = {
    menu_americano: (t) => {
        const f = fig(), m = O(24, 27);
        f.add(m, cap(5, -15, 1.5, 9, -25, 1.5), R.green, { spec: 1 });
        f.add(m, poly([[-12, -11], [12, -11], [9, 17], [-9, 17]], 1.6), R.glass, { r: 8 });
        f.add(m, poly([[-10.4, -6], [10.4, -6], [8, 15.6], [-8, 15.6]], 1), R.coffee, { r: 9, tex: (x, y, v) => v + (y < -2 ? 0.26 : y > 8 ? -0.14 : 0) });
        [[-4.6, -3, 12], [4.6, 0.6, -16], [-2.6, 6.6, -8]].forEach(([x, y, a], i) => f.add(m.t(x, y + sin(t + i / 3) * 0.9).r(a + sin(t + i / 3) * 5), box(0, 0, 3.4, 3.2, 1), R.blue, { tone: 0.24, r: 3 }));
        f.add(m, box(-0.5, 9.8, 8, 3.6, 0.6), R.cream, { tone: 0.05, r: 2 });
        bean(f, m.t(-0.5, 9.8).r(24), 2.7);
        f.add(m, box(0, -11.6, 13.4, 2.3, 1.2), R.cloth, { r: 3, spec: 1 });
        f.add(m, tube([[-8.4, -4], [-7, 8]], 0.9, 0.6), '#ecf8f8');
        [[-11.4, 2], [10.6, 5]].forEach(([x, y], i) => f.add(m, ell(x, y + ((t + i * 0.5) % 1) * 7, 0.9, 1.3), '#ecf8f8'));
        star4(f, 34, 12, 5 * twinkle(t, 0.3)); return f;
    },
    menu_matcha: (t) => {
        const f = fig(), m = O(22, 29);
        f.add(m, ell(0, 14, 18, 3.6), R.cloth, { tone: -0.1 }); f.add(m, ell(0, 13, 12, 2), '#c4bac4');
        f.add(m, ring(ell(15.4, 0.5, 5.4, 6), 1.9), R.cloth, { r: 3 });
        f.add(m, smin(3, poly([[-14, -9], [14, -9], [11.4, 6], [-11.4, 6]], 1.4), ell(0, 6, 11, 7)), R.cloth, { r: 11, spec: 0.8 });
        f.add(m, ell(0, -9.4, 14.8, 4.6), R.cloth, { tone: 0.2 }); f.add(m, ell(0, -9, 12.8, 3.5), R.matcha, { tone: 0.08, r: 20 });
        const w = 1 + sin(t) * 0.05;
        f.add(m, uni(ell(-2.4 * w, -9.8, 2.6, 1.4), ell(2.4 * w, -9.8, 2.6, 1.4), poly([[-4.6, -9.4], [4.6, -9.4], [0, -6.4]], 0.4)), '#effcc8');
        const L = m.t(-1, 2).r(-28); f.add(L, inter(ell(0, 4, 8, 7), ell(0, -4, 8, 7)), R.leaf, { r: 3 }); f.add(L, box(0, 0, 5.4, 0.45), '#1c5a2c');
        steam(f, t, [16, 22, 28], 15); return f;
    },
    menu_croissant: (t) => {
        const f = fig(), m = O(24, 27);
        f.add(m, ell(0, 11, 20, 4.6), R.blue, { tone: 0.1 }); f.add(m, ell(0, 10, 15.6, 2.8), '#c9efff');
        [[-15.4, 5.6, 40, 5, 4.4], [15.4, 5.6, -40, 5, 4.4], [-11, -0.6, 28, 6.4, 7.6], [11, -0.6, -28, 6.4, 7.6], [-5.6, -4, 13, 7, 9.8], [5.6, -4, -13, 7, 9.8], [0, -5, 0, 7, 11.4]].forEach(([x, y, a, rx, ry]) => f.add(m.t(x, y).r(a), ell(0, 0, rx, ry), R.crust, { spec: 0.8, r: Math.min(rx, ry), tex: (X, Y, v) => v + 0.05 + (Math.abs(((Y + X * 0.4 + 40) % 5) - 2.5) < 0.5 ? -0.14 : 0) }));
        [[-3, -11], [3, -9], [-8, -8], [8, -6], [0, -6]].forEach(([x, y]) => f.add(m, ell(x, y, 0.9, 0.7), '#fffbc4'));
        star4(f, 31, 13, 5.4 * twinkle(t, 0.4)); star4(f, 14, 18, 3.4 * twinkle(t, 0.7)); steam(f, t, [20, 28], 12); return f;
    },
    menu_tonkotsu: (t) => bowl(t, R.red, R.broth, true),
    menu_shoyu: (t) => bowl(t, R.blue, R.coffee, false)
};
function bowl(t, mat, soup, pork) {
    const f = fig(), m = O(24, 28);
    f.add(m, box(0, 15, 7.4, 2.4, 1), mat, { tone: -0.2 });
    f.add(m, inter(ell(0, -4, 19.6, 19), box(0, 8, 24, 11.6)), mat, { r: 15, spec: 1.1, tex: (x, y, v) => (y > -0.4 && y < 1.4 && Math.abs(((x + 44) % 6) - 3) < 1.9 ? '#ffdc55' : v) });
    f.add(m, ell(0, -4, 20, 5.8), mat, { tone: 0.25 }); f.add(m, ell(0, -3.6, 17.6, 4.3), soup, { tone: pork ? 0.1 : 0.22, r: 20 });
    f.add(m, poly([[8, -5], [6.6, -19], [15, -18], [15, -4.6]], 0.7), R.nori, { r: 3, tex: (x, y, v) => v + (noise(x, y, 3) > 0.62 ? 0.2 : 0) });
    for (let i = 0; i < 4; i++) f.add(m, tube(Array.from({ length: 7 }, (_, k) => [-5 + k * 2.2, -2.6 + i * 0.9 - 3 + Math.sin(k * 1.5 + i + sin(t) * 0.5) * 1.1]), 0.8), R.gold, { tone: 0.24 });
    if (pork) for (const [x, y] of [[-10, -7], [-4.6, -9]]) { f.add(m, ell(x, y, 6, 4.8), R.pork, { r: 6 }); f.add(m, ring(ell(x, y, 3.4, 2.5), 0.7), '#ffe0bd'); f.add(m, ell(x, y, 1.1, 0.8), '#ffe0bd'); }
    else { f.add(m, ell(-10, -7.4, 5, 4.4), R.cloth); f.add(m, tube([[-11.8, -7.4], [-10, -9.2], [-8.2, -7.6], [-9.8, -6.2]], 0.8), '#e8708a'); f.add(m, ell(-3.4, -9, 4.2, 3.6), R.pork); }
    f.add(m, ell(2.6, -8, 5.4, 4.6), R.cloth, { spec: 0.5 }); f.add(m, ell(2.8, -7.8, 3.1, 2.7), R.ember, { tone: 0.12, spec: 1 });
    [[-1, -3], [6, -3.4], [-6, -3.2], [10, -4]].forEach(([x, y], i) => { f.add(m, ell(x, y + sin(t + i * 0.25) * 0.5, 1.5, 1.1), '#5fab38'); });
    steam(f, t, [15, 22, 30], 14); return f;
}

// ---------------- DROPS ----------------
export const DROPS = {
    drop_dark_roast: (t) => { const f = fig(), m = O(24, 27); [[-9, 6, 28], [9, 6, -34], [0, -5, 8]].forEach(([x, y, a], i) => bean(f, m.t(x, y + (i === 2 ? sin(t) : 0)).r(a), 11, R.bean, 0.1)); star4(f, 31, 11, 5 * twinkle(t, 0.4), '#ffdc55'); return f; },
    drop_matcha_powder: (t) => { const f = fig(), m = O(24, 28); f.add(m, inter(ell(0, 0, 18, 13), box(0, 9, 22, 9)), R.wood, { r: 9 }); f.add(m, smin(5, ell(0, -1, 15.4, 7), ell(0, -8, 7, 7)), R.matcha, { r: 9, tex: (x, y, v) => v + (noise(x, y, 5) - 0.5) * 0.34 }); f.add(m, ell(0, 1.4, 18.4, 3), R.wood, { tone: 0.16 }); star4(f, 13, 14, 4 * twinkle(t, 0.2), '#d3f5a0'); star4(f, 33, 17, 4 * twinkle(t, 0.65), '#d3f5a0'); return f; },
    drop_golden_dough: (t) => { const f = fig(), m = O(24, 27); f.add(m, ell(0, 11, 19, 4), R.cloth); f.add(m, box(0, 1, 15, 9, 2.4), R.butter, { r: 6, spec: 1 }); f.add(m, poly([[-14.6, -7], [-9, -13], [17, -13], [14.6, -7]], 0.8), R.butter, { tone: 0.26 }); f.add(m.t(-3, -10).r(-8), box(0, 0, 5, 1.6, 0.6), '#fffbc4'); star4(f, 34, 12, 5 * twinkle(t, 0.5)); return f; },
    drop_chashu_slice: (t) => { const f = fig(), m = O(24, 25); f.add(m.t(2, 3), ell(0, 0, 17, 15), R.pork, { tone: -0.22 }); const sp = (x, y) => { const r = Math.hypot(x, y * 1.12), a = Math.atan2(y, x) / 6.283; return Math.abs((((r / 6.2 - a) % 1) + 1) % 1 - 0.5); }; f.add(m, ell(0, 0, 17, 15), R.pork, { r: 9, spec: 0.8, tex: (x, y, v) => (Math.hypot(x, y * 1.12) < 14.6 && sp(x, y) < 0.17 ? '#ffe0bd' : v + 0.06) }); steam(f, t, [18, 27], 11); return f; },
    drop_shoyu_kelp: (t) => { const f = fig(), m = O(24, 27); f.add(m, box(0, -17, 4.4, 3, 1), R.red); f.add(m, smin(4, box(0, -10, 4, 6, 2), box(0, 5, 11.4, 11, 4.4)), R.glass, { r: 10, spec: 1.2 }); f.add(m, box(0, 7, 9.4, 8, 3.4), R.coffee, { r: 8, tex: (x, y, v) => v + (y < 1 + Math.sin(x * 0.6 + t * 6.28) ? 0.3 : 0) }); f.add(m, box(0, 7, 8, 4.6, 1), R.cream, { r: 2 }); f.add(m, tube([[-4, 9], [-2, 5], [1, 8], [4, 5]], 1.1), '#2a7257'); star4(f, 34, 15, 4.6 * twinkle(t, 0.3)); return f; }
};

// ---------------- CARD ICONS (animated, 8 frames) ----------------
export const CARDS = {
    card_portafilter: (t) => {
        const f = fig(), m = O(22, 26).r(-45 + sin(t) * 3);
        f.add(m, cap(-20, 0, 3.1, 4, 0, 2.6), R.wood, { spec: 0.6 }); f.add(m, box(-20.4, 0, 2.4, 3.8, 1.2), R.gold, { spec: 1 });
        f.add(m, box(-8, 0, 1.2, 3.2, 0.5), R.gold);
        f.add(m, box(11, 0, 6.4, 13.4, 2.4), R.steel, { spec: 1.2, r: 6 }); f.add(m, box(11, -11.6, 8, 3.6, 1.6), R.steel, { spec: 1 }); f.add(m, box(11, 11.6, 8, 3.6, 1.6), R.steel, { spec: 1 }); f.add(m, box(11, 0, 6.8, 2, 0.8), R.gold);
        star4(f, 38, 10, 7 * twinkle(t, 0.35)); return f;
    },
    card_steam: (t) => {
        const f = fig(), m = O(24, 24);
        f.add(m, cap(-19, 16, 2.6, -10, 7, 2), R.steel, { spec: 1 }); f.add(m, cap(-19, 16, 3.6, -16, 13, 3.4), R.coffee);
        const puff = (x, y, r, k) => ell(x + sin(t + k) * 1.1, y + sin(t + k + 0.25) * 0.9, r + sin(t + k) * 0.5);
        f.add(m, smin(3, puff(-4, 3, 5.4, 0), puff(3, -3, 8, 0.2), puff(12, 2, 6.6, 0.5), puff(9, -11, 7, 0.7), puff(-2, -9, 5, 0.35)), R.glass, { r: 8, tone: 0.12, spec: 0.4 });
        f.add(m, tube([[1, 1], [4, -2.6], [8, -0.6], [7, 3]], 0.9), '#7da3bd'); f.add(m, tube([[7, -11], [10, -13], [13, -10.6]], 0.9), '#7da3bd');
        [[18, 12, 0], [6, 14, 0.4], [20, -16, 0.7]].forEach(([x, y, k]) => f.add(m, ell(x, y - ((t + k) % 1) * 5, 1.5), R.blue, { tone: 0.2 })); return f;
    },
    card_tray: (t) => {
        const f = fig(), m = O(24, 24).r(-14 + sin(t) * 2);
        f.add(m.t(1.4, 2.6), ell(0, 0, 19.6, 17.4), R.steel, { tone: -0.34 }); f.add(m, ell(0, 0, 19.6, 17.4), R.steel, { r: 5 });
        f.add(m, ell(0, 0, 14.6, 12.6), R.steel, { tone: -0.08, r: 30, tex: (x, y, v) => { const b = (x + y * 0.8 + 70 - t * 74) % 74; return b > 0 && b < 7 ? '#ffffff' : b > 9 && b < 12 ? '#cfdde7' : v - (x + y) * 0.007; } });
        f.add(m, poly([[-6, -7.6], [6, -7.6], [6, 0], [0, 8], [-6, 0]], 1), R.blue, { r: 4 }); f.add(m, box(0, -2, 1, 4.4), '#ffffff'); f.add(m, box(0, -2.6, 3.4, 1), '#ffffff'); return f;
    },
    card_apron: (t) => {
        const f = fig(), m = O(24, 24), s = sin(t) * 1.2;
        f.add(m, ring(ell(0, -13, 6.6, 7), 1.1), R.cream); f.add(m, tube([[-11, 0], [-17, 3 + s], [-20, 9 + s]], 1.5, 1), R.cream); f.add(m, tube([[11, 0], [17, 3 - s], [20, 9 - s]], 1.5, 1), R.cream);
        f.add(m, smin(2, box(0, -7, 7.6, 7, 2), poly([[-12, -1], [12, -1], [13 + s, 17], [-13 + s, 17]], 1.6)), R.green, { r: 10 });
        f.add(m, box(0, 7.4, 7.4, 5, 1.2), R.green, { tone: -0.18, r: 2 }); f.add(m, box(0, 3.2, 7.4, 0.8), R.green, { tone: 0.34 }); bean(f, m.t(0, -7).r(18), 4, R.gold); return f;
    },
    card_doubleshot: (t) => {
        const f = fig(), g = (x, y, tn) => { const m = O(x, y); f.add(m, poly([[-8, -8], [8, -8], [6, 9], [-6, 9]], 1.2), R.glass, { r: 7, tone: tn }); f.add(m, poly([[-6, -3], [6, -3], [4.8, 7.6], [-4.8, 7.6]], 0.8), R.coffee, { r: 7, tone: tn }); f.add(m, box(0, -3.6, 6.2, 1.5, 0.6), R.gold, { tone: 0.15 }); f.add(m, tube([[-5.4, -5], [-4.4, 4]], 0.7), '#ffffff'); };
        g(15, 32, 0); g(33, 32, -0.04);
        const m = O(24, 14 + sin(t) * 0.8); f.add(m, poly([[3, -12], [-7.4, 1.4], [-1, 1.4], [-3.4, 11], [7.4, -2.8], [1, -2.8]], 1), R.gold, { r: 3, spec: 1, tone: 0.1 }); star4(f, 37, 10, 5 * twinkle(t, 0.2), '#fff5b0'); star4(f, 10, 15, 4 * twinkle(t, 0.7), '#fff5b0'); return f;
    },
    card_quicksip: (t) => {
        const f = fig(), m = O(20, 28);
        f.add(m, ring(ell(13, 1, 5, 5.6), 1.8), R.cloth); f.add(m, smin(3, poly([[-13, -8], [13, -8], [10.6, 7], [-10.6, 7]], 1.4), ell(0, 7, 10, 6)), R.cloth, { r: 10, spec: 0.8 });
        f.add(m, ell(0, -8.6, 13.6, 4), R.cloth, { tone: 0.2 }); f.add(m, ell(0, -8.2, 11.6, 3), R.coffee, { tone: 0.2, r: 20 });
        const b = 1 + Math.max(0, sin(t)) * 0.09, h = m.t(0, 3).s(b); f.add(h, smin(1, ell(-2.6, -1.6, 3.4), ell(2.6, -1.6, 3.4), poly([[-5, 0], [5, 0], [0, 5.6]], 0.6)), R.red, { r: 4, spec: 1 });
        const p = O(38, 11 - Math.abs(sin(t / 2)) * 2.6); f.add(p, uni(box(0, 0, 2.6, 7, 0.8), box(0, 0, 7, 2.6, 0.8)), R.matcha, { r: 3, tone: 0.12 }); steam(f, t, [14, 23], 14); return f;
    }
};

// ---------------- SMALL ICONS (24px) ----------------
const I = () => [fig(24), O(12, 12)];
const starPts = (r, k = 0.5) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * k : r; return [Math.cos(a) * q, Math.sin(a) * q]; });
export const ICONS = {
    'intents/intent_attack': () => { const [f, m] = I(), g = m.r(-45); f.add(g, poly([[-3, -2.4], [8, -2.4], [12, 0], [8, 2.4], [-3, 2.4]]), R.steel, { r: 2.4 }); f.add(g, box(3, 0, 6, 0.5), '#ffffff'); f.add(g, box(-4, 0, 1.4, 5, 0.8), R.gold); f.add(g, cap(-6, 0, 1.4, -9.6, 0, 1.6), R.wood); return f; },
    'intents/intent_heavy': () => { const [f, m] = I(), g = m.t(-1.4, 1.4).r(-45).s(0.86); f.add(g, cap(-11, 0, 1.4, 7, 0, 1.4), R.wood); f.add(g, poly([[1, -2], [0, -9.6], [6, -10.6], [10.6, -7], [8.4, -1], [8.4, 1], [10.6, 7], [6, 10.6], [0, 9.6], [1, 2]], 0.4), R.red, { r: 4, spec: 1 }); f.add(g, box(4.4, 0, 2, 2.4, 0.6), R.gold); return f; },
    'intents/intent_block': () => shieldIcon(R.blue), 'ui/icon_shield': () => shieldIcon(R.blue),
    'ui/icon_energy': () => { const [f, m] = I(); bean(f, m.r(28), 10.4, R.gold, 0.08); return f; },
    'ui/icon_energy_empty': () => { const [f, m] = I(); bean(f, m.r(28), 10.4, R.stone, -0.3); return f; },
    'ui/icon_buff': () => { const [f, m] = I(); f.add(m, poly([[0, -10], [9.6, 0.6], [4, 0.6], [4, 9.6], [-4, 9.6], [-4, 0.6], [-9.6, 0.6]], 0.3), R.gold, { r: 4, spec: 1 }); return f; },
    'ui/icon_bean_filled': () => { const [f, m] = I(); bean(f, m.r(24), 10, R.wood, 0.02); return f; },
    'ui/icon_bean_empty': () => { const [f, m] = I(); f.add(m.r(24), ell(0, 0, 7.6, 10), R.paper, { tone: -0.3, r: 20 }); return f; },
    'ui/icon_star_filled': () => { const [f, m] = I(); f.add(m.t(0, 0.8), poly(starPts(10.2), 0.5), R.gold, { r: 5, spec: 1 }); return f; },
    'ui/icon_star_empty': () => { const [f, m] = I(); f.add(m.t(0, 0.8), poly(starPts(10.2), 0.5), R.paper, { r: 5, tone: -0.3 }); return f; },
    'ui/icon_check': () => { const [f, m] = I(); f.add(m, tube([[-7.6, 0.6], [-2.4, 6], [7.8, -6]], 2.6), R.matcha, { spec: 0.6 }); return f; },
    'ui/icon_back': () => { const [f, m] = I(); f.add(m, poly([[-10, 0], [0, -9], [0, -4], [9.4, -4], [9.4, 4], [0, 4], [0, 9]], 0.4), R.crust, { r: 4, spec: 0.5 }); return f; },
    'ui/icon_sound_on': () => { const [f, m] = I(); f.add(m, uni(box(-7, 0, 3, 3.6, 0.6), poly([[-6, -3.4], [1, -9], [1, 9], [-6, 3.4]], 0.4)), R.coffee, { tone: 0.2, r: 4 }); f.add(m, inter(ring(ell(1, 0, 5), 1), box(7, 0, 4, 6)), '#df6c20'); f.add(m, inter(ring(ell(1, 0, 9), 1), box(9.4, 0, 4, 9)), '#df6c20'); return f; },
    'ui/icon_sound_off': () => { const [f, m] = I(); f.add(m, uni(box(-7, 0, 3, 3.6, 0.6), poly([[-6, -3.4], [1, -9], [1, 9], [-6, 3.4]], 0.4)), R.stone, { r: 4 }); f.add(m, uni(cap(4.4, -3.4, 1.2, 10, 3.4, 1.2), cap(10, -3.4, 1.2, 4.4, 3.4, 1.2)), R.red); return f; }
};
function shieldIcon(mat) { const [f, m] = I(); f.add(m, poly([[-9, -8.4], [0, -10.6], [9, -8.4], [8.6, 2], [0, 10.8], [-8.6, 2]], 0.3), R.steel, { r: 3 }); f.add(m, poly([[-6, -5.8], [0, -7.4], [6, -5.8], [5.6, 1], [0, 7], [-5.6, 1]], 0.2), mat, { r: 5, spec: 1, tone: 0.06 }); f.add(m, box(0, -1, 0.7, 4.6), '#ffffff'); return f; }

// ---------------- COMBAT VFX (96px) ----------------
const V = 96, vf = () => [new Fig(V, V), new M().t(48, 48)];
const flat = (f, m, s, c) => f.add(m, s, c, { fx: true });
const crescent = (f, m, r, w, a, c) => flat(f, m.r(a), cut(ell(0, 0, r, r * 0.8), ell(-w, 0, r, r * 0.86)), c);
export const VFX = {
    vfx_slash: (t, i) => { const [f, m] = vf(), w = [9, 15, 12, 7, 3.4, 1.4][i]; crescent(f, m.t(-6 + i * 2, 0), 36 + i, w, -36 + i * 10, '#f3835a'); crescent(f, m.t(-6 + i * 2, 0), 36 + i, w * 0.72, -36 + i * 10, '#ffdc55'); crescent(f, m.t(-6 + i * 2, 0), 36 + i, w * 0.42, -36 + i * 10, '#ffffff'); if (i > 0) for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.3, r = 14 + i * 7; star4(f, 48 + Math.cos(a) * r, 48 + Math.sin(a) * r, 6 - i, k % 2 ? '#ffdc55' : '#ffffff'); } return f; },
    vfx_impact: (t, i) => { const [f, m] = vf(), R1 = [16, 34, 42, 44, 45, 46][i], k = [1, 1, 0.8, 0.5, 0.25, 0.1][i]; const pts = Array.from({ length: 20 }, (_, j) => { const a = (j / 20) * 6.283 + 0.1, r = j % 2 ? R1 * 0.44 : R1 * (0.82 + (j % 3) * 0.09); return [Math.cos(a) * r, Math.sin(a) * r]; }); const s = poly(pts); if (i < 3) { flat(f, m, s, '#da513d'); flat(f, m.s(0.78), s, '#ffc04a'); flat(f, m.s(0.5), s, '#ffffff'); } else { const hole = ell(0, 0, R1 * (1 - k * 0.5)); flat(f, m, cut(s, hole), '#ffc04a'); } if (i > 1) for (let j = 0; j < 8; j++) { const a = j * 0.785, r = 22 + i * 5; flat(f, m.t(Math.cos(a) * r, Math.sin(a) * r), ell(0, 0, 4.4 * k + 0.6), j % 2 ? '#fff0a8' : '#ff8a24'); } return f; },
    vfx_steam: (t, i) => { const [f, m] = vf(), g = [0.5, 0.85, 1, 1.05, 1, 0.85][i], fade = [1, 1, 1, 0.8, 0.55, 0.3][i]; for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.2, r = (12 + (k % 3) * 8) * g + i * 2, sz = (11 - (k % 3) * 2) * fade * (0.6 + g * 0.4); const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.8 - i * 3; flat(f, m.t(x, y), ell(0, 0, sz), '#a9cbd9'); flat(f, m.t(x - sz * 0.2, y - sz * 0.2), ell(0, 0, sz * 0.74), '#ecf8f8'); flat(f, m.t(x - sz * 0.3, y - sz * 0.34), ell(0, 0, sz * 0.36), '#ffffff'); } return f; },
    vfx_shield: (t, i) => { const [f, m] = vf(), s = [0.6, 1.06, 1, 1, 1.05, 1.12][i], w = [5, 4, 3, 2.4, 1.6, 0.8][i]; const sh = poly([[-30, -32], [0, -40], [30, -32], [28, 6], [0, 40], [-28, 6]], 2); flat(f, m.s(s), ring(sh, w), '#4297d6'); flat(f, m.s(s * 0.94), ring(sh, w * 0.45), '#c9efff'); if (i < 5) flat(f, m.s(s), inter(cut(sh, box(0, 0, 0, 0)), poly([[-34 + i * 14, -44], [-22 + i * 14, -44], [-40 + i * 14, 44], [-52 + i * 14, 44]])), '#c9efff'); star4(f, 24, 22, 8 - i, '#ffffff'); star4(f, 74, 62, 2 + i, '#ffffff'); return f; },
    vfx_heal: (t, i) => { const [f] = vf(); for (let k = 0; k < 7; k++) { const x = 16 + k * 11, y = 80 - ((k * 23) % 40) - i * 7, s = Math.max(0, 5 - Math.abs(i - 2 - (k % 2)) * 1.3); if (s > 0.8) { const m = new M().t(x, y); flat(f, m, uni(box(0, 0, s * 0.42, s * 1.2), box(0, 0, s * 1.2, s * 0.42)), k % 2 ? '#62bf68' : '#a6e386'); flat(f, m, uni(box(0, 0, s * 0.16, s * 0.8), box(0, 0, s * 0.8, s * 0.16)), '#ffffff'); } } flat(f, new M().t(48, 82), ring(ell(0, 0, 18 + i * 5, 5 + i * 1.4), 1.8 - i * 0.26), '#a6e386'); return f; },
    vfx_buff: (t, i) => { const [f] = vf(); for (let k = 0; k < 6; k++) { const x = 14 + k * 13.6, y = 88 - ((k * 31) % 34) - i * 8, l = [8, 16, 20, 16, 10, 4][i]; flat(f, new M().t(x, y), poly([[-2.4, l * 0.5], [0, -l], [2.4, l * 0.5]]), k % 2 ? '#f5b91f' : '#ffdc55'); flat(f, new M().t(x, y), poly([[-0.9, l * 0.3], [0, -l * 0.7], [0.9, l * 0.3]]), '#fff5b0'); } flat(f, new M().t(48, 84), ring(ell(0, 0, 16 + i * 5, 5 + i * 1.4), 2 - i * 0.3), '#ffdc55'); return f; }
};
