/** Painted pixel backdrops: Title cafe, Order Board wall and five battle vistas. */
import { Fig, M, INK, blank, blit, rgb, noise, lerp, ell, box, poly, cap, tube, uni, ring, smin } from './core.mjs';
import { R } from './ramps.mjs';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
class Paint {
    constructor(w, h) { Object.assign(this, blank(w, h)); }
    px(x, y, c) { x |= 0; y |= 0; if (c && x >= 0 && y >= 0 && x < this.w && y < this.h) this.data.set([...rgb(c), 255], (y * this.w + x) * 4); }
    each(x0, y0, w, h, fn) { for (let y = Math.max(0, y0); y < Math.min(this.h, y0 + h); y++) for (let x = Math.max(0, x0); x < Math.min(this.w, x0 + w); x++) this.px(x, y, fn(x, y)); return this; }
    rect(x, y, w, h, c) { return this.each(x, y, w, h, () => c); }
    /** Banded gradient with a thin dithered seam between bands. */
    grad(x, y, w, h, cols, soft = 0.3) {
        return this.each(x, y, w, h, (X, Y) => {
            const v = ((Y - y) / h) * cols.length, i = Math.floor(v), f = v - i;
            const k = f > 1 - soft && (f - 1 + soft) / soft / 2 > BAYER[(Y & 3) * 4 + (X & 3)] ? 1 : 0;
            return cols[Math.min(cols.length - 1, i + k)];
        });
    }
    ell(cx, cy, rx, ry, c) { return this.each(Math.floor(cx - rx), Math.floor(cy - ry), Math.ceil(rx * 2 + 2), Math.ceil(ry * 2 + 2), (x, y) => (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1 ? c : null)); }
    /** Blends a colour over what is already painted; used for stepped light pools. */
    tint(x0, y0, w, h, hex, fn) {
        const c = rgb(hex);
        for (let y = Math.max(0, y0 | 0); y < Math.min(this.h, y0 + h); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(this.w, x0 + w); x++) {
            const a = fn(x, y); if (a <= 0) continue;
            const i = (y * this.w + x) * 4; for (let k = 0; k < 3; k++) this.data[i + k] = Math.round(lerp(this.data[i + k], c[k], a));
        }
        return this;
    }
    glow(cx, cy, r, hex, a) { return this.tint(cx - r, cy - r, r * 2, r * 2, hex, (x, y) => { const d = Math.hypot(x - cx, y - cy) / r; return d > 1 ? 0 : a * Math.ceil((1 - d) * 4) / 4; }); }
    fig(f, x = 0, y = 0, o) { blit(this, f.render(o), x, y); return this; }
}
const at = (x, y) => new M().t(x, y);
const shade = (h, k) => '#' + rgb(h).map((v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))).toString(16).padStart(2, '0')).join('');

function planks(p, x, y, w, h, cols, { ph = 16, seed = 1, vertical = false } = {}) {
    return p.each(x, y, w, h, (X, Y) => {
        const u = vertical ? Y - y : X - x, v = vertical ? X - x : Y - y, row = Math.floor(v / ph), q = v % ph;
        const shift = Math.floor(noise(row * 7.3, seed, 5) * 90), seg = Math.floor((u + shift) / 88), e = (u + shift) % 88;
        if (q === ph - 1 || e === 0) return cols[0];
        const base = noise(row * 3.1 + seg * 5.7, seed * 2.3, 9);
        const g = noise(u * 0.055 + row * 11, v * 0.6, seed + 20);
        if (q === 0) return cols[4];
        return cols[g > 0.76 ? 1 : g < 0.2 ? 3 : base > 0.55 ? 2 : base > 0.3 ? 2 : 1];
    });
}
function jar(f, x, y, mat, s = 1) { const m = at(x, y).s(s); f.add(m, box(0, 0, 7, 9, 2.4), R.glass, { r: 7 }); f.add(m, box(0, 1.8, 5.6, 6.4, 1.6), mat, { r: 6 }); f.add(m, box(0, -10, 6, 2, 0.8), R.wood, { r: 3 }); f.add(m, cap(-4.4, -4, 0.7, -4.4, 3, 0.7), '#ffffff'); }
function lamp(p, x, y, len) {
    p.rect(x, y, 1, len, INK); p.glow(x, y + len + 12, 64, '#ffb347', 0.2);
    const f = new Fig(48, 34), m = at(24, 12);
    f.add(m.t(0, 9), ell(0, 0, 6, 5), R.gold, { tone: 0.5 }); f.add(m, poly([[-4, -8], [4, -8], [16, 6], [-16, 6]], 1.4), R.green, { r: 8, spec: 0.6 }); f.add(m, box(0, 6.6, 17, 1.3, 0.6), R.gold, { tone: 0.2 }); f.add(m, box(0, -10, 2.4, 2.4, 0.6), R.gold);
    p.fig(f, x - 24, y + len - 2);
}
function plant(f, x, y, s = 1, seed = 0) {
    const m = at(x, y).s(s);
    for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.12 + (i / 8) * 0.76), l = 15 + ((i * 7 + seed) % 5) * 2.4, X = Math.cos(a) * l, Y = Math.sin(a) * l; f.add(m.t(X * 0.72, Y * 0.72 - 6).r((a * 180) / Math.PI), ell(0, 0, 8.4, 3.2), i % 2 ? R.leaf : R.green, { r: 3 }); }
    f.add(m, poly([[-8, -5], [8, -5], [6, 8], [-6, 8]], 1), R.crust, { r: 7, tone: -0.1 }); f.add(m, box(0, -5.4, 9.4, 2, 0.8), R.crust, { tone: 0.12 });
}

// ---------------- TITLE (360x800, the middle 640 rows are the safe composition) ----------------
export function title() {
    const p = new Paint(360, 800), Y = 80;
    // Upper wall + ceiling
    planks(p, 0, 0, 360, Y + 262, ['#1a1024', '#2a1a35', '#33203f', '#3c2749', '#452e52'], { ph: 24, vertical: true, seed: 3 });
    p.rect(0, 0, 360, Y + 8, '#1c1013');
    for (let x = 12; x < 360; x += 56) { p.rect(x, 0, 20, Y + 22, '#4a2519'); p.rect(x, 0, 3, Y + 22, '#6d3b25'); p.rect(x + 17, 0, 3, Y + 22, '#331711'); p.rect(x, Y + 20, 20, 2, INK); }
    p.rect(0, Y + 8, 360, 9, '#5b2f1e'); p.rect(0, Y + 8, 360, 2, '#8a4c2d'); p.rect(0, Y + 16, 360, 2, INK);
    // Wainscot
    planks(p, 0, Y + 262, 360, 96, ['#24110f', '#3f2019', '#4a271d', '#57301f', '#6b3d27'], { ph: 18, vertical: true, seed: 6 });
    // Arched night window
    const wx = 112, wt = Y + 130, wb = Y + 318, wr = 76;
    const inside = (x, y, g) => { const top = wt + wr - 8; return Math.abs(x - wx) < wr - g && y < wb - g && (y > top || Math.hypot(x - wx, (y - top) * 1.12) < wr - g); };
    p.each(wx - 80, wt - 12, 160, 216, (x, y) => {
        if (!inside(x, y, 0)) return null;
        if (!inside(x, y, 2)) return INK;
        if (!inside(x, y, 9)) return !inside(x, y, 4) ? '#a35f38' : !inside(x, y, 7) ? '#7a4326' : '#4a2519';
        const k = (y - wt) / 190; const cols = ['#0e1a45', '#14265c', '#1c3a78', '#2b5391', '#4a70a6', '#8a86b0'];
        const v = k * 6, i = Math.min(5, Math.floor(v)); let c = cols[Math.min(5, i + (v - i > 0.7 && BAYER[(y & 3) * 4 + (x & 3)] < (v - i - 0.7) * 1.6 ? 1 : 0))];
        const far = wb - 58 + Math.sin(x * 0.07) * 9 + noise(x * 0.12, 2, 1) * 14; if (y > far) c = '#24366b';
        const bx = Math.floor(x / 11), roof = wb - 24 - Math.floor(noise(bx * 3.3, 7, 4) * 30);
        if (y > roof) { c = '#131a3d'; if (x % 11 > 2 && x % 11 < 6 && (y - roof) % 9 > 3 && (y - roof) % 9 < 7 && noise(bx, Math.floor((y - roof) / 9), 6) > 0.42) c = '#ffc04a'; }
        else if (y < far - 6 && noise(x * 3.7, y * 3.1, 11) > 0.985) c = '#ffffff';
        return c;
    });
    p.ell(wx + 38, wt + 40, 14, 14, '#fff0b8'); p.ell(wx + 33, wt + 36, 12, 12, '#0e1a45'); p.glow(wx + 38, wt + 40, 34, '#fff0b8', 0.14);
    p.each(wx - 1, wt - 6, 4, 206, (x, y) => (inside(x, y, 9) ? (x === wx - 1 ? '#a35f38' : '#5b2f1e') : null)); p.each(wx - 70, wt + 84, 140, 4, (x, y) => (inside(x, y, 9) ? (y === wt + 84 ? '#a35f38' : '#5b2f1e') : null));
    // Wainscot rails
    p.rect(190, Y + 256, 170, 8, '#7a4326'); p.rect(190, Y + 256, 170, 2, '#c07a45'); p.rect(190, Y + 263, 170, 2, INK);
    p.rect(0, Y + 256, 36, 8, '#7a4326'); p.rect(0, Y + 256, 36, 2, '#c07a45'); p.rect(0, Y + 263, 36, 2, INK);
    p.rect(wx - 84, wb - 2, 168, 9, '#8a4c2d'); p.rect(wx - 84, wb - 2, 168, 2, '#d08a50'); p.rect(wx - 84, wb + 6, 168, 2, INK);
    // Shelves with ingredients
    const shelf = (y, x = 200, w = 152) => { p.rect(x, y, w, 7, '#8a4c2d'); p.rect(x, y, w, 2, '#d08a50'); p.rect(x, y + 6, w, 2, INK); for (const q of [x + 12, x + w - 18]) p.rect(q, y + 8, 6, 8, '#4a2519'); p.tint(x, y + 8, w, 7, '#000000', () => 0.28); };
    shelf(Y + 168); shelf(Y + 220);
    const f = new Fig(170, 120);
    jar(f, 14, 34, R.bean); jar(f, 34, 34, R.matcha); jar(f, 54, 34, R.cream); jar(f, 74, 34, R.gold); plant(f, 104, 37, 0.86, 2); jar(f, 134, 34, R.red);
    const cup = (x, y, r) => { const m = at(x, y); f.add(m, ring(ell(6.4, -0.4, 3, 3.2), 1), r); f.add(m, poly([[-6, -5], [6, -5], [4.6, 5], [-4.6, 5]], 1), r, { r: 6, spec: 0.6 }); };
    cup(12, 90, R.cloth); cup(30, 90, R.red); cup(12, 79, R.blue);
    const bag = (x, y, r) => { const m = at(x, y); f.add(m, poly([[-9, -13], [9, -13], [10, 11], [-10, 11]], 1), r, { r: 8 }); f.add(m, box(0, -11, 9.6, 2.2, 0.6), r, { tone: -0.24 }); f.add(m, box(0, 1.6, 5.6, 5, 1), R.cream, { r: 20 }); f.add(m.r(24), ell(1, 1.4, 2, 3), R.coffee[2]); };
    bag(116, 84, R.tan); bag(138, 84, R.crust);
    p.fig(f, 200, Y + 124);
    lamp(p, 46, Y + 17, 14); lamp(p, 314, Y + 17, 14); p.glow(270, Y + 200, 120, '#ff9b45', 0.13);
    // Floor (seen only below the counter on tall screens)
    planks(p, 0, Y + 500, 360, 220, ['#1b0d0c', '#341a14', '#40211a', '#4b281d', '#5a3224'], { ph: 18, seed: 9 });
    // Counter: full-width top, panelled front that carries the featured order and the CTA
    const ct = Y + 346;
    p.rect(0, ct - 2, 360, 2, INK); p.grad(0, ct, 360, 12, ['#ffb27a', '#e5774b', '#d2593a', '#c04a35'], 0.2); p.rect(0, ct, 360, 2, '#ffd2a0'); p.rect(0, ct + 12, 360, 7, '#8c2d27'); p.rect(0, ct + 18, 360, 2, INK);
    for (let i = 0; i < 26; i++) p.rect((i * 53) % 350, ct + 3 + ((i * 5) % 7), 8 + (i % 4) * 5, 1, i % 2 ? '#f39a68' : '#c04a35');
    planks(p, 0, ct + 20, 360, 196, ['#2a1310', '#4a271d', '#57301f', '#633824', '#7a4a2e'], { ph: 24, vertical: true, seed: 12 });
    p.tint(0, ct + 20, 360, 10, '#000000', (x, y) => 0.42 - (y - ct - 20) * 0.04);
    p.rect(0, ct + 206, 360, 12, '#3a1b16'); p.rect(0, ct + 206, 360, 2, '#8a4c2d'); p.rect(0, ct + 218, 360, 3, INK); p.tint(0, ct + 221, 360, 14, '#000000', (x, y) => 0.4 - (y - ct - 221) * 0.026);
    // Cup and till beans on the counter
    const g = new Fig(80, 44), m = at(52, 26);
    g.add(m, ell(0, 9, 17, 4), R.cloth, { tone: -0.08 }); g.add(m, ring(ell(11, 0, 4.6, 5), 1.7), R.cloth); g.add(m, smin(3, poly([[-11, -8], [11, -8], [9, 5], [-9, 5]], 1.4), ell(0, 5, 8.6, 4)), R.cloth, { r: 9, spec: 1 }); g.add(m, ell(0, -8.4, 11.6, 3.2), R.cloth, { tone: 0.2 }); g.add(m, ell(0, -8, 9.8, 2.2), R.coffee, { tone: 0.3, r: 20 });
    for (const [x, y, r] of [[8, 34, 20], [16, 37, -30], [24, 34, 60]]) { g.add(at(x, y).r(r), ell(0, 0, 4.6, 3.2), R.coffee, { tone: 0.14 }); g.add(at(x, y).r(r), tube([[-3.6, 0.4], [0, -0.4], [3.6, 0.4]], 0.5), R.coffee[0]); }
    p.fig(g, 276, ct - 30);
    return p;
}

// ---------------- ORDER BOARD (360x800) ----------------
export function board() {
    const p = new Paint(360, 800);
    planks(p, 0, 0, 360, 800, ['#24110f', '#3d2019', '#45251c', '#4e2b20', '#5a3425'], { ph: 40, vertical: true, seed: 21 });
    for (let i = 0; i < 9; i++) for (const y of [120, 330, 560]) { p.rect(i * 40 + 4, y + ((i * 37) % 60), 2, 2, '#1b0d0c'); p.rect(i * 40 + 33, y + ((i * 37) % 60), 2, 2, '#1b0d0c'); }
    p.tint(0, 0, 360, 800, '#ff9b45', (x, y) => Math.max(0, Math.ceil((1 - Math.hypot(x - 180, (y - 190) * 0.8) / 220) * 5) / 5) * 0.15);
    p.tint(0, 0, 360, 800, '#000000', (x) => (x < 8 || x > 351 ? 0.34 : x < 16 || x > 343 ? 0.16 : 0));
    return p;
}

// ---------------- BATTLE VISTAS (360x320, ground line at y=226) ----------------
const GY = 226;
const ridge = (seed, base, amp, f) => (x) => base - amp * (noise(x * f, seed * 9.1, seed) * 0.7 + noise(x * f * 3.1, seed * 5.3, seed + 3) * 0.3);
function cloud(p, x, y, s, cols) { for (const [k, c] of [[2, cols[0]], [0, cols[1]], [-2, cols[2]]]) for (const [dx, dy, r] of [[-20, 2, 10], [-8, -4, 14], [8, -7, 16], [22, 0, 11]]) { const R1 = (r + (k < 0 ? -4 : 0)) * s; p.each(Math.floor(x + dx * s - R1), Math.floor(y + dy * s - R1), Math.ceil(R1 * 2 + 1), Math.ceil(R1 * 2 + 1), (X, Y) => (Math.hypot(X - x - dx * s, Y - y - dy * s - k) < R1 && Y < y + 7 * s + k ? c : null)); } }
function peak(p, cx, top, base, half, c) {
    p.each(cx - half, top, half * 2, base - top, (x, y) => {
        const k = (y - top) / (base - top), wob = (noise(y * 0.22, cx, 2) - 0.5) * 9, w = half * k + 1, d = x - cx;
        if (Math.abs(d) > w + wob * k) return null;
        const mid = (noise(y * 0.16, cx * 1.7, 8) - 0.5) * 16 * Math.min(1, k * 3), lit = d < mid;
        const snow = c.snow && y - top < (base - top) * 0.3 + noise(x * 0.24, cx, 5) * 16 - 8;
        if (snow) return lit ? c.snow[0] : c.snow[1];
        const n = noise(x * 0.1 + y * 0.12, y * 0.2, 4);
        return lit ? (n > 0.62 ? c.rock[0] : c.rock[1]) : n > 0.66 ? c.rock[1] : c.rock[2];
    });
}
function hills(p, fn, cols, bottom = GY) { p.each(0, 60, 360, bottom - 60, (x, y) => { const t = fn(x); if (y < t) return null; const d = y - t; return d < 2 ? cols[0] : d < 8 + noise(x * 0.12, 3, 6) * 12 ? cols[1] : noise(x * 0.09, y * 0.16, 7) > 0.66 ? cols[3] : cols[2]; }); }
function pine(p, x, y, h, c) { for (let j = 0; j < h; j++) { const k = j / h, tier = (k * 4) % 1, w = (1.6 + k * h * 0.24) * (0.62 + tier * 0.5); for (let d = -Math.round(w); d <= Math.round(w); d++) p.px(x + d, y - h + j, d < -w * 0.25 ? c[0] : d < w * 0.4 ? c[1] : c[2]); } p.rect(x - 1, y, 3, 4, c[3]); }
function bush(p, x, y, r, c) { for (const [dx, dy, k] of [[-r * 0.8, 1, 0.66], [r * 0.8, 1, 0.66], [0, -r * 0.24, 1]]) { p.ell(x + dx, y + dy, r * k, r * k * 0.86, c[2]); p.ell(x + dx - 1, y + dy - 1, r * k * 0.86, r * k * 0.7, c[1]); p.ell(x + dx - r * k * 0.24, y + dy - r * k * 0.3, r * k * 0.44, r * k * 0.32, c[0]); } }
function ground(p, c, { tufts, pebbles = '#00000000', seed = 1, edge = 6 } = {}) {
    p.each(0, GY, 360, 320 - GY, (x, y) => {
        const e = GY + edge + Math.floor(noise(x * 0.22, seed, 2) * 6), k = (y - GY) / (320 - GY);
        if (y === GY) return c.grass[0]; if (y < e) return y < e - 3 ? c.grass[1] : c.grass[2]; if (y < e + 2) return c.soil[4];
        const n = noise(x * 0.055, y * 0.16, seed + 4), i = k < 0.28 ? 0 : k < 0.62 ? 1 : 2; return c.soil[Math.min(3, i + (n > 0.64 ? 1 : 0))];
    });
    // A lighter "ring" where the fight happens
    p.tint(0, GY + 16, 360, 60, c.light, (x, y) => { const d = Math.hypot((x - 180) / 168, (y - GY - 44) / 25); return d < 0.82 ? 0.16 : d < 1 ? 0.08 : 0; });
    for (let i = 0; i < 44; i++) { const x = Math.floor(noise(i * 7.31, seed, 41) * 420 - 30), y = GY + 14 + Math.floor(noise(i * 5.17, seed, 57) * 82), w = 3 + (i % 4); p.rect(x, y, w, 2, c.soil[4]); p.rect(x, y - 1, w - 1, 1, pebbles); }
    if (tufts) for (let i = 0; i < 60; i++) { const x = Math.floor(noise(i * 9.7, seed, 23) * 440 - 40), h = 2 + (i % 4); p.rect(x, GY - h, 1, h, c.grass[i % 2]); if (i % 6 === 0) { p.rect(x, GY - h - 2, 2, 2, tufts[i % tufts.length]); } }
}
const foliage = (p, c, n = 7) => { for (const s of [0, 1]) for (let i = 0; i < n; i++) { const x = s ? 360 - i * 9 : i * 9, y = 2 + (n - i) * 5 - i * 2; p.ell(x, y - 8, 13, 9, c[2]); p.ell(x - 2, y - 10, 9, 6, c[1]); } };
/** Giant coffee-world props ties every biome back to the cafe theme. */
function giantCup(p, x, y, s, ramp, coffee = R.coffee) { const f = new Fig(110, 90), m = at(50, 52).s(s); f.add(m, ring(ell(22, -2, 9, 10), 3), ramp); f.add(m, smin(4, poly([[-22, -17], [22, -17], [17, 12], [-17, 12]], 2), ell(0, 11, 16, 7)), ramp, { r: 16 }); f.add(m, ell(0, -18, 23, 6), ramp, { tone: 0.18 }); f.add(m, ell(0, -17.4, 19.6, 4.2), coffee, { tone: 0.24, r: 40 }); p.fig(f, x - 50, y - 52, { outline: true }); }
function signpost(p, x, y) { const f = new Fig(46, 50), m = at(22, 44); f.add(m, cap(0, 2, 2, 0, -36, 2), R.wood); f.add(m.t(1, -29).r(-4), poly([[-14, -6], [10, -6], [16, 0], [10, 6], [-14, 6]], 0.6), R.wood, { r: 5, tone: 0.08 }); f.add(m.t(-2, -29).r(20), ell(0, 0, 2.6, 3.8), R.coffee[1]); p.fig(f, x - 22, y - 44); }

export const BATTLE = {
    bg_battle_meadow: () => {
        const p = new Paint(360, 320); p.grad(0, 0, 360, GY, ['#2f7fd6', '#3f95e3', '#58abed', '#7cc2f3', '#a5d9f6', '#cdeef6', '#f3f7dc']);
        p.glow(292, 44, 74, '#fff6c8', 0.34); p.ell(292, 44, 15, 15, '#fffbe0');
        cloud(p, 70, 50, 1.25, ['#8fc0e8', '#dff1fb', '#ffffff']); cloud(p, 206, 32, 0.9, ['#8fc0e8', '#dff1fb', '#ffffff']); cloud(p, 330, 92, 0.8, ['#9fd0ee', '#e6f5fb', '#ffffff']);
        const rk = { snow: ['#ffffff', '#c3dcf0'], rock: ['#8fa9cf', '#7590bb', '#5871a0'] }; peak(p, 60, 96, 200, 84, rk); peak(p, 190, 84, 200, 98, rk); peak(p, 312, 104, 200, 80, rk); p.tint(0, 150, 360, 50, '#cdeef6', (x, y) => Math.floor((y - 150) / 10) * 0.1);
        hills(p, ridge(2, 194, 34, 0.012), ['#8fd06c', '#5fb05c', '#4a9a57', '#3f8b52']); for (let i = 0; i < 9; i++) pine(p, 12 + i * 44, 206 + (i % 3) * 3, 18 + (i % 3) * 5, ['#57a757', '#3b8a50', '#2b6e48', '#5b3323']);
        hills(p, ridge(5, 226, 30, 0.016), ['#c6ec7a', '#93d45c', '#74bf4e', '#62ad48']); giantCup(p, 262, 204, 0.8, R.cloth);
        for (const [x, r] of [[26, 13], [142, 11], [338, 14], [212, 9]]) bush(p, x, GY - 5, r, ['#b9e86c', '#6dbb49', '#3d8c45']); signpost(p, 178, GY + 2);
        ground(p, { grass: ['#d3f07f', '#8ccd52', '#4f9a45'], soil: ['#a8714a', '#996343', '#87543c', '#754635', '#5f372d'], light: '#ffdca0' }, { tufts: ['#ffffff', '#ffd23f', '#ff8fb0'], pebbles: '#c8936a', seed: 3 }); return p;
    },
    bg_battle_forest: () => {
        const p = new Paint(360, 320); p.grad(0, 0, 360, GY, ['#0f3a3f', '#16504a', '#216a55', '#358a62', '#5cab74', '#94ca8c', '#cfe6ae']); p.glow(186, 128, 110, '#f6ffcf', 0.34);
        const trunk = (x, w, c, top = 0) => { p.each(x, top, w, GY - top, (X, Y) => { const d = (X - x) / w, n = noise(X * 0.5, Y * 0.06, x); return d < 0.14 ? c[0] : d < 0.55 ? (n > 0.66 ? c[2] : c[1]) : n > 0.6 ? c[3] : c[2]; }); for (let k = 0; k < 10; k++) { p.rect(x - k, GY - 10 + k, w + k * 2, 1, c[2]); } };
        for (let i = 0; i < 11; i++) trunk(8 + i * 34 + ((i * 13) % 9), 7, ['#6aa883', '#4c8a6d', '#417a63', '#386d5a']);
        p.tint(0, 60, 360, 166, '#cfe6ae', (x, y) => 0.08 + Math.floor((y - 60) / 40) * 0.05);
        for (let i = 0; i < 6; i++) trunk(20 + i * 66 - (i % 2) * 14, 14, ['#4f7f58', '#35614a', '#294e40', '#1f3f37']);
        p.tint(0, 40, 360, 186, '#fff9c4', (x, y) => ((x + y * 0.5) % 120 < 26 && noise(x * 0.02, 1, 3) > 0.35 ? 0.13 : 0));
        hills(p, ridge(4, 228, 24, 0.02), ['#a6dc76', '#5fa95a', '#428a50', '#37784a']); trunk(-14, 44, ['#7d6a4a', '#57452f', '#433426', '#33271f']); trunk(330, 46, ['#7d6a4a', '#57452f', '#433426', '#33271f']);
        for (const [x, r] of [[56, 15], [120, 10], [236, 12], [308, 16]]) bush(p, x, GY - 6, r, ['#a4dc6a', '#4f9f4b', '#25663f']);
        for (const [x, y, s] of [[88, 224, 1], [276, 226, 1.3], [160, 226, 0.8]]) { const f = new Fig(30, 30), m = at(15, 24).s(s); f.add(m, cap(0, 0, 2.6, 0, -7, 2), R.cream); f.add(m.t(0, -8), poly([[-8, 1], [-5, -5], [0, -7], [5, -5], [8, 1]], 1), R.red, { r: 6, spec: 0.7 }); f.add(m.t(-3, -11), ell(0, 0, 1.4), '#ffffff'); f.add(m.t(3, -10), ell(0, 0, 1.2), '#ffffff'); p.fig(f, x - 15, y - 24); }
        foliage(p, ['#4f9f4b', '#1f5a3a', '#123f33'], 11);
        ground(p, { grass: ['#b8e878', '#63ab50', '#2f7443'], soil: ['#6b5340', '#5c4538', '#4c3830', '#3f2e2a', '#2d2121'], light: '#e8f0a0' }, { tufts: ['#fff6b0', '#9fe8ff'], pebbles: '#84694f', seed: 7 }); return p;
    },
    bg_battle_barren: () => {
        const p = new Paint(360, 320); p.grad(0, 0, 360, GY, ['#6a3a78', '#97497c', '#c95f72', '#ec8363', '#f9ab63', '#fdd083', '#fff0b8']); p.glow(150, 164, 104, '#fff6c8', 0.4); p.ell(150, 166, 26, 26, '#fff6d0');
        cloud(p, 286, 56, 1.1, ['#b1557c', '#e98f7e', '#ffc299']); cloud(p, 62, 36, 0.8, ['#8c4a80', '#c96a7c', '#ee9a80']);
        const mesa = (x, w, top, c) => p.each(x, top, w, GY - top, (X, Y) => { const s = Math.min(X - x, x + w - X), sl = (Y - top) * 0.16 + noise(Y * 0.2, x, 1) * 5; if (s < 9 - sl) return null; const d = (X - x) / w; if (Y < top + 3) return c[0]; return (Y - top) % 17 < 3 ? c[3] : d < 0.36 ? c[1] : c[2]; });
        mesa(-20, 90, 136, ['#e8937a', '#c56b6d', '#a8566a', '#944a66']); mesa(236, 76, 124, ['#e8937a', '#c56b6d', '#a8566a', '#944a66']); mesa(300, 90, 152, ['#e8937a', '#c56b6d', '#a8566a', '#944a66']); p.tint(0, 150, 360, 76, '#fdd083', (x, y) => Math.floor((y - 150) / 19) * 0.09);
        hills(p, ridge(3, 226, 26, 0.013), ['#ffd58a', '#eba85c', '#d48c4c', '#c27a45']); giantCup(p, 300, 206, 0.9, R.crust, R.broth);
        for (const [x, h] of [[36, 32], [204, 22]]) { const f = new Fig(40, 44), m = at(20, 40), s = h / 32; f.add(m, cap(0, 0, 4 * s, 0, -30 * s, 4 * s), R.green, { r: 4 }); f.add(m, tube([[0, -12 * s], [-10 * s, -14 * s], [-10 * s, -22 * s]], 2.6 * s), R.green); f.add(m, tube([[0, -8 * s], [10 * s, -10 * s], [10 * s, -19 * s]], 2.6 * s), R.green); f.add(m.t(0, -34 * s), ell(0, 0, 3), R.red); p.fig(f, x - 20, GY - 38); }
        ground(p, { grass: ['#ffe2a0', '#f0b768', '#cf8a4c'], soil: ['#d99a5c', '#c88750', '#b27346', '#9d613f', '#7f4a38'], light: '#fff0b8' }, { pebbles: '#f3c386', seed: 11 }); return p;
    },
    bg_battle_volcano: () => {
        const p = new Paint(360, 320); p.grad(0, 0, 360, GY, ['#1d0d22', '#31112b', '#521632', '#7f2033', '#b53a2e', '#e4662b', '#ffa23a']); p.glow(180, 116, 116, '#ff8a24', 0.36);
        cloud(p, 80, 34, 1.4, ['#1a0b1c', '#3a1830', '#5c2438']); cloud(p, 280, 28, 1.5, ['#1a0b1c', '#3a1830', '#5c2438']); cloud(p, 184, 52, 1.1, ['#2a1024', '#5c2438', '#94342f']);
        const rk = { rock: ['#6a3040', '#4a1f33', '#33152a'] }; peak(p, 180, 88, GY, 150, rk); p.each(150, 86, 60, 12, (x, y) => (Math.abs(x - 180) < 16 + (y - 86) * 1.2 ? (y < 90 ? '#fff0a8' : '#ff8a24') : null));
        for (const [s, d] of [[176, -0.32], [188, 0.4], [182, 0.02]]) for (let y = 94; y < 210; y++) { const x = s + (y - 94) * d + Math.sin(y * 0.14 + s) * 5, w = 2 + (y - 94) * 0.03; p.rect(x - w, y, w * 2 + 1, 1, '#c93a1c'); p.rect(x - w + 1, y, w * 2 - 1, 1, '#ff8a24'); p.rect(x, y, 1, 1, '#fff0a8'); }
        peak(p, 26, 128, GY, 74, rk); peak(p, 338, 118, GY, 84, rk); p.rect(0, 206, 360, 20, '#e4511c'); p.each(0, 206, 360, 20, (x, y) => (noise(x * 0.06, y * 0.4, 5) > 0.56 ? '#ffc04a' : noise(x * 0.08, y * 0.5, 9) > 0.62 ? '#ff8a24' : null)); p.rect(0, 206, 360, 1, '#fff0a8');
        const f = new Fig(80, 70), m = at(40, 60); f.add(m, smin(4, box(0, -14, 26, 16, 8), ell(0, -24, 24, 16)), R.stone, { r: 14, tex: (x, y, v) => ((Math.abs(y) % 9 < 1.2 || (x + (Math.floor(Math.abs(y) / 9) % 2) * 6 + 60) % 12 < 1.2) ? v - 0.24 : v) }); f.add(m, uni(box(0, -8, 11, 9, 1), ell(0, -17, 11, 8)), R.ember, { tone: 0.1, r: 9 }); f.add(m, ell(0, -5, 7, 6), R.ember, { tone: 0.6 }); p.fig(f, 268, GY - 58);
        ground(p, { grass: ['#8a4a58', '#5c2c42', '#3f1d34'], soil: ['#5b3444', '#4b2a3b', '#3c2131', '#301a29', '#1f101c'], light: '#ff9b45' }, { pebbles: '#85505a', seed: 5 });
        for (const [x, y] of [[40, 276], [128, 300], [226, 288], [320, 270]]) for (let i = 0; i < 26; i++) { const X = x + i - 13, Yy = y + Math.round(Math.sin(i * 0.9) * 3); p.rect(X, Yy, 1, 3, '#c93a1c'); p.rect(X, Yy + 1, 1, 1, '#ffc04a'); } return p;
    },
    bg_battle: () => {
        const p = new Paint(360, 320); p.grad(0, 0, 360, GY, ['#1b1748', '#2c2263', '#4a3080', '#754190', '#a95a94', '#e08a8c', '#ffc78c']); for (let i = 0; i < 60; i++) p.rect(Math.floor(noise(i * 6.1, 1, 31) * 440 - 40), Math.floor(noise(i * 8.3, 2, 37) * 130), 1 + (i % 9 === 0), 1 + (i % 9 === 0), i % 3 ? '#c9d8f5' : '#ffffff');
        p.glow(270, 52, 60, '#fff0b8', 0.26); p.ell(270, 52, 17, 17, '#fff0c8'); p.ell(264, 47, 4, 4, '#f0d8a0'); p.ell(276, 58, 3, 3, '#f0d8a0'); cloud(p, 96, 70, 1.1, ['#4a3080', '#8a5298', '#c97fa0']);
        const rk = { snow: ['#f3dcec', '#b79ac8'], rock: ['#76589c', '#5c4488', '#453372'] }; peak(p, 90, 104, 206, 92, rk); peak(p, 250, 92, 206, 104, rk); hills(p, ridge(6, 206, 30, 0.014), ['#8a6aa8', '#66508f', '#54427e', '#483871']);
        for (let i = 0; i < 6; i++) { const x = 20 + i * 62, h = 30 + ((i * 17) % 20); p.rect(x, GY - h, 34, h, i % 2 ? '#5b2f3e' : '#4a2842'); for (let k = 0; k < 12; k++) p.rect(x - 3 + k * 1.6, GY - h - k, 40 - k * 3.2, 1, k < 2 ? INK : i % 2 ? '#b0483f' : '#8a3d56'); for (const [dx, dy] of [[6, 10], [21, 10], [6, 26]]) if (dy < h - 4) { p.rect(x + dx, GY - h + dy, 7, 8, '#ffc04a'); p.rect(x + dx, GY - h + dy, 7, 1, '#fff0a8'); } }
        ground(p, { grass: ['#d8b0a0', '#a87a86', '#74506e'], soil: ['#8a6478', '#7a566e', '#694862', '#583c56', '#402a44'], light: '#ffc78c' }, { pebbles: '#a47e8c', seed: 13 }); return p;
    }
};
