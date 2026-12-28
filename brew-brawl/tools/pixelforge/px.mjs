/**
 * Low-resolution pixel canvas. Everything is placed on whole texels with a handful of flat
 * tones per material, and each body part carries its own outline, the way hand-made chibi
 * sprites are built. Nothing here is rendered large and scaled down.
 */
import { rgb } from './core.mjs';

export const LINE = '#141026';
/** Ramps run dark -> light. Four or five tones is the ceiling for one material. */
export const C = {
    steel: ['#2b3350', '#4d5d80', '#7f93b2', '#b4c6d8', '#ecf6fa'],
    brass: ['#6b3216', '#a85a1c', '#e0912a', '#ffc94a', '#fff0a0'],
    cape: ['#5a1230', '#96203a', '#d13c3c', '#f26b46', '#ffa468'],
    skin: ['#a8553a', '#dc8b5c', '#f7b98a', '#ffdcb4'],
    hair: ['#3a1a24', '#6a2f2c', '#9c4c34', '#c8733f'],
    leather: ['#3c1e26', '#66342c', '#935036', '#bf7a48'],
    cloth: ['#1f3f4c', '#2c6a68', '#47997c', '#80c890'],
    bean: ['#2c1420', '#51262a', '#7e4032', '#a9623f', '#d08f58'],
    ember: ['#a8281e', '#ee5a1c', '#ffa62e', '#fff08a'],
    slime: ['#1b4a3c', '#2f8a46', '#62c24e', '#a9e866', '#e6ffb0'],
    foam: ['#8fb0a8', '#cfe6cc', '#f7fff0'],
    butter: ['#a85c1c', '#e09a2c', '#ffcf4c', '#ffe98a', '#fffbd0'],
    crust: ['#6a2c1c', '#a8501f', '#dc842e', '#f8b954', '#ffe39a'],
    pork: ['#7a2838', '#b8463e', '#e67a56', '#f8a87c', '#ffd7b0'],
    fat: ['#c9917c', '#f3cfae', '#fff2da'],
    octo: ['#4a1a56', '#86307a', '#c8488a', '#f0789a', '#ffb6b4'],
    nori: ['#10242c', '#1c4238', '#2f6a48', '#58985a'],
    rice: ['#a9b2cc', '#dfe6ee', '#ffffff'],
    wood: ['#3c2030', '#6c3c34', '#a0623c', '#cf9450'],
    stone: ['#151a48', '#232f78', '#3148a8', '#4a70d0', '#7ca6f0'],
    red: ['#6a1430', '#b0243a', '#e84a44', '#ff8a6a', '#ffd0b0'],
    blue: ['#1a2360', '#2446a8', '#2f84e0', '#66c4f8', '#d0f4ff'],
    green: ['#0c4048', '#0f7a56', '#16b868', '#5cec90', '#d0ffd0'],
    violet: ['#2c1a5c', '#5a2ea0', '#8f50dc', '#c48cf8', '#f0d4ff'],
    pink: ['#6c1a58', '#b43080', '#f05a9a', '#ff9cbc', '#ffe0ec'],
    teal: ['#0c3454', '#11658a', '#1ca4b4', '#62e0d4', '#d4fff0'],
    paper: ['#b08a68', '#e6cfa6', '#fff4d8', '#ffffff'],
    coffee: ['#24101c', '#48202a', '#70362e', '#a05c3c']
};

export class Px {
    constructor(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); }
    get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.d[y * this.w + x]; }
    set(x, y, c) { x = Math.round(x); y = Math.round(y); if (c && x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; return this; }
    clear(x, y) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = null; }
    each(f) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) f(x, y, this.d[y * this.w + x]); return this; }
    /** Fill wherever test(x, y) holds; colour may be a function of position. */
    fill(test, c) { return this.each((x, y) => { if (test(x, y)) this.set(x, y, typeof c === 'function' ? c(x, y) : c); }); }
    rect(x, y, w, h, c) { x = Math.round(x); y = Math.round(y); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, typeof c === 'function' ? c(i, j) : c); return this; }
    line(x0, y0, x1, y1, c) {
        x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
        for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
        return this;
    }
    /** Ellipse shaded in bands, lit from the top left. */
    ball(cx, cy, rx, ry, r, bias = 0) {
        return this.each((x, y) => {
            const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry, q = u * u + v * v;
            if (q > 1) return;
            const l = 0.5 - u * 0.34 - v * 0.42 + Math.sqrt(1 - q) * 0.3 - 0.12 + bias;
            this.set(x, y, tone(r, l));
        });
    }
    /** Tapered limb shaded across its width. */
    limb(x1, y1, x2, y2, r1, r2, r, bias = 0) {
        const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1e-6;
        return this.each((x, y) => {
            const px = x + 0.5 - x1, py = y + 0.5 - y1, t = Math.max(0, Math.min(1, (px * dx + py * dy) / l));
            const ex = px - dx * t, ey = py - dy * t, k = r1 + (r2 - r1) * t;
            if (ex * ex + ey * ey <= k * k) this.set(x, y, tone(r, 0.52 - ((ex + ey) / k) * 0.36 + bias));
        });
    }
    poly(p, c) {
        const inside = (x, y) => {
            let s = false;
            for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) s = !s;
            return s;
        };
        return this.each((x, y) => { if (inside(x + 0.5, y + 0.5)) this.set(x, y, typeof c === 'function' ? c(x, y) : c); });
    }
    /** ASCII sprite: each character looks up a colour in pal, space and dot are empty. */
    art(rows, pal, x = 0, y = 0, flip = false) {
        rows.forEach((row, j) => [...row].forEach((ch, i) => { const c = pal[ch]; if (c) this.set(x + (flip ? row.length - 1 - i : i), y + j, c); }));
        return this;
    }
    outline(c = LINE, corners = false) {
        const o = [...this.d], n = corners ? [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] : [[0, 1], [1, 0], [-1, 0], [0, -1]];
        const g = (x, y) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? null : o[y * this.w + x]);
        return this.each((x, y, v) => { if (!v && n.some(([a, b]) => g(x + a, y + b))) this.d[y * this.w + x] = c; });
    }
    /** Draws a part on its own layer, outlines it, then lays it over what is already there. */
    part(draw, line = LINE) { const l = new Px(this.w, this.h); draw(l); if (line) l.outline(line); return this.over(l); }
    over(l, dx = 0, dy = 0) { l.each((x, y, c) => c && this.set(x + dx, y + dy, c)); return this; }
    /** Turns a small sprite about (px, py) and drops that pivot at (x, y). Upsampled with EPX so edges stay clean. */
    turn(src, px, py, x, y, deg, sx = 1, sy = 1) {
        const big = epx(epx(src)), k = 4, q = (-deg * Math.PI) / 180, c = Math.cos(q), s = Math.sin(q);
        const R = Math.ceil(Math.hypot(src.w, src.h) * Math.max(Math.abs(sx), Math.abs(sy))) + 1;
        x = Math.round(x); y = Math.round(y);
        for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
            const u = (i * c - j * s) / sx + px + 0.5, v = (i * s + j * c) / sy + py + 0.5;
            this.set(x + i, y + j, big.get(Math.floor(u * k), Math.floor(v * k)));
        }
        return this;
    }
    map(f) { return this.each((x, y, c) => c && this.set(x, y, f(c, x, y) ?? c)); }
    render() {
        const data = new Uint8ClampedArray(this.w * this.h * 4);
        this.d.forEach((c, i) => c && data.set([...rgb(c), 255], i * 4));
        return { w: this.w, h: this.h, data };
    }
}
export const tone = (r, l) => r[Math.max(0, Math.min(r.length - 1, Math.floor(l * r.length)))];
function epx(s) {
    const o = new Px(s.w * 2, s.h * 2);
    s.each((x, y, p) => {
        const a = s.get(x, y - 1), b = s.get(x + 1, y), c = s.get(x - 1, y), d = s.get(x, y + 1);
        const v = [c === a && c !== d && a !== b ? a : p, a === b && a !== c && b !== d ? b : p, d === c && d !== b && c !== a ? c : p, b === d && b !== a && d !== c ? d : p];
        v.forEach((q, i) => q && (o.d[(y * 2 + (i >> 1)) * o.w + x * 2 + (i & 1)] = q));
    });
    return o;
}

// ---- Animation ----
const EASE = { in: (t) => t * t, out: (t) => 1 - (1 - t) ** 2, io: (t) => t * t * (3 - 2 * t), lin: (t) => t, snap: () => 1 };
const mixv = (a, b, t) => {
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
    if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => mixv(v, b[i], t));
    return t < 0.5 ? a : b;
};
export const pose = (a, b) => ({ ...a, ...b });
/** Builds frames from key poses: [pose, frames, ease] where frames counts the in-betweens up to that pose. */
export function keys(start, ...ks) {
    const out = []; let cur = start;
    for (const [p, n, e = 'io'] of ks) {
        const to = { ...cur, ...p };
        for (let i = 1; i <= n; i++) {
            const t = EASE[e](i / n), f = {};
            for (const k of Object.keys(to)) f[k] = k in cur ? mixv(cur[k], to[k], t) : to[k];
            out.push(f);
        }
        cur = to;
    }
    return out;
}
export const cycle = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i));
