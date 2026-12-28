/**
 * PixelForge core: dependency-free sprite renderer.
 * Shapes are signed-distance fields posed by a rig, lit from the top-left, then
 * quantised to hand-picked colour ramps with contact shadows and tinted outlines.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const INK = '#1E1410';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
const parse = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const cache = new Map();
export const rgb = (h) => {
    let c = cache.get(h);
    if (!c) cache.set(h, (c = parse(h)));
    return c;
};
const mix = (a, b, t) => [0, 1, 2].map((i) => Math.round(lerp(a[i], b[i], t)));

export function noise(x, y, seed = 0) {
    const h = (i, j) => {
        let n = (i * 374761393 + j * 668265263 + seed * 1442695041) | 0;
        n = Math.imul(n ^ (n >>> 13), 1274126177);
        return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    };
    const xi = Math.floor(x), yi = Math.floor(y);
    const s = (t) => t * t * (3 - 2 * t);
    const fx = s(x - xi), fy = s(y - yi);
    return lerp(lerp(h(xi, yi), h(xi + 1, yi), fx), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), fx), fy);
}

/** Affine transform (local -> world). Methods post-multiply and return a new matrix. */
export class M {
    constructor(a = 1, b = 0, c = 0, d = 1, e = 0, f = 0) {
        Object.assign(this, { a, b, c, d, e, f });
        this.det = a * d - b * c;
        this.k = Math.sqrt(Math.abs(this.det)) || 1;
    }
    mul(o) {
        return new M(
            this.a * o.a + this.c * o.b, this.b * o.a + this.d * o.b,
            this.a * o.c + this.c * o.d, this.b * o.c + this.d * o.d,
            this.a * o.e + this.c * o.f + this.e, this.b * o.e + this.d * o.f + this.f
        );
    }
    t(x, y) { return this.mul(new M(1, 0, 0, 1, x, y)); }
    s(x, y = x) { return this.mul(new M(x, 0, 0, y, 0, 0)); }
    r(deg) {
        const q = (deg * Math.PI) / 180, c = Math.cos(q), s = Math.sin(q);
        return this.mul(new M(c, s, -s, c, 0, 0));
    }
    inv(x, y) {
        const X = x - this.e, Y = y - this.f;
        return [(this.d * X - this.c * Y) / this.det, (-this.b * X + this.a * Y) / this.det];
    }
}

// ---- Signed distance shapes (negative inside) ----
export const ell = (cx, cy, rx, ry = rx) => {
    const f = (x, y) => {
        const px = x - cx, py = y - cy;
        const k0 = Math.hypot(px / rx, py / ry), k1 = Math.hypot(px / (rx * rx), py / (ry * ry));
        return k1 < 1e-6 ? -Math.min(rx, ry) : (k0 * (k0 - 1)) / k1;
    };
    f.r = Math.min(rx, ry);
    return f;
};
export const cap = (x1, y1, r1, x2, y2, r2 = r1) => {
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1e-6;
    const f = (x, y) => {
        const t = clamp(((x - x1) * dx + (y - y1) * dy) / l, 0, 1);
        return Math.hypot(x - x1 - dx * t, y - y1 - dy * t) - lerp(r1, r2, t);
    };
    f.r = Math.max(r1, r2);
    return f;
};
export const box = (cx, cy, hw, hh, rd = 0) => {
    const f = (x, y) => {
        const qx = Math.abs(x - cx) - hw + rd, qy = Math.abs(y - cy) - hh + rd;
        return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rd;
    };
    f.r = Math.min(hw, hh, 4);
    return f;
};
export const poly = (p, rd = 0) => {
    const f = (x, y) => {
        let d = Infinity, s = 1;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
            const ex = p[j][0] - p[i][0], ey = p[j][1] - p[i][1], wx = x - p[i][0], wy = y - p[i][1];
            const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-6), 0, 1);
            d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
            const a = y >= p[i][1], b = y < p[j][1], c = ex * wy > ey * wx;
            if ((a && b && c) || (!a && !b && !c)) s = -s;
        }
        return s * Math.sqrt(d) - rd;
    };
    f.r = 4;
    return f;
};
/** Tapered tube through a list of points. */
export const tube = (pts, r1, r2 = r1) => {
    const n = pts.length - 1;
    const segs = pts.slice(1).map((p, i) => cap(pts[i][0], pts[i][1], lerp(r1, r2, i / n), p[0], p[1], lerp(r1, r2, (i + 1) / n)));
    const f = (x, y) => { let d = Infinity; for (const s of segs) d = Math.min(d, s(x, y)); return d; };
    f.r = Math.max(r1, r2);
    return f;
};
const withR = (f, r) => ((f.r = r), f);
export const uni = (...s) => withR((x, y) => Math.min(...s.map((f) => f(x, y))), Math.max(...s.map((f) => f.r)));
export const smin = (k, ...s) => withR((x, y) => {
    let d = s[0](x, y);
    for (let i = 1; i < s.length; i++) {
        const b = s[i](x, y), h = clamp(0.5 + (0.5 * (b - d)) / k, 0, 1);
        d = lerp(b, d, h) - k * h * (1 - h);
    }
    return d;
}, Math.max(...s.map((f) => f.r)));
export const cut = (a, b) => withR((x, y) => Math.max(a(x, y), -b(x, y)), a.r);
export const inter = (a, b) => withR((x, y) => Math.max(a(x, y), b(x, y)), a.r);
export const ring = (a, w) => withR((x, y) => Math.abs(a(x, y)) - w, w);
export const furry = (a, amp = 1.3, freq = 0.45, seed = 1) =>
    withR((x, y) => a(x, y) + amp * (noise(x * freq, y * freq * 0.7, seed) - 0.35), a.r);

/** Two-bone IK: returns the middle joint. */
export function ik(ax, ay, bx, by, l1, l2, bend = 1) {
    const dx = bx - ax, dy = by - ay, d = clamp(Math.hypot(dx, dy), 0.01, l1 + l2 - 0.01);
    const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const q = Math.atan2(dy, dx) + a * bend;
    return [ax + Math.cos(q) * l1, ay + Math.sin(q) * l1];
}

const L = (() => { const v = [-0.52, -0.68, 0.52], n = Math.hypot(...v); return v.map((c) => c / n); })();

export class Fig {
    constructor(w, h) { this.w = w; this.h = h; this.parts = []; }
    /**
     * opts: r inflate radius, tone bias, tex(lx,ly,tone,n) -> tone | '#hex', flat ramp colour,
     * spec shine 0..1, g group (no seam inside a group), fx (no outline / contact shadow)
     */
    add(m, sdf, mat, opts = {}) { this.parts.push({ m, sdf, mat, r: (opts.r ?? sdf.r ?? 4) * m.k, ...opts, rr: (opts.r ?? sdf.r ?? 4) * m.k }); return this; }

    render({ outline = true } = {}) {
        const { w, h, parts } = this, N = w * h;
        const id = new Int16Array(N).fill(-1), out = new Uint8ClampedArray(N * 4);
        const tone = new Float32Array(N), flat = new Uint8Array(N), col = new Array(N);
        const D = (p, x, y) => { const q = p.m.inv(x, y); return p.sdf(q[0], q[1]) * p.m.k; };
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const X = x + 0.5, Y = y + 0.5, i = y * w + x;
            for (let k = parts.length - 1; k >= 0; k--) {
                const p = parts[k], d = D(p, X, Y);
                if (d >= 0) continue;
                id[i] = k;
                if (typeof p.mat === 'string') { col[i] = rgb(p.mat); flat[i] = 1; break; }
                const e = 0.6;
                let gx = D(p, X + e, Y) - D(p, X - e, Y), gy = D(p, X, Y + e) - D(p, X, Y - e);
                const gl = Math.hypot(gx, gy) || 1;
                const q = 1 - clamp(-d / p.rr, 0, 1);
                gx = (gx / gl) * q; gy = (gy / gl) * q;
                const nz = Math.sqrt(Math.max(0, 1 - gx * gx - gy * gy));
                const dot = gx * L[0] + gy * L[1] + nz * L[2];
                let v = (dot + 0.42) / 1.36 + (p.tone ?? 0);
                if (gx > 0.55 && gy > 0.1 && dot < 0) v += 0.14; // bounce light
                if (p.spec && dot > 1 - 0.09 * p.spec) v = 1.4;
                if (p.tex) {
                    const l = p.m.inv(X, Y), t = p.tex(l[0], l[1], v, [gx, gy, nz]);
                    if (typeof t === 'string') { col[i] = rgb(t); flat[i] = 1; break; }
                    v = t;
                }
                tone[i] = v;
                break;
            }
        }
        const isFx = (k) => k >= 0 && parts[k].fx;
        const grp = (k) => parts[k].g ?? k;
        // Contact shadow + seam lines between overlapping parts
        const level = new Int8Array(N);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = y * w + x, k = id[i];
            if (k < 0 || flat[i]) continue;
            let v = tone[i];
            for (const [ox, oy] of [[-1, -2], [-2, -3]]) {
                const X = x + ox, Y = y + oy;
                if (X < 0 || Y < 0) continue;
                const o = id[Y * w + X];
                if (o > k && grp(o) !== grp(k) && !isFx(o) && !flat[Y * w + X]) { v -= 0.2; break; }
            }
            let lv = v >= 1.05 ? 5 : 1 + Math.floor(clamp(v, 0, 0.999) * 4);
            let seam = false;
            for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const X = x + ox, Y = y + oy;
                if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
                const j = Y * w + X, o = id[j];
                if (o > k && grp(o) !== grp(k) && !isFx(o) && !flat[j] && !parts[o].noSeam) seam = true;
            }
            level[i] = seam && !parts[k].fx ? 0 : lv;
        }
        // Remove orphan pixels so clusters read cleanly
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
            const i = y * w + x;
            if (id[i] < 0 || flat[i] || level[i] === 0) continue;
            let same = 0, alt = -1;
            for (const j of [i - 1, i + 1, i - w, i + w]) {
                if (id[j] >= 0 && !flat[j] && parts[id[j]].mat === parts[id[i]].mat) {
                    if (level[j] === level[i]) same++;
                    else if (level[j] > 0) alt = level[j];
                }
            }
            if (!same && alt > 0) level[i] = alt;
        }
        const ink = rgb(INK);
        const colorAt = (i) => (flat[i] ? col[i] : rgb(parts[id[i]].mat[level[i]]));
        for (let i = 0; i < N; i++) if (id[i] >= 0) out.set([...colorAt(i), 255], i * 4);
        if (outline) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (id[i] >= 0) continue;
            let best = -1;
            for (const [ox, oy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
                const X = x + ox, Y = y + oy;
                if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
                const j = Y * w + X;
                if (id[j] >= 0 && !isFx(id[j])) { best = j; break; }
            }
            if (best < 0) continue;
            const mat = parts[id[best]].mat;
            out.set([...(Array.isArray(mat) ? mix(rgb(mat[0]), ink, 0.55) : ink), 255], i * 4);
        }
        return { w, h, data: out };
    }
}

// ---- Raster helpers ----
export const blank = (w, h) => ({ w, h, data: new Uint8ClampedArray(w * h * 4) });
export function blit(dst, src, dx, dy) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
        const X = x + dx, Y = y + dy, s = (y * src.w + x) * 4;
        if (!src.data[s + 3] || X < 0 || Y < 0 || X >= dst.w || Y >= dst.h) continue;
        dst.data.set(src.data.subarray(s, s + 4), (Y * dst.w + X) * 4);
    }
    return dst;
}
export function sheet(frames, cols) {
    const { w, h } = frames[0], rows = Math.ceil(frames.length / cols), s = blank(w * cols, h * rows);
    frames.forEach((f, i) => blit(s, f, (i % cols) * w, Math.floor(i / cols) * h));
    return s;
}
export function upscale(img, k) {
    const o = blank(img.w * k, img.h * k);
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
        const s = (Math.floor(y / k) * img.w + Math.floor(x / k)) * 4;
        o.data.set(img.data.subarray(s, s + 4), (y * o.w + x) * 4);
    }
    return o;
}
export function onBg(img, hex) {
    const o = blank(img.w, img.h), c = rgb(hex);
    for (let i = 0; i < img.w * img.h; i++) o.data.set([...c, 255], i * 4);
    return blit(o, img, 0, 0);
}
const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** Writes an indexed PNG when the image has <= 256 colours, RGBA otherwise. */
export function savePng(path, img) {
    const { w, h, data } = img, map = new Map(), idx = new Uint8Array(w * h);
    let indexed = true;
    for (let i = 0; i < w * h; i++) {
        const o = i * 4, a = data[o + 3];
        const key = a === 0 ? 0 : ((data[o] << 16) | (data[o + 1] << 8) | data[o + 2]) * 256 + a;
        let n = map.get(key);
        if (n === undefined) { n = map.size; map.set(key, n); if (n > 255) { indexed = false; break; } }
        idx[i] = n;
    }
    const chunk = (type, body) => {
        const t = Buffer.concat([Buffer.from(type), body]), l = Buffer.alloc(4), c = Buffer.alloc(4);
        l.writeUInt32BE(body.length); c.writeUInt32BE(crc(t));
        return Buffer.concat([l, t, c]);
    };
    const bpp = indexed ? 1 : 4, src = indexed ? idx : data, raw = Buffer.alloc((w * bpp + 1) * h);
    for (let y = 0; y < h; y++) Buffer.from(src.buffer, src.byteOffset + y * w * bpp, w * bpp).copy(raw, y * (w * bpp + 1) + 1);
    const hdr = Buffer.alloc(13);
    hdr.writeUInt32BE(w, 0); hdr.writeUInt32BE(h, 4); hdr[8] = 8; hdr[9] = indexed ? 3 : 6;
    const extra = [];
    if (indexed) {
        const pl = [], tr = [];
        for (const key of map.keys()) { const c = Math.floor(key / 256); pl.push((c >> 16) & 255, (c >> 8) & 255, c & 255); tr.push(key % 256); }
        extra.push(chunk('PLTE', Buffer.from(pl)), chunk('tRNS', Buffer.from(tr)));
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hdr), ...extra,
        chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))
    ]));
}
