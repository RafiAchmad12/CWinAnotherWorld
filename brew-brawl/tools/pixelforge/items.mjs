/** Products, loot, card art (24px), icons (16px) and combat effects, all drawn texel by texel. */
import { Px, C, LINE } from './px.mjs';

const N = 24, sin = (t, o = 0) => Math.sin((t + o) * Math.PI * 2);
const make = (d, n = N) => (t = 0, i = 0) => { const f = new Px(n, n); d(f, t, i); return f; };
const twinkle = (f, x, y, t, o = 0) => { const k = (t + o) % 1; if (k < 0.5) { f.set(x, y, '#ffffff'); if (k > 0.12 && k < 0.38) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) f.set(x + a, y + b, '#fff0a0'); } };
const steam = (f, t, xs, y) => xs.forEach((x, i) => { for (let k = 0; k < 4; k++) { const q = (t + i * 0.37 + k * 0.25) % 1; f.rect(x + Math.round(Math.sin(q * 6 + i) * 1.2), y - q * 7, q < 0.6 ? 2 : 1, 1, q < 0.3 ? '#ffffff' : '#cfd8f0'); } });
const bean = (l, x, y, rx, ry, r = C.bean, b = 0) => { l.ball(x, y, rx, ry, r, b); for (let j = -ry + 1; j < ry - 1; j++) l.set(x + Math.sin(j * 0.9) * 1.1 - 0.5, y + j, r[0]); };
const heart = (f, x, y, r, big) => f.art(big ? ['.rr.rr.', 'rwrrrrr', 'rrrrrrd', '.rrrrd.', '..rrd..', '...d...'] : ['r.r', 'rrr', '.d.'], { r: r[2], w: r[4], d: r[1] }, x, y);
const steel = (l, x, y, w, h) => l.rect(x, y, w, h, (i) => C.steel[i === 0 ? 4 : i < w * 0.45 ? 3 : i < w * 0.8 ? 2 : 1]);

const bowl = (r, broth, tops) => make((f, t) => {
    steam(f, t, [7, 12, 16], 7);
    f.part((l) => { l.ball(12, 11, 10.5, 4, r, 0.1); l.ball(12, 11, 8.6, 2.8, broth, 0.12); });
    tops(f, t);
    f.part((l) => { l.each((x, y) => { const v = (y - 12) / 9, u = (x + 0.5 - 12) / (10.6 * Math.sqrt(1 - Math.min(1, v * v * 0.72))); if (v < 0 || v > 1 || Math.abs(u) > 1) return; l.set(x, y, r[v < 0.12 ? 4 : u < -0.45 ? 3 : u < 0.4 ? 2 : 1]); }); for (let i = 2; i < 22; i += 4) l.rect(i, 15, 2, 1, C.paper[2]).rect(i + 1, 16, 2, 1, C.paper[1]); l.rect(8, 20, 8, 2, r[0]); });
    f.part((l) => { l.line(14, 9, 23, 1, C.wood[3]); l.line(16, 10, 23, 4, C.wood[2]); });
});
export const MENU = {
    menu_americano: make((f, t) => {
        f.part((l) => l.line(14, 8, 17, 0, C.green[2]).line(15, 8, 18, 0, C.green[1]).rect(17, 0, 4, 1, C.green[3]));
        f.part((l) => l.each((x, y) => { if (y < 7 || y > 21) return; const w = 7.5 - (y - 7) * 0.13, u = (x + 0.5 - 12) / w; if (Math.abs(u) > 1) return; l.set(x, y, y < 9 ? (u < 0 ? '#ffffff' : C.blue[4]) : u < -0.72 ? C.blue[4] : C.coffee[u < -0.2 ? 3 : u < 0.5 ? 2 : 1]); }));
        const b = Math.round(sin(t) * 0.8); for (const [x, y] of [[7, 10 + b], [12, 9 - b], [9, 14 - b]]) f.rect(x, y, 4, 4, (i, j) => (i + j === 0 ? '#ffffff' : i + j < 4 ? C.blue[4] : C.blue[3]));
        f.part((l) => l.rect(4, 6, 17, 2, (i, j) => (j ? C.paper[1] : C.paper[3])));
        f.rect(8, 17, 8, 4, C.paper[2]).rect(11, 18, 2, 2, C.bean[2]); twinkle(f, 18, 11, t); twinkle(f, 6, 4, t, 0.5);
    }),
    menu_matcha: make((f, t) => {
        steam(f, t, [8, 14], 7);
        f.part((l) => { l.ball(12, 11, 10, 4, C.paper, 0.2); l.ball(12, 11, 8.4, 3, C.slime, 0.1); }); f.art(['w.w.w', 'wwwww', '.www.', '..w..'], { w: C.slime[4] }, 10, 9);
        f.part((l) => l.each((x, y) => { const v = (y - 12) / 9, u = (x + 0.5 - 12) / (10.2 * Math.sqrt(1 - Math.min(1, v * v * 0.6))); if (v < 0 || v > 1 || Math.abs(u) > 1) return; l.set(x, y, v < 0.4 ? C.teal[u < -0.4 ? 4 : u < 0.4 ? 3 : 2] : C.paper[u < -0.4 ? 3 : u < 0.4 ? 2 : 1]); }));
        for (let i = 3; i < 21; i += 3) f.rect(i, 16, 1, 2, C.teal[2]); f.part((l) => { l.ball(20, 5, 3, 1.8, C.cloth, 0.2); }); twinkle(f, 4, 6, t, 0.2);
    }),
    menu_croissant: make((f, t) => {
        f.part((l) => l.ball(12, 20, 11, 3, C.paper, 0.1));
        f.part((l) => l.each((x, y) => { const u = (x + 0.5 - 12) / 11, v = (y + 0.5 - 14) / 9, q = u * u + v * v; if (q > 1 || y > 19 || ((x + 0.5 - 12) / 5) ** 2 + ((y + 0.5 - 21) / 5.6) ** 2 < 1) return; const a = ((Math.atan2(v, u) + Math.PI) / Math.PI) * 6.4, k = a % 1; l.set(x, y, k < 0.17 ? C.crust[0] : C.crust[Math.min(4, 1 + Math.floor((1 - k) * 2 + (q > 0.5 ? 1 : 0.2) + (v < -0.5 ? 0.5 : 0)))]); }));
        steam(f, t, [9, 15], 6); twinkle(f, 19, 8, t, 0.3); twinkle(f, 5, 11, t, 0.8);
    }),
    menu_tonkotsu: bowl(C.red, C.butter, (f) => { f.part((l) => { l.ball(7, 9, 4, 3, C.pork, 0.15); l.rect(6, 9, 3, 1, C.fat[2]); }); f.part((l) => { l.ball(14, 9, 3.4, 3, C.paper, 0.4); l.ball(14, 9, 1.8, 1.6, C.ember, 0.1); }); for (const [x, y] of [[10, 12], [17, 11], [12, 7]]) f.set(x, y, C.green[3]).set(x + 1, y, C.green[2]); }),
    menu_shoyu: bowl(C.blue, C.coffee, (f) => { f.part((l) => l.rect(4, 3, 6, 8, (i) => C.nori[i < 2 ? 3 : i < 4 ? 2 : 1])); f.part((l) => { l.ball(13, 9, 3.6, 3.2, C.octo, 0.2); l.ball(13, 9, 1.4, 1.2, C.paper, 0.4); }); for (const [x, y] of [[9, 12], [17, 12]]) f.set(x, y, C.green[3]); })
};
export const DROPS = {
    drop_dark_roast: make((f, t) => { const b = Math.round(sin(t) * 0.7); f.part((l) => bean(l, 7, 15, 5, 6)); f.part((l) => bean(l, 17, 16, 5, 6, C.bean, -0.1)); f.part((l) => bean(l, 12, 10 + b, 6, 7.4, C.bean, 0.1)); twinkle(f, 17, 6, t); twinkle(f, 5, 7, t, 0.5); }),
    drop_matcha_powder: make((f, t) => { f.part((l) => { l.poly([[12, 5], [21, 18], [3, 18]], (x, y) => C.slime[x + y < 20 ? 3 : x < 13 ? 2 : 1]); l.rect(10, 6, 4, 2, C.slime[4]); }); f.part((l) => l.ball(12, 19, 11, 3, C.wood, 0.1)); f.part((l) => { l.ball(16, 5, 3.6, 2, C.cloth, 0.2); }); twinkle(f, 5, 8, t); twinkle(f, 20, 11, t, 0.5); }),
    drop_golden_dough: make((f, t) => { const b = sin(t) * 0.8; f.part((l) => l.ball(12, 14 - b * 0.3, 9 + b * 0.5, 7 - b * 0.4, C.butter, 0.05)); f.line(7, 11, 12, 9, C.butter[1]).line(12, 9, 17, 12, C.butter[1]); f.part((l) => l.ball(12, 20, 11, 2.4, C.paper)); twinkle(f, 8, 6, t); twinkle(f, 19, 8, t, 0.4); }),
    drop_chashu_slice: make((f, t) => { f.part((l) => l.ball(13, 14, 9, 8, C.pork, -0.2)); f.part((l) => { l.ball(11, 12, 9, 8, C.pork, 0.12); }); for (let i = 0; i < 34; i++) { const a = i * 0.36, r = 1 + i * 0.19; f.set(11 + Math.cos(a) * r, 12 + Math.sin(a) * r * 0.9, C.fat[2]); } twinkle(f, 19, 5, t); twinkle(f, 4, 4, t, 0.5); }),
    drop_shoyu_kelp: make((f, t) => { f.part((l) => l.rect(9, 3, 6, 5, (i) => C.blue[i < 2 ? 4 : 2])); f.part((l) => l.rect(8, 1, 8, 3, (i, j) => C.wood[j ? 1 : 3])); f.part((l) => { l.ball(12, 14, 7.6, 8, C.coffee, 0.18); l.rect(6, 12, 2, 5, C.blue[4]); }); f.rect(8, 13, 8, 5, C.paper[2]).rect(10, 14, 4, 3, C.nori[2]); twinkle(f, 19, 7, t); twinkle(f, 4, 8, t, 0.5); })
};
export const CARDS = {
    // cleaver mid-swing with speed lines
    card_portafilter: make((f, t) => { const b = Math.round(sin(t)); f.part((l) => { for (let i = 0; i < 17; i++) for (let w = 0; w < 9; w++) { const x = 21 - i * 0.72 - w * 0.62, y = 2 + i * 0.72 - w * 0.62 + 5; if (i < 13) l.set(x, y + b, C.steel[w > 7 ? 4 : w > 4 ? 3 : w > 0 ? 2 : 1]).set(x + 0.5, y + b, C.steel[w > 7 ? 4 : w > 4 ? 3 : w > 0 ? 2 : 1]); } }); f.part((l) => l.line(11, 17 + b, 6, 22 + b, C.leather[2]).line(12, 17 + b, 7, 22 + b, C.leather[3])); f.part((l) => l.line(9, 13 + b, 15, 19 + b, C.brass[3])); f.line(3, 4, 8, 4, '#ffffff').line(1, 8, 5, 8, '#ffffff'); twinkle(f, 19, 6, t); }),
    card_steam: make((f, t) => { f.part((l) => { l.rect(1, 17, 7, 3, (i, j) => C.steel[3 - j]); l.rect(7, 15, 3, 6, (i) => C.brass[3 - i]); }); const pts = [[12, 14, 3.4], [16, 10, 4.6], [19, 15, 4], [13, 7, 3], [20, 6, 3]]; f.part((l) => pts.forEach(([x, y, r], i) => l.ball(x + sin(t, i * 0.2) * 0.9, y - sin(t, i * 0.3) * 0.8, r, r * 0.9, [C.violet[3], C.violet[4], '#ffffff', '#ffffff'], 0.05)), C.violet[1]); f.set(4, 12, C.violet[4]).set(8, 4, C.violet[4]); twinkle(f, 21, 20, t, 0.4); }),
    card_tray: make((f, t) => { f.part((l) => { l.poly([[2, 3], [12, 0.5], [22, 3], [21, 13], [12, 23.5], [3, 13]], (x, y) => C.brass[x < 5 || y < 4 ? 3 : x > 18 || x + y > 30 ? 1 : 2]); l.poly([[5, 5], [12, 3], [19, 5], [18, 12.5], [12, 20], [6, 12.5]], (x, y) => C.blue[x + y < 14 ? 4 : x < 12 ? 3 : x + y < 26 ? 2 : 1]); }); f.rect(11, 6, 2, 11, '#ffffff').rect(8, 9, 8, 2, '#ffffff'); const k = Math.floor(t * 26) - 2; for (let i = 0; i < 12; i++) if (f.get(k + 12 - i, 5 + i) && f.get(k + 12 - i, 5 + i) !== LINE) f.set(k + 12 - i, 5 + i, '#ffffff'); }),
    card_apron: make((f, t) => { const s = sin(t) * 1.4; f.part((l) => { l.poly([[6, 2], [15, 1], [20 + s, 9], [22 + s * 1.4, 21], [15 + s, 19], [10 + s, 23], [3, 18], [5, 9]], (x, y) => C.teal[(x * 2 + y) % 11 < 3 ? 3 : x < 10 ? 2 : (x + y) % 9 < 2 ? 1 : 2]); }); f.part((l) => { l.ball(10, 3, 5, 2.4, C.brass, 0.1); }); f.line(0, 8, 4, 8, C.teal[4]).line(0, 13, 3, 13, C.teal[4]).line(1, 18, 3, 18, C.teal[4]); twinkle(f, 19, 5, t); }),
    card_doubleshot: make((f, t) => { const cup = (x, y) => f.part((l) => l.each((X, Y) => { if (Y < y || Y > y + 9) return; const w = 4.8 - (Y - y) * 0.13, u = (X + 0.5 - x) / w; if (Math.abs(u) > 1) return; l.set(X, Y, Y < y + 2 ? C.paper[3] : Y < y + 4 ? C.brass[3] : C.coffee[u < -0.3 ? 3 : u < 0.5 ? 2 : 1]); })); cup(7, 13); cup(17, 13); f.part((l) => l.poly([[14, 0], [6, 9], [11, 9], [9, 16], [18, 6], [13, 6], [16, 0]], (x, y) => C.brass[x + y < 14 ? 4 : t % 0.5 < 0.25 ? 3 : 4])); twinkle(f, 3, 6, t); twinkle(f, 21, 5, t, 0.5); }),
    card_quicksip: make((f, t) => { steam(f, t, [6, 11], 8); f.part((l) => { l.each((x, y) => { const d = Math.hypot(x + 0.5 - 18, y + 0.5 - 14); if (d < 4.4 && d > 2) l.set(x, y, C.pink[3]); }); }); f.part((l) => { l.rect(2, 9, 16, 12, (i, j) => C.pink[j < 1 ? 4 : i < 3 ? 4 : i < 11 ? 3 : 2]); l.clear(2, 20); l.clear(17, 20); l.rect(3, 9, 14, 2, C.coffee[2]); }); heart(f, 7, 13 - (sin(t) > 0 ? 1 : 0), C.red, true); f.part((l) => l.rect(18, 2, 3, 7, C.green[2]).rect(16, 4, 7, 3, C.green[2]).rect(18, 2, 1, 7, C.green[3]).rect(16, 4, 7, 1, C.green[3])); })
};

// ---------------- ICONS (16px) ----------------
const I = (d) => () => make((f) => d(f), 16)();
const shield = (r) => I((f) => { f.part((l) => { l.poly([[1, 2], [8, 0.5], [15, 2], [14.4, 8], [8, 15.4], [1.6, 8]], (x, y) => C.steel[x < 4 || y < 3 ? 4 : x > 11 ? 1 : 3]); l.poly([[4, 4], [8, 3], [12, 4], [11.6, 8], [8, 12.4], [4.4, 8]], (x) => r[x < 7 ? 3 : x < 10 ? 2 : 1]); }); f.set(5, 5, '#ffffff').set(6, 5, '#ffffff').set(5, 6, '#ffffff'); });
const starP = (cx, cy, r) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.5 : r; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; });
const speaker = (r) => (l) => { l.rect(1, 6, 3, 5, r[2]); l.poly([[4, 6], [9, 2], [9, 15], [4, 11]], (x) => r[x < 6 ? 3 : 2]); };
export const ICONS = {
    'intents/intent_attack': I((f) => { f.part((l) => { l.line(5, 10, 13, 2, C.steel[2]).line(5, 9, 13, 1, C.steel[4]).line(6, 10, 14, 2, C.steel[1]).set(14, 1, C.steel[4]); }); f.part((l) => l.line(3, 7, 8, 12, C.brass[3])); f.part((l) => l.line(4, 11, 2, 13, C.leather[3]).set(1, 14, C.brass[3])); }),
    'intents/intent_heavy': I((f) => { f.part((l) => l.line(9, 7, 2, 14, C.wood[3]).line(10, 7, 3, 14, C.wood[2])); f.part((l) => l.poly([[5, 1], [9, 1], [15, 7], [15, 11], [12, 10], [6, 4]], (x, y) => C.red[x + y < 12 ? 4 : x + y < 17 ? 3 : 2])); f.set(2, 3, '#fff0a0').set(3, 6, '#fff0a0').set(13, 14, '#fff0a0').set(10, 13, '#fff0a0'); }),
    'intents/intent_block': shield(C.blue), 'ui/icon_shield': shield(C.blue),
    'ui/icon_energy': I((f) => f.part((l) => l.poly([[9, 0.5], [2, 9], [7, 9], [5, 15.5], [14, 6], [9, 6], [12, 0.5]], (x, y) => C.brass[x + y < 11 ? 4 : x + y < 17 ? 3 : 2]))),
    'ui/icon_energy_empty': I((f) => f.part((l) => l.poly([[9, 0.5], [2, 9], [7, 9], [5, 15.5], [14, 6], [9, 6], [12, 0.5]], (x, y) => C.stone[x + y < 11 ? 2 : 1]))),
    'ui/icon_buff': I((f) => f.part((l) => l.poly([[8, 0.5], [15, 8], [11, 8], [11, 15], [5, 15], [5, 8], [1, 8]], (x, y) => C.brass[x < 7 ? 4 : y > 12 ? 2 : 3]))),
    // difficulty: a chilli that lights up
    'ui/icon_bean_filled': I((f) => { f.part((l) => { for (let i = 0; i < 9; i++) l.ball(10 - i * 0.7 + (i * i) / 60, 5 + i, 3.2 - i * 0.28, 2, C.red, 0.1); }); f.part((l) => l.rect(8, 1, 5, 2, C.green[2]).rect(11, 0, 1, 2, C.green[3])); }),
    'ui/icon_bean_empty': I((f) => { f.part((l) => { for (let i = 0; i < 9; i++) l.ball(10 - i * 0.7 + (i * i) / 60, 5 + i, 3.2 - i * 0.28, 2, [C.stone[1], C.stone[2]], 0); l.rect(8, 1, 5, 2, C.stone[2]); }); }),
    'ui/icon_star_filled': I((f) => f.part((l) => l.poly(starP(8, 8.4, 7.4), (x, y) => C.brass[x + y < 13 ? 4 : x + y < 18 ? 3 : 2]))),
    'ui/icon_star_empty': I((f) => f.part((l) => l.poly(starP(8, 8.4, 7.4), C.stone[1]))),
    'ui/icon_check': I((f) => f.part((l) => { for (const d of [0, 1, 2]) l.line(2, 7 + d, 6, 11 + d, C.green[3 - Math.min(1, d)]).line(6, 11 + d, 13, 3 + d, C.green[d ? 2 : 4]); })),
    'ui/icon_back': I((f) => f.part((l) => l.poly([[1, 8], [8, 1.5], [8, 5], [15, 5], [15, 11], [8, 11], [8, 14.5]], (x, y) => C.brass[y < 7 ? 4 : y < 10 ? 3 : 2]))),
    'ui/icon_install': I((f) => { f.part((l) => l.poly([[6, 1], [10, 1], [10, 5], [13.5, 5], [8, 10.5], [2.5, 5], [6, 5]], (x, y) => C.brass[x < 7 ? 4 : y > 7 ? 2 : 3])); f.part((l) => l.rect(1, 10, 2, 5, C.steel[4]).rect(13, 10, 2, 5, C.steel[2]).rect(1, 13, 14, 2, C.steel[3])); }),
    'ui/icon_sound_on': I((f) => { f.part(speaker(C.brass)); for (const [x, y, h] of [[11, 6, 5], [13, 4, 9]]) f.rect(x, y, 1, h, LINE).rect(x - 1, y - 1, 1, 1, LINE).rect(x - 1, y + h, 1, 1, LINE); }),
    'ui/icon_sound_off': I((f) => { f.part(speaker(C.steel)); f.part((l) => l.line(11, 6, 14, 10, C.red[2]).line(14, 6, 11, 10, C.red[2])); }),
    'ui/icon_lock': I((f) => { f.part((l) => { l.rect(4, 2, 8, 6, C.steel[3]); l.fill((x, y) => x > 5 && x < 10 && y > 3 && y < 8, LINE); }); f.part((l) => l.rect(2, 7, 12, 8, (i, j) => C.brass[j < 2 ? 4 : i < 3 ? 3 : i > 9 ? 1 : 2])); f.rect(7, 9, 2, 4, LINE); })
};

// ---------------- COMBAT VFX (48px, no outline) ----------------
const V = 48, vfx = (d) => (t, i) => { const f = new Px(V, V); d(f, i); return f; };
const arc = (f, x, y, r, w, a0, a1, cols, ky = 1) => f.each((X, Y) => { const dx = X + 0.5 - x, dy = (Y + 0.5 - y) / ky, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); const t = (a - a0) / (a1 - a0); if (t < 0 || t > 1) return; const th = w * Math.sin(Math.PI * Math.min(1, t * 1.15)); if (d > r || d < r - th) return; const e = (r - d) / Math.max(1, th); f.set(X, Y, cols[e < 0.4 ? 0 : e < 0.72 ? 1 : 2]); });
const ringp = (f, x, y, rx, ry, w, c) => f.each((X, Y) => { const d = Math.hypot((X + 0.5 - x) / rx, (Y + 0.5 - y) / ry); if (d <= 1 && d > 1 - w / Math.min(rx, ry)) f.set(X, Y, c); });
const shard = (f, x, y, a, r0, r1, w, c) => { const X = Math.cos(a), Y = Math.sin(a); f.poly([[x + X * r0 - Y * w, y + Y * r0 + X * w], [x + X * r1, y + Y * r1], [x + X * r0 + Y * w, y + Y * r0 - X * w]], c); };
export const VFX = {
    vfx_slash: vfx((f, i) => { const w = [6, 12, 9, 5, 2, 1][i], c = ['#ffffff', '#fff0a0', '#ffa62e']; arc(f, 18, 24, 22 + i, w, -1.5 + i * 0.12, 1.2 + i * 0.12, c); if (i) for (let k = 0; k < 7; k++) { const a = -1.2 + k * 0.42, r = 20 + i * 2.6 + (k % 3); f.rect(20 + Math.cos(a) * r, 24 + Math.sin(a) * r, k % 2 ? 1 : 2, k % 2 ? 1 : 2, k % 2 ? '#ffffff' : '#ffc94a'); } }),
    vfx_impact: vfx((f, i) => { const r = [9, 20, 23, 23, 23, 23][i]; if (i < 3) { for (let k = 0; k < 10; k++) shard(f, 24, 24, k * 0.628 + 0.2, 4, r * (k % 2 ? 0.72 : 1), 3.4, '#d13c3c'); f.ball(24, 24, r * 0.52, r * 0.52, ['#ffa62e'], 0); for (let k = 0; k < 10; k++) shard(f, 24, 24, k * 0.628 + 0.2, 2, r * (k % 2 ? 0.5 : 0.76), 2.4, '#ffc94a'); f.ball(24, 24, r * 0.34, r * 0.34, ['#ffffff'], 0); } if (i > 1) { ringp(f, 24, 24, 11 + i * 2.4, 11 + i * 2.4, 4.4 - i * 0.7, i < 4 ? '#fff0a0' : '#ffa62e'); for (let k = 0; k < 8; k++) f.rect(24 + Math.cos(k * 0.785) * (12 + i * 2), 24 + Math.sin(k * 0.785) * (12 + i * 2), i < 4 ? 2 : 1, i < 4 ? 2 : 1, '#ffffff'); } }),
    vfx_heavy: vfx((f, i) => { const k = i / 5; if (i < 2) f.each((x, y) => { const d = Math.abs(x - 24) + Math.abs(y - 26) * 0.7; if (d < 20 - i * 4) f.set(x, y, '#ffffff'); }); for (let j = 0; j < 14; j++) shard(f, 24, 38, Math.PI + (j / 13) * Math.PI, 6 + k * 14, (18 + (j % 3) * 8) * (0.7 + k * 0.6), 3.4 * (1 - k) + 0.6, j % 2 ? '#ffa62e' : '#fff0a0'); ringp(f, 24, 40, 10 + i * 2.7, 3 + i * 0.9, 3 - k * 2, i < 3 ? '#ffffff' : '#ffc94a'); for (let j = 0; j < 9; j++) { const a = Math.PI + (j / 8) * Math.PI, r = 8 + i * 3.6; f.rect(24 + Math.cos(a) * r, 40 + Math.sin(a) * r * 1.1 + k * k * 9, i < 3 ? 3 : 2, i < 3 ? 3 : 2, j % 2 ? C.stone[3] : C.stone[2]); } }),
    vfx_steam: vfx((f, i) => { const g = [0.5, 0.85, 1, 1.1, 1.15, 1.2][i], s = [1, 1, 0.95, 0.75, 0.5, 0.28][i]; for (const [o, c] of [[0, C.violet[3]], [-0.9, C.violet[4]], [-1.8, '#ffffff']]) for (let k = 0; k < 9; k++) { const a = k * 0.7 + 0.3, r = (6 + (k % 3) * 4.4) * g, q = (6 - (k % 3)) * s + o; if (q > 0.6) f.ball(24 + Math.cos(a) * r + o * 0.4, 24 + Math.sin(a) * r * 0.8 - i * 1.6 + o * 0.4, q, q, [c]); } }),
    vfx_shield: vfx((f, i) => { const s = [0.6, 1.06, 1, 1, 1.04, 1.1][i], P = (q) => [[-15, -15], [0, -19], [15, -15], [14, 3], [0, 19], [-14, 3]].map(([x, y]) => [24 + x * q, 24 + y * q]); const a = new Px(V, V).poly(P(s), i < 2 ? '#ffffff' : C.blue[3]), b = new Px(V, V).poly(P(s - [0.3, 0.2, 0.16, 0.12, 0.08, 0.05][i]), '#000'); a.each((x, y, c) => { if (c && !b.get(x, y)) f.set(x, y, c); else if (c && i < 5 && (x + y - i * 11 + 60) % 60 < 6) f.set(x, y, C.blue[4]); }); for (const [x, y] of [[9, 9], [38, 32]]) f.rect(x - 1, y, 3, 1, '#ffffff').rect(x, y - 1, 1, 3, '#ffffff'); }),
    vfx_heal: vfx((f, i) => { for (let k = 0; k < 7; k++) { const x = 6 + k * 6, y = 40 - ((k * 13) % 20) - i * 4, s = Math.max(0, 3 - Math.abs(i - 2 - (k % 2))); if (s > 0) f.rect(x - s, y, s * 2 + 1, 1, C.green[3]).rect(x, y - s, 1, s * 2 + 1, C.green[3]).set(x, y, '#ffffff'); } ringp(f, 24, 41, 9 + i * 2.6, 3 + i * 0.7, 2.4 - i * 0.35, C.green[3]); }),
    vfx_buff: vfx((f, i) => { for (let k = 0; k < 7; k++) { const x = 6 + k * 6, y = 44 - ((k * 17) % 16) - i * 4, l = [4, 8, 10, 8, 5, 2][i]; f.rect(x, y - l, 2, l, k % 2 ? '#ffc94a' : '#fff0a0').set(x, y - l - 1, '#ffffff'); } ringp(f, 24, 42, 8 + i * 2.8, 3 + i * 0.7, 2.4 - i * 0.35, '#ffc94a'); }),
    // charge-up gathers inward while an attacker winds up
    vfx_charge: vfx((f, i) => { const k = i / 5; for (let j = 0; j < 14; j++) { const a = j * 0.449 + k * 0.8, r = 22 - ((k + (j % 4) / 4) % 1) * 18, l = 3; f.line(24 + Math.cos(a) * r, 24 + Math.sin(a) * r, 24 + Math.cos(a) * (r + l), 24 + Math.sin(a) * (r + l), j % 3 ? '#fff0a0' : '#ffffff'); } })
};
