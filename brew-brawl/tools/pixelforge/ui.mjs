/** 9-slice frames, card faces, portal and crest. Centres are flat so they stretch without artefacts. */
import { Fig, M, INK, blank, upscale, sheet, rgb, noise, ell, box, poly, ring, cap, tube, uni, cut } from './core.mjs';
import { R } from './ramps.mjs';

const put = (img, x, y, hex, a = 255) => { if (hex && x >= 0 && y >= 0 && x < img.w && y < img.h) img.data.set([...rgb(hex), a], (y * img.w + x) * 4); };
/** Distance in whole pixels from the edge of a rounded rectangle; < 0 outside. */
const edge = (x, y, w, h, cr) => {
    const dx = Math.min(x, w - 1 - x), dy = Math.min(y, h - 1 - y);
    if (dx < cr && dy < cr) return Math.floor(cr + 0.35 - Math.hypot(cr - dx, cr - dy));
    return Math.min(dx, dy);
};
function frame(n, { cr = 3, line = 2, fill, hi, lip, lipH = 3, trim, ink = INK }) {
    const img = blank(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const d = edge(x, y, n, n, cr);
        if (d < 0) continue;
        const fromTop = y - line, fromBottom = n - 1 - line - y;
        let c = fill;
        if (d < line) c = ink;
        else if (trim && d < line + 2) c = d === line ? trim[0] : trim[1];
        else if (!trim && fromBottom < lipH) c = lip;
        else if (hi && fromTop === (trim ? 2 : 0)) c = hi;
        put(img, x, y, c);
    }
    return upscale(img, 2);
}
export const FRAMES = {
    btn_primary_9slice: () => frame(24, { fill: '#d4601a', hi: '#ffb067', lip: '#8f3a14', cr: 4 }),
    btn_secondary_9slice: () => frame(24, { fill: '#fff4de', hi: '#ffffff', lip: '#d9b98c', cr: 4 }),
    btn_endturn_9slice: () => frame(24, { fill: '#ececec', hi: '#ffffff', lip: '#9c9c9c', cr: 4 }),
    btn_hud_9slice: () => frame(18, { fill: '#fff4de', hi: '#ffffff', lip: '#d9b98c', cr: 3 }),
    panel_9slice: () => frame(28, { fill: '#fff8ec', trim: ['#c98646', '#7a4326'], cr: 4 }),
    card_frame_9slice: () => frame(24, { fill: '#fff8ec', trim: ['#e0a155', '#935025'], cr: 3 }),
    receipt_9slice: () => frame(26, { fill: '#fffdf7', hi: '#ffffff', lip: '#efe2c8', cr: 1, line: 1 })
};

// ---------------- CARD FACES (82x110) ----------------
const CW = 82, CH = 110;
function cardFace(r, glow) {
    const img = blank(CW, CH);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
        const d = edge(x, y, CW, CH, 5);
        if (d < 0) continue;
        let c = r[2];
        if (d < 2) c = INK;
        else if (d === 2) c = y < CH / 2 ? r[4] : r[1];
        else if (d === 3) c = r[3];
        else if ((x + y) % 14 < 2 && d > 4) c = r[3];
        // art window
        const a = edge(x - 11, y - 30, 60, 50, 3);
        if (x > 10 && x < 71 && y > 29 && y < 80 && a >= 0) {
            if (a < 2) c = INK;
            else {
                const q = Math.atan2(y - 60, x - 41), k = Math.hypot(x - 41, (y - 55) * 1.1);
                c = k < 17 ? '#ffffff' : Math.floor(((q + Math.PI) / (Math.PI * 2)) * 16) % 2 ? glow[0] : glow[1];
                if (y < 34) c = glow[2];
            }
        }
        // value plate
        const b = edge(x - 6, y - 82, 70, 22, 3);
        if (x > 5 && x < 76 && y > 81 && y < 104 && b >= 0) c = b < 2 ? INK : y === 84 ? r[3] : y > 99 ? r[0] : r[1];
        put(img, x, y, c);
    }
    return img;
}
function cardBack() {
    const img = blank(CW, CH);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
        const d = edge(x, y, CW, CH, 5);
        if (d < 0) continue;
        put(img, x, y, d < 2 ? INK : d < 4 ? R.gold[d === 2 ? 4 : 2] : d < 6 ? R.coffee[1] : (x + y) % 12 < 2 || (x - y + 120) % 12 < 2 ? R.coffee[3] : R.coffee[2]);
    }
    return img;
}
const deep = (r, k) => [r[0], r[1], ...r.slice(2).map((c, i) => (i < k ? c : r[i + 2]))];
export const cardSheet = () => {
    const atk = cardFace(deep(['#4a0f16', '#8f1f22', '#b8322b', '#d9503d', '#f79072', '#ffd0b0'], 4), ['#ffe3cf', '#fff3e4', '#f0b796']);
    const def = cardFace(['#101f4a', '#1d4b86', '#2b6aa3', '#4591c9', '#8ccbf0', '#d8f3ff'], ['#d9ecf7', '#eef8fc', '#a9cbe0']);
    const uti = cardFace(['#0d3328', '#1c5a42', '#2e7a56', '#4c9f70', '#8fd3a0', '#d8f3c8'], ['#dcf0da', '#f0f9ea', '#a9d3b0']);
    const buf = cardFace(['#5a2a10', '#8f4c0f', '#c47a12', '#eaa524', '#ffd968', '#fff5b0'], ['#ffeebb', '#fff8e0', '#eacb82']);
    return sheet([def, atk, cardBack(), uti, cardBack(), cardBack(), buf, cardBack()], 4);
};

// ---------------- PORTAL (148px, 8 frames) ----------------
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function portalFrame(t) {
    const S = 148, c = S / 2, img = blank(S, S);
    const ramp = ['#0d1b46', '#17357a', '#235fb4', '#3f97e0', '#86d2f7', '#d9f6ff', '#ffffff'];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const X = (x + 0.5 - c) / 0.8, Y = y + 0.5 - c, r = Math.hypot(X, Y), a = Math.atan2(Y, X);
        if (r > 62) continue;
        const arms = Math.sin(a * 3 + Math.log(r + 5) * 5.2 - t * Math.PI * 2);
        const fine = noise(r * 0.18 + 9, (wrap(a + Math.log(r + 5) * 1.7 - (t * Math.PI * 2) / 3) + 4) * 2.4, 3);
        let v = 0.36 + arms * 0.2 + (fine - 0.5) * 0.35 + Math.max(0, 1 - r / 26) * 0.75 - Math.max(0, (r - 46) / 16) * 0.42;
        v = Math.max(0, Math.min(0.999, v));
        put(img, x, y, ramp[Math.floor(v * ramp.length)]);
    }
    const f = new Fig(S, S), m = new M().t(c, c);
    f.add(m, ring(ell(0, 0, 55, 68), 5.4), R.gold, { r: 5.4, tone: -0.12 });
    f.add(m, ring(ell(0, 0, 50.4, 63.4), 1.2), R.coffee, { r: 1.2 });
    for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + Math.PI / 12, q = m.t(Math.cos(a) * 55, Math.sin(a) * 68).r((a * 180) / Math.PI + 90);
        f.add(q, ell(0, 0, 5.2, 3.8), R.coffee, { tone: 0.16, spec: 1 }); f.add(q, tube([[-4, 0.6], [0, -0.6], [4, 0.6]], 0.5), R.coffee[0]);
    }
    const gem = m.t(0, -66); f.add(gem, poly([[0, -8], [8, 0], [0, 8], [-8, 0]], 0.6), R.gold, { r: 3 });
    f.add(gem, poly([[0, -5], [5, 0], [0, 5], [-5, 0]], 0.4), R.blue, { r: 3, tone: 0.25 + Math.sin(t * Math.PI * 2) * 0.12, spec: 1 });
    const rim = f.render();
    for (let i = 0; i < S * S; i++) if (rim.data[i * 4 + 3]) img.data.set(rim.data.subarray(i * 4, i * 4 + 4), i * 4);
    for (let i = 0; i < 7; i++) {
        const k = (t + i / 7) % 1, a = i * 2.4 + k * 2.2, r = 50 * (1 - k), x = Math.round(c + Math.cos(a) * r * 0.8), y = Math.round(c + Math.sin(a) * r);
        for (const [ox, oy] of k > 0.2 && k < 0.7 ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) put(img, x + ox, y + oy, '#ffffff');
    }
    return img;
}
export const portalSheet = () => sheet(Array.from({ length: 8 }, (_, i) => portalFrame(i / 8)), 4);

// ---------------- CREST (neutral cafe emblem, no brand name) ----------------
export function crest() {
    const f = new Fig(96, 48), m = new M().t(48, 25);
    for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++) { const a = -0.5 + i * 0.42, x = s * (25.5 - Math.abs(i - 2) * 1.6), y = 14 - i * 7; f.add(m.t(x, y).r(s * (-34 - i * 9)), ell(0, 0, 6.4, 2.9), i % 2 ? R.leaf : R.matcha, { r: 3 }); }
    }
    f.add(m, ell(0, 0, 21, 21), R.gold, { r: 4 }); f.add(m, ell(0, 0, 17, 17), R.coffee, { r: 30, tone: -0.1 });
    f.add(m, ring(ell(9.6, 3, 4, 4.4), 1.4), R.cloth); f.add(m, poly([[-9.4, -3], [9.4, -3], [7, 9], [-7, 9]], 1.4), R.cloth, { r: 8, spec: 0.8 });
    f.add(m, ell(0, -3.6, 10, 2.6), R.cloth, { tone: 0.2 }); f.add(m, ell(0, -3.4, 8.2, 1.7), R.coffee, { tone: 0.4, r: 9 });
    f.add(m.t(0, 4), uni(ell(-1.8, -1, 2.3), ell(1.8, -1, 2.3), poly([[-3.4, 0], [3.4, 0], [0, 3.8]], 0.4)), R.red, { r: 3 });
    for (const s of [-1, 1]) f.add(m, tube([[s * 3.4, -7], [s * 4.6, -9], [s * 2.6, -11], [s * 3.8, -13.4]], 0.9, 0.5), '#ffffff');
    return f.render();
}
export { put, edge, cap, cut, box };
