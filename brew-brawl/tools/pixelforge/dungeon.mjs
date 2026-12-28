/** The cellar under the tavern: stair map, stage doors, battle rooms and the title gate. */
import { noise, sheet } from './core.mjs';
import { Px, C, LINE } from './px.mjs';

const NIGHT = ['#0a0d2c', '#10174a', '#17246a', '#1f3488', '#2a4aae'];
const STEP = ['#142a78', '#1c4cae', '#2478d4', '#34a8f0', '#7cdcff'];
const GLOW = ['#0a5a5c', '#0c9468', '#14d488', '#7cf8b4', '#e6ffe8'];
const h = (x, y, s = 0) => noise(x * 7.31 + 0.5, y * 5.17 + 0.5, s);

/** Leans a flat panel onto an isometric wall: columns rise toward the right when dir is 1. */
function skew(src, dir = 1) {
    const f = new Px(src.w, src.h + Math.ceil(src.w / 2));
    src.each((x, y, c) => c && f.set(x, y + Math.floor((dir > 0 ? src.w - 1 - x : x) / 2), c));
    return f;
}
/** Masonry with chipped, slightly varied blocks. */
function wall(f, x0, y0, w, hh, r, bw = 12, bh = 7, seed = 1) {
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
        const row = Math.floor((y0 + y) / bh), ox = x0 + x + (row % 2) * (bw / 2), col = Math.floor(ox / bw), u = ((ox % bw) + bw) % bw, v = (y0 + y) % bh;
        const n = h(col, row, seed); let c = r[n > 0.72 ? 3 : n < 0.2 ? 1 : 2];
        if (u === 0 || v === 0) c = r[0]; else if (v === 1 && n > 0.35) c = r[Math.min(4, (n > 0.72 ? 3 : 2) + 1)]; else if (v === bh - 1 || u === bw - 1) c = r[1];
        f.set(x0 + x, y0 + y, c);
    }
}

// ---------------- STAGE DOORS ----------------
const DW = 26, DH = 36;
/** open: 0 shut .. 1 fully open. mode: locked | shut | open. */
function door(mode, open, pulse) {
    const f = new Px(DW, DH), lit = mode !== 'locked', arch = (x, y, r, top) => (y >= top ? Math.abs(x + 0.5 - DW / 2) <= r : Math.hypot(x + 0.5 - DW / 2, y - top) <= r);
    const st = lit ? C.stone : [NIGHT[0], NIGHT[1], NIGHT[2], NIGHT[3], NIGHT[4]];
    f.part((l) => l.each((x, y) => {
        if (y > DH - 2 || !arch(x, y, 11.6, 13)) return;
        const a = y < 13 ? Math.floor(((Math.atan2(y - 13, x + 0.5 - DW / 2) + Math.PI) / Math.PI) * 7) : Math.floor(y / 5), e = y < 13 ? (((Math.atan2(y - 13, x + 0.5 - DW / 2) + Math.PI) / Math.PI) * 7) % 1 < 0.12 : y % 5 === 0;
        l.set(x, y, e ? st[0] : st[(a % 2 ? 2 : 3) + (x < DW / 2 ? 1 : 0)]);
    }));
    const inside = (x, y) => arch(x, y, 7.6, 13) && y < DH - 1;
    f.each((x, y) => { if (!inside(x, y)) return; const d = Math.hypot((x + 0.5 - DW / 2) / 1, (y - 22) / 1.5); f.set(x, y, mode === 'locked' ? NIGHT[0] : GLOW[Math.max(1, Math.min(4, Math.floor(3.9 - d / 4.4 + pulse * 0.6)))]); });
    // leaf swings toward the hinge on the left
    const w = Math.round(16 * (1 - open));
    if (w > 1) f.each((x, y) => {
        const lx = x - 5; if (!inside(x, y) || lx < 0 || lx >= w) return; const u = lx / (w / 16);
        let c = C.wood[u < 1 || u > 15 ? 0 : Math.floor(u) % 4 === 3 ? 0 : Math.floor(u) % 4 === 0 ? 3 : 2];
        if (y === 14 || y === 15 || y === 28 || y === 29) c = lit ? C.steel[y % 2 ? 1 : 3] : NIGHT[3];
        if (!lit) c = c === C.wood[0] ? NIGHT[0] : y === 14 || y === 28 ? NIGHT[4] : NIGHT[2];
        // an open leaf stays in view: bright free edge, and a shadow on the light behind it
        if (open >= 0.1 && lx === w - 1) c = C.wood[4] ?? C.wood[3];
        f.set(x, y, c); if (open >= 0.1 && lx === w - 1 && inside(x + 1, y)) f.set(x + 1, y, GLOW[0]);
    });
    if (lit && open < 0.1) { f.rect(17, 21, 2, 3, C.brass[3]).set(17, 21, C.brass[4]); for (let y = 6; y < DH - 1; y++) for (const x of [5, 20]) if (inside(x, y)) f.set(x, y, GLOW[pulse > 0.5 ? 3 : 2]); f.each((x, y) => { if (inside(x, y) && !inside(x, y - 1)) f.set(x, y, GLOW[3]); }); f.rect(6, DH - 2, 14, 1, GLOW[pulse > 0.5 ? 4 : 3]); }
    if (!lit) { for (let i = 0; i < 14; i++) { f.set(6 + i, 12 + i, i % 2 ? C.steel[2] : C.steel[1]); f.set(19 - i, 12 + i, i % 2 ? C.steel[2] : C.steel[1]); } f.part((l) => { l.rect(10, 17, 6, 5, C.brass[2]).rect(10, 17, 6, 1, C.brass[3]); l.rect(11, 14, 4, 3, C.steel[2]); }); f.rect(12, 19, 2, 2, LINE); }
    return skew(f);
}
/** Frames: 0 locked, 1-4 shut and glowing, 5-10 opening, 11-14 standing open with the leaf against the hinge. */
export const DOOR_ANIMS = { locked: [0, 0, 1, 0], idle: [1, 4, 5, -1], open: [5, 10, 16, 0], cleared: [11, 14, 6, -1] };
export const doorFrames = () => [door('locked', 0, 0), ...[0, 0.5, 1, 0.5].map((p) => door('shut', 0, p)), ...[0.12, 0.22, 0.34, 0.44, 0.54, 0.52].map((o) => door('open', o, 1)), ...[0, 0.5, 1, 0.5].map((p) => door('open', 0.52, p))];

/** Wall panel beside a door; lit ones count the difficulty. */
export const lamp = (on) => { const f = new Px(7, 14); f.each((x, y) => { const d = Math.min(x, 6 - x, y, 13 - y); f.set(x, y, d === 0 ? LINE : on ? GLOW[d === 1 ? 3 : 2] : NIGHT[d === 1 ? 3 : 2]); }); return skew(f); };

/**
 * One floor of the stair map, door on the left; the scene mirrors it for every other floor.
 * Floors repeat every 44 texels and four treads join one landing to the next.
 */
export const MODULE = { w: 96, h: 96 };
const iso = (x, y, a, b) => [[x, y], [x + a, y - a / 2], [x + a + b, y - a / 2 + b / 2], [x + b, y + b / 2]];
function slab(f, x, y, a, b, t, top = 3) {
    const p = iso(x, y, a, b);
    f.poly([[x, y], [x + b, y + b / 2], [x + b, y + b / 2 + t], [x, y + t]], (X, Y) => STEP[(Y - Math.floor((X - x) / 2) - y) % 5 === 0 ? 0 : 1]);
    f.poly([[x + b, y + b / 2], [x + a + b, y - a / 2 + b / 2], [x + a + b, y - a / 2 + b / 2 + t], [x + b, y + b / 2 + t]], NIGHT[1]);
    f.poly(p, (X, Y) => { const u = X - x + 2 * (Y - y), v = X - x - 2 * (Y - y); return u < 3 || v > (a + b) * 2 - 3 ? STEP[4] : (Math.floor(u / 14) + Math.floor(v / 14)) % 2 ? STEP[top] : STEP[top - 1 + (h(Math.floor(u / 14), Math.floor(v / 14)) > 0.5 ? 1 : 0)]; });
}
export function platform() {
    const f = new Px(MODULE.w, MODULE.h);
    // corridor toward the door, then the wide landing
    slab(f, 2, 60, 60, 28, 8);
    f.each((x, y, c) => { if (!c) return; const d = Math.hypot((x - 32) / 1.7, y - 53); if (d < 10 && ![NIGHT[1], STEP[0], STEP[1]].includes(c)) f.set(x, y, d < 5 ? GLOW[3] : (x + y) % 2 || d < 8 ? GLOW[2] : c); });
    // hanging roots of stone under the slab
    f.each((x, y, c) => { if (c || y < 40) return; for (let k = 1; k < 9; k++) { const q = f.get(x, y - k); if (q === NIGHT[1] || q === STEP[1] || q === STEP[0]) { if (k < 2 + h(Math.floor(x / 3), 3) * 7) f.set(x, y, NIGHT[q === NIGHT[1] ? 0 : 1]); return; } } });
    return f.outline('#0a0d2c').render();
}
/** Four treads dropping one floor to the right. */
export function stairs() {
    const f = new Px(62, 50);
    for (let i = 0; i < 4; i++) {
        const x = 2 + i * 6, y = 14 + i * 6.4;
        f.poly([[x, y], [x + 7, y + 3.5], [x + 7, y + 10], [x, y + 7]], STEP[0]); f.poly([[x + 7, y + 3.5], [x + 31, y - 8.5], [x + 31, y - 2], [x + 7, y + 10]], STEP[1]);
        f.poly(iso(x, y, 24, 7), (X, Y) => (X - x + 2 * (Y - y) < 2.4 ? STEP[4] : X > x + 22 ? STEP[2] : STEP[3]));
    }
    return f.outline('#0a0d2c').render();
}

// ---------------- LONG SHAFT BACKGROUNDS (144x320) ----------------
const BW = 144, BH = 320;
function torch(f, x, y, r = C.ember) {
    f.each((X, Y, c) => { const d = Math.hypot(X - x, (Y - y + 4) * 0.9); if (c && d < 20 && ((X + Y) % 2 === 0 || d < 13)) { const i = [...NIGHT, ...C.stone].indexOf(c); if (i >= 0) f.set(X, Y, d < 9 ? '#5a4a9c' : d < 14 ? '#3c3c94' : '#2c3488'); } });
    f.part((l) => { l.rect(x - 1, y, 3, 8, C.wood[1]).rect(x - 2, y - 1, 5, 2, C.steel[2]); }); f.part((l) => { l.ball(x + 0.5, y - 4, 3, 4, r, 0.1); l.rect(x, y - 9, 1, 2, r[2]); }, null); f.rect(x, y - 4, 1, 3, '#ffffff');
}
export function board() {
    const f = new Px(BW, BH);
    f.each((x, y) => f.set(x, y, NIGHT[1]));
    wall(f, 0, 0, BW, BH, [NIGHT[0], NIGHT[0], NIGHT[1], NIGHT[2], NIGHT[2]], 16, 9, 4);
    // the shaft opens into darkness toward the middle
    f.each((x, y, c) => { const d = Math.abs(x - 72 + Math.sin(y * 0.07) * 8) / (46 + Math.sin(y * 0.11) * 6); if (d < 1 && (d < 0.86 || (x + y) % 2)) f.set(x, y, NIGHT[0]); else if (y > 250 && (x + y) % 2) f.set(x, y, NIGHT[0]); else f.set(x, y, c); });
    for (let i = 0; i < 26; i++) f.set(h(i, 1) * 143, h(i, 2) * 319, i % 3 ? NIGHT[4] : GLOW[1]);
    for (const [x, y] of [[9, 70], [134, 118], [9, 176], [134, 226]]) torch(f, x, y);
    return f.render();
}
export function title() {
    const f = new Px(BW, BH), fl = 214;
    wall(f, 0, 0, BW, fl, [NIGHT[0], NIGHT[1], NIGHT[2], NIGHT[3], NIGHT[4]], 16, 9, 2);
    // vaulted ceiling shadow
    f.each((x, y, c) => { const d = y - 40 - 26 * Math.cos((x - 72) / 40); if (d < 0) f.set(x, y, d < -10 || (x + y) % 2 ? NIGHT[0] : c); });
    for (const x of [0, 126]) { f.part((l) => { for (let y = 30; y < fl; y++) for (let i = 0; i < 18; i++) l.set(x + i, y, y % 14 === 0 ? NIGHT[0] : C.stone[i < 4 ? 3 : i < 11 ? 2 : 1]); l.rect(x - 2, 60, 22, 5, C.stone[3]).rect(x - 2, 64, 22, 2, C.stone[1]).rect(x - 2, fl - 7, 22, 7, C.stone[2]); }); }
    // banners with a bean crest
    for (const x of [22, 106]) { f.part((l) => l.poly([[x, 89], [x + 16, 89], [x + 16, 119], [x + 8, 113], [x, 119]], (X, Y) => (X === x + 1 || X === x + 14 ? C.brass[3] : C.cape[X < x + 6 ? 2 : 1]))); f.ball(x + 8, 101, 4, 5, C.brass, 0.1); f.line(x + 8, 97, x + 8, 105, C.brass[0]); }
    torch(f, 30, 142); torch(f, 113, 142);
    // floor and grand steps lit by the gate
    for (let y = fl; y < BH; y++) for (let x = 0; x < BW; x++) { const k = (y - fl) / (BH - fl), u = (x - 72) / (0.6 + k * 1.2), a = Math.floor(u / 14), b = Math.floor(Math.sqrt(k) * 12); const e = Math.abs(u / 14 - a) < 0.07 || Math.abs(Math.sqrt(k) * 12 - b) < 0.09; f.set(x, y, e ? NIGHT[0] : (a + b) % 2 ? NIGHT[2] : NIGHT[1]); }
    for (let i = 0; i < 4; i++) { const w = 74 + i * 14, y = 198 + i * 7; f.part((l) => { l.rect(72 - w / 2, y, w, 7, (X, j) => (j < 3 ? (Math.abs(X - w / 2) < 16 + i * 2 ? GLOW[j === 0 ? 4 : 3 - (i > 1 ? 1 : 0)] : STEP[j === 0 ? 4 : 3]) : (X + i * 5) % 17 === 0 ? STEP[0] : STEP[1])); }); }
    // barrels and sacks from the tavern store
    const barrel = (x, y) => { f.part((l) => l.each((X, Y) => { const v = (Y - y) / 20, w = 7.5 + Math.sin(v * Math.PI) * 2, u = (X + 0.5 - x) / w; if (v < 0 || v > 1 || Math.abs(u) > 1) return; l.set(X, Y, Y - y === 4 || Y - y === 15 ? C.steel[u < 0 ? 3 : 1] : Math.floor((u + 1) * 4) % 2 ? C.wood[u > 0.5 ? 1 : 2] : C.wood[u > 0.4 ? 1 : 3]); })); };
    barrel(16, 222); barrel(31, 230); f.part((l) => { l.ball(126, 242, 11, 10, C.paper, -0.12); l.rect(121, 231, 10, 4, C.paper[1]); }); f.ball(125, 243, 3, 4, C.bean, 0.1); f.part((l) => l.ball(112, 247, 7, 6, C.paper, -0.2));
    return f.render();
}

// ---------------- TITLE GATE (76x76, 8 frames) ----------------
const GS = 76;
function gate(t) {
    const f = new Px(GS, GS), c = GS / 2, A = (x, y, r, top) => (y >= top ? Math.abs(x + 0.5 - c) <= r : Math.hypot(x + 0.5 - c, y - top) <= r);
    f.part((l) => l.each((x, y) => { if (y > GS - 2 || !A(x, y, 35, 37)) return; const an = ((Math.atan2(y - 37, x + 0.5 - c) + Math.PI) / Math.PI) * 11, k = y < 37 ? an : y / 6; const e = k % 1 < 0.13; l.set(x, y, e ? C.stone[0] : C.stone[(Math.floor(k) % 2 ? 2 : 3) + (A(x, y, 33, 37) ? 0 : 1)]); }));
    f.part((l) => l.each((x, y) => { if (y < GS - 1 && A(x, y, 27, 37)) l.set(x, y, C.brass[x < c ? 3 : 2]); }));
    f.each((x, y) => {
        if (y > GS - 2 || !A(x, y, 24.6, 37)) return;
        const X = x + 0.5 - c, Y = (y - 40) * 0.86, r = Math.hypot(X, Y), a = Math.atan2(Y, X), s = Math.sin(a * 3 + Math.log(r + 3) * 4.4 - t * Math.PI * 2);
        const v = 2.1 + s * 0.9 + Math.max(0, 1 - r / 13) * 2.4 - Math.max(0, (r - 20) / 10); f.set(x, y, GLOW[Math.max(0, Math.min(4, Math.round(v)))]);
    });
    for (let i = 0; i < 7; i++) { const k = (t + i / 7) % 1, a = i * 2.4 + k * 2; f.rect(c + Math.cos(a) * 24 * (1 - k), 42 + Math.sin(a) * 26 * (1 - k), k < 0.6 ? 2 : 1, k < 0.6 ? 2 : 1, '#ffffff'); }
    // two folded-back leaves
    for (const s of [0, 1]) f.part((l) => { for (let y = 20; y < GS - 1; y++) for (let i = 0; i < 6; i++) { const x = s ? GS - 14 - i + 1 : 12 + i; if (A(x, y, 26, 37)) l.set(x, y, y === 34 || y === 58 ? C.steel[2] : C.wood[i % 3 === 2 ? 0 : i < 3 ? 2 : 1]); } });
    // keystone: a brass bean
    f.part((l) => { l.ball(c, 5, 7, 5.4, C.brass, 0.08); for (let i = -5; i < 5; i++) l.set(c + i, 5 + Math.sin(i * 0.7), C.brass[0]); });
    return f.render();
}
export const gateSheet = () => sheet(Array.from({ length: 8 }, (_, i) => gate(i / 8)), 4);

// ---------------- BATTLE ROOMS (144x132, floor line at y 92) ----------------
const RW = 144, RH = 132, FL = 90;
function room(o) {
    const f = new Px(RW, RH), r = o.wall;
    wall(f, 0, 0, RW, FL, r, 14, 8, o.seed);
    f.each((x, y, c) => { const d = y - 14 - 12 * Math.cos((x - 72) / 34); if (d < 0 && (d < -7 || (x + y) % 2)) f.set(x, y, r[0]); else if (y < FL && y > FL - 8 && (x + y) % 2) f.set(x, y, r[1]); else if (c) f.set(x, y, c); });
    // stage door in the back wall, the one the player came for
    f.part((l) => l.each((x, y) => { const q = y >= 46 ? Math.abs(x + 0.5 - 72) : Math.hypot(x + 0.5 - 72, y - 46); if (y >= FL || q > 20) return; const k = y < 46 ? ((Math.atan2(y - 46, x + 0.5 - 72) + Math.PI) / Math.PI) * 9 : y / 6; l.set(x, y, q < 14.5 ? o.glow[Math.max(1, Math.min(4, Math.floor(4.6 - Math.hypot(x - 72, (y - 66) / 1.5) / 5)))] : k % 1 < 0.14 ? r[0] : o.trim[Math.floor(k) % 2 ? 2 : 3]); }));
    for (let i = 0; i < 4; i++) f.rect(72 - 12 + i * 8, 34 + Math.abs(i - 1.5) * 3, 1, FL - 34 - Math.abs(i - 1.5) * 3, LINE); f.rect(58, 56, 28, 1, LINE).rect(58, 72, 28, 1, LINE);
    for (const x of [-3, 129]) f.part((l) => { for (let y = 4; y < FL + 3; y++) for (let i = 0; i < 18; i++) l.set(x + i, y, y % 13 === 0 ? r[0] : o.trim[i < 5 ? 3 : i < 12 ? 2 : 1]); l.rect(x - 2, 14, 22, 4, o.trim[3]).rect(x - 2, FL - 3, 22, 7, o.trim[2]).rect(x - 2, FL - 3, 22, 1, o.trim[4]); });
    // flagstones in perspective, brighter where the door light lands
    for (let y = FL; y < RH; y++) for (let x = 0; x < RW; x++) { const k = (y - FL) / (RH - FL), u = (x - 72) / (0.7 + k * 0.9), z = Math.pow(k, 0.7) * 5, a = Math.floor(u / 17 + (Math.floor(z) % 2) * 0.5), e = Math.abs(u / 17 + (Math.floor(z) % 2) * 0.5 - a) < 0.05 || z % 1 < 0.13; const lit = Math.abs(x - 72) < 13 + k * 26 && k < 0.62; let c = o.floor[e ? 0 : h(a, Math.floor(z), o.seed) > 0.5 ? 2 : 1]; if (lit && !e) c = k < 0.3 || (x + y) % 2 ? o.floor[3] : c; if (y === FL) c = o.floor[4]; f.set(x, y, c); }
    o.props(f);
    for (const x of [32, 111]) torch(f, x, 42, o.flame ?? C.ember);
    return f.render();
}
const barrel = (f, x, y, s = 1) => f.part((l) => l.each((X, Y) => { const v = (Y - y) / (18 * s), w = (6.6 + Math.sin(v * Math.PI) * 1.8) * s, u = (X + 0.5 - x) / w; if (v < 0 || v > 1 || Math.abs(u) > 1) return; const q = Math.round((Y - y) / s); l.set(X, Y, q === 4 || q === 13 ? C.steel[u < 0 ? 3 : 1] : Math.floor((u + 1) * 4) % 2 ? C.wood[u > 0.5 ? 1 : 2] : C.wood[u > 0.4 ? 1 : 3]); }));
const sack = (f, x, y, col = C.bean) => { f.part((l) => { l.ball(x, y, 9, 8, C.paper, -0.14); l.rect(x - 4, y - 10, 8, 4, C.paper[1]); }); f.ball(x - 1, y + 1, 2.6, 3.2, col, 0.1); };
const vine = (f, x, n, r = C.cloth) => { for (let i = 0; i < n; i++) { const X = x + Math.sin(i * 0.5 + x) * 2; f.set(X, i, r[1]).set(X + 1, i, r[2]); if (i % 4 === 2) f.rect(X + (i % 8 < 4 ? 2 : -2), i, 2, 2, r[3]); } };
const BLUE = { wall: [NIGHT[0], NIGHT[1], NIGHT[2], NIGHT[3], NIGHT[4]], trim: C.stone, floor: [NIGHT[0], '#1c4090', '#2458b4', '#2f86d8', '#7cdcff'], glow: GLOW };
export const BATTLE = {
    bg_battle: () => room({ ...BLUE, seed: 1, props: (f) => { barrel(f, 24, 80); barrel(f, 118, 82); } }),
    // coffee store
    bg_battle_meadow: () => room({ ...BLUE, seed: 2, props: (f) => { sack(f, 24, 90); sack(f, 38, 94); barrel(f, 121, 78); barrel(f, 108, 82, 0.9); for (let i = 0; i < 9; i++) f.rect(46 + i * 7 - (i % 3) * 3, 97 + (i % 4), 2, 1, C.bean[3]); } }),
    // flooded tea grotto
    bg_battle_forest: () => room({ wall: ['#06222c', '#0b3540', '#125054', '#1b6e66', '#2c927c'], trim: ['#082c36', '#104a50', '#1a6c68', '#2a9484', '#5cd0a8'], floor: ['#06222c', '#14585c', '#1a7470', '#26a48c', '#8cf0c0'], glow: GLOW, seed: 3, props: (f) => { for (const [x, n] of [[18, 34], [26, 22], [50, 18], [96, 24], [120, 38], [127, 26]]) vine(f, x, n); for (const [x, y, s] of [[22, 90, 1], [30, 93, 0.7], [118, 91, 1]]) { f.part((l) => l.rect(x - 1, y - 6 * s, 4, 8 * s, C.paper[2])); f.part((l) => l.ball(x + 1, y - 7 * s, 7 * s, 5 * s, C.teal, 0.12)); f.set(x - 1, y - 9 * s, '#ffffff').set(x + 3, y - 7 * s, '#ffffff'); } } }),
    // broth kitchen
    bg_battle_barren: () => room({ wall: ['#1a0e38', '#2a1854', '#402674', '#5a3a98', '#7c58c0'], trim: ['#24124a', '#402070', '#643498', '#9050c4', '#c48cf0'], floor: ['#1a0e38', '#44307c', '#583e98', '#7c5cc8', '#d0a8ff'], glow: ['#7a2410', '#c84818', '#ff8a2c', '#ffc94a', '#fff6c8'], seed: 4, props: (f) => { const pot = (x, y) => { f.part((l) => { l.ball(x, y, 11, 9, C.steel, -0.22); l.rect(x - 11, y - 6, 22, 3, C.steel[3]); }); f.rect(x - 8, y - 7, 16, 1, '#ffc94a'); f.rect(x - 7, y + 8, 14, 3, C.ember[1]).rect(x - 4, y + 8, 8, 2, C.ember[3]); }; pot(25, 86); pot(119, 88); for (const [x, l] of [[44, 13], [52, 17], [92, 16], [100, 12]]) { f.rect(x, 0, 1, l, C.steel[1]); f.part((q) => q.ball(x, l + 4, 3.4, 5, C.pork)); } } }),
    // the great oven
    bg_battle_volcano: () => room({ wall: ['#260a24', '#401232', '#641c3c', '#8c2c42', '#bc4a48'], trim: ['#34102c', '#5c1c3a', '#8c2f42', '#c45048', '#f88c5c'], floor: ['#260a24', '#5a1c3a', '#782844', '#b44848', '#ffa468'], glow: ['#a8281e', '#ee5a1c', '#ffa62e', '#ffd860', '#fffbd0'], seed: 5, props: (f) => { for (let x = 0; x < RW; x++) { const y = 121 + Math.sin(x * 0.2) * 2 + Math.sin(x * 0.07) * 2; if (Math.abs(x - 72) > 52) { f.rect(x, y, 1, RH - Math.floor(y), C.ember[1]).set(x, y, C.ember[3]).set(x, y + 1, C.ember[2]); } } barrel(f, 25, 80); f.part((l) => { l.rect(110, 78, 18, 4, C.wood[2]); for (let i = 0; i < 3; i++) l.ball(114 + i * 5, 76, 3, 2.6, C.crust, 0.1); l.rect(112, 82, 3, 14, C.wood[1]).rect(124, 82, 3, 14, C.wood[1]); }); } })
};

/** Loading story: falling down the well between the cafe and the dungeon. Loops over `n` frames. */
export const WELL = { w: 90, h: 160, n: 8 };
export function well(t) {
    const f = new Px(WELL.w, WELL.h), R = ['#0a0d2c', '#141650', '#24227a', '#3c36a4', '#6a5cd0'];
    f.each((x, y) => {
        const dx = x + 0.5 - 45, dy = (y + 0.5 - 74) * 0.82, r = Math.hypot(dx, dy) + 0.01, depth = Math.log(r) * 3.4 - t * 2, ring = Math.floor(depth), v = depth - ring;
        const turn = (Math.atan2(dy, dx) / Math.PI + 1) * 7 + (((ring % 2) + 2) % 2) * 0.5, u = turn - Math.floor(turn), even = ((ring % 2) + 2) % 2;
        if (r < 11 + Math.sin(turn * 2.7) * 0.8) { f.set(x, y, r < 5 ? GLOW[4] : r < 8 ? GLOW[3] : GLOW[2]); return; }
        // masonry rings: mortar, a lit inner lip, faces that darken toward the rim
        const fog = r < 17 ? 1 : 0, far = r > 62 ? 1 : 0;
        let k = (even ? 2 : 3) - far; if (v < 0.13 || u < 1.6 / Math.max(6, r)) k = 0; else if (v < 0.27) k = 4 - far; else if (v > 0.82) k = 1;
        f.set(x, y, fog ? GLOW[k > 2 ? 1 : 0] : R[Math.max(0, k)]);
    });
    return f;
}
