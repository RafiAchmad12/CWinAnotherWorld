/** Shared helpers: colour parsing, value noise, raster blits and a dependency-free PNG writer. */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const lerp = (a, b, t) => a + (b - a) * t;
const parse = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const cache = new Map();
export const rgb = (h) => {
    let c = cache.get(h);
    if (!c) cache.set(h, (c = parse(h)));
    return c;
};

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

// ---- Packed sheets ----
/** Frames without their empty margins, each different picture stored once. Returns the image and the
 *  `packed` string for the config: `WxH|x,y,w,h,dx,dy|...`, where dx,dy is the place in the full frame. */
export function pack(frames) {
    const parts = new Map(), placed = frames.map((f) => {
        let l = f.w, t = f.h, r = 0, b = 0;
        for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (f.data[(y * f.w + x) * 4 + 3]) { l = Math.min(l, x); t = Math.min(t, y); r = Math.max(r, x + 1); b = Math.max(b, y + 1); }
        if (!r) { l = t = 0; r = b = 1; }
        const cut = blank(r - l, b - t);
        for (let y = 0; y < cut.h; y++) { const s = ((y + t) * f.w + l) * 4; cut.data.set(f.data.subarray(s, s + cut.w * 4), y * cut.w * 4); }
        const id = `${cut.w}:${Buffer.from(cut.data.buffer).toString('latin1')}`;
        if (!parts.has(id)) parts.set(id, cut);
        return { cut: parts.get(id), dx: l, dy: t };
    });
    // One empty pixel around every part keeps a turned sprite from showing its neighbour
    const list = [...parts.values()].sort((a, b) => b.h - a.h || b.w - a.w), widest = Math.max(...list.map((c) => c.w)) + 2;
    const lay = (W) => {
        const rows = [];
        let bottom = 1;
        for (const c of list) {
            let row = rows.find((q) => q.x + c.w + 1 <= W && c.h <= q.h);
            if (!row) { rows.push((row = { x: 1, y: bottom, h: c.h })); bottom += c.h + 1; }
            c.x = row.x; c.y = row.y; row.x += c.w + 1;
        }
        return bottom;
    };
    let best = { w: widest, h: lay(widest) };
    for (let W = widest; W <= 1024; W++) { const H = lay(W); if (W * H < best.w * best.h) best = { w: W, h: H }; }
    lay(best.w);
    const img = blank(best.w, best.h);
    for (const c of list) blit(img, c, c.x, c.y);
    return { img, packed: [`${img.w}x${img.h}`, ...placed.map(({ cut, dx, dy }) => [cut.x, cut.y, cut.w, cut.h, dx, dy].join())].join('|') };
}
