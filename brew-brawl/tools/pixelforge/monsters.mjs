/** The five ingredient guardians. All face left and share one pose vocabulary, so every clip works on every body. */
import { Px, C, LINE, keys, cycle, pose } from './px.mjs';
import { HW, HH, HG } from './hero.mjs';

const CX = 64;
/** sq > 0 squashes, sq < 0 stretches. arm: 0 rest, 1 raised, 2 struck forward. */
const REST = { x: 0, y: 0, sq: 0, lean: 0, arm: 0, eye: 'open', mouth: 0, glow: 0, wave: 0, step: 0, fx: null };

function eyes(f, x, y, gap, p, size = 3, white = null) {
    for (const s of [0, gap]) {
        const X = Math.round(x + s), Y = Math.round(y);
        if (p.eye === 'shut') f.rect(X - 1, Y + 1, 3, 1, LINE);
        else if (p.eye === 'hurt') { const d = s ? 1 : -1; f.set(X - d, Y, LINE).set(X, Y + 1, LINE).set(X - d, Y + 2, LINE).set(X + d, Y + 1, LINE); }
        else {
            if (white) f.rect(X - 1, Y - 1, 4, size + 1, white);
            f.rect(X, Y, 2, size, LINE); f.set(X, Y, '#ffffff');
            if (p.eye === 'fierce') { const d = s ? 1 : 0; f.rect(X - 1, Y - 2 + d * 0, 4, 1, LINE); f.set(X + (s ? -1 : 2), Y - 1, LINE); f.set(X, Y, '#ffe04a'); }
        }
    }
}
const claws = (l, x, y, d) => { for (let i = 0; i < 3; i++) { l.set(x + d * 1, y - 2 + i * 2, C.paper[2]).set(x + d * 2, y - 2 + i * 2, C.paper[1]); } };
/** Impact arc in front of the body for swing attacks. */
function swipe(f, x, y, r, w, t, pal) {
    f.each((X, Y) => {
        const dx = x - X, dy = (Y - y) * 0.9, d = Math.hypot(dx, dy); if (d > r || dx < 0) return;
        const a = Math.atan2(dy, dx) / 1.45, th = w * (1 - Math.abs(a)) * t; if (d < r - th) return;
        const e = (r - d) / Math.max(1, th); f.set(X, Y, e < 0.35 ? '#ffffff' : e < 0.7 ? pal[1] : pal[0]);
    });
}
const dust = (f, x, k, pal = ['#c8b8d8', '#8f86b8']) => { for (let i = 0; i < 6; i++) { const d = (i % 2 ? 1 : -1) * (12 + i * 4 + k * 10); f.ball(x + d, HG - 1 - (i % 3) - k * 3, 3.4 * (1 - k * 0.7), 2.6 * (1 - k * 0.7), pal, 0.2); } };
const sparks = (f, x, y, k, col) => { for (let i = 0; i < 9; i++) { const a = i * 0.7 + k * 2, r = 30 - k * 14 + (i % 3) * 3; f.set(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.9, i % 2 ? col : '#ffffff'); } };

// ---------------- BEAN GRIZZLY: a roasted bean that grew paws ----------------
function grizzly(p) {
    const f = new Px(HW, HH), x = CX + p.x, g = HG + p.y, w = 17 + p.sq * 1.6, h = 18 - p.sq * 1.6, cy = g - 4 - h + 1, tx = x + p.lean;
    const hot = p.glow > 0.5 ? C.ember : [C.ember[0], C.ember[0], C.ember[1], C.ember[2]];
    if (p.arm > 1.5) dust(f, x - 20, (p.arm - 1.5));
    for (const s of [6, -8]) f.part((l) => { l.limb(x + s, g - 7, x + s - 1 + p.step * (s > 0 ? 3 : -3), g - 2, 4.4, 4, C.bean, -0.12); l.rect(x + s - 5, g - 1, 2, 1, C.paper[1]); });
    const arm = (s) => { // s=1 far, -1 near
        const sx = tx - s * 11, sy = cy + 2;
        const to = p.arm <= 1 ? [sx - 5 - p.arm * 1, sy + 11 - p.arm * 27] : [sx - 5 - (p.arm - 1) * 9, sy - 16 + (p.arm - 1) * 27];
        f.part((l) => { l.limb(sx, sy, to[0], to[1], 4.4, 5, C.bean, s > 0 ? -0.18 : 0.02); claws(l, to[0] - 4, to[1] + 1, -1); });
    };
    arm(1);
    for (const s of [-1, 1]) f.part((l) => { l.ball(tx + s * 11, cy - h + 3, 4.4, 4.4, C.bean); l.ball(tx + s * 11 - 0.5, cy - h + 3.5, 2, 2, C.bean, 0.4); });
    f.part((l) => {
        l.ball(tx, cy, w, h, C.bean, 0.02);
        // the bean's seam doubles as a molten crack
        for (let i = -h + 2; i < h - 1; i++) { const sx = tx + 6 + Math.sin(i * 0.24) * 3.4; const c = hot[Math.max(0, Math.min(3, Math.floor(2.2 + Math.sin(i * 0.5 + p.wave) * 1.4 + p.glow * 1.5)))]; l.set(sx, cy + i, c).set(sx + 1, cy + i, i % 3 ? c : hot[0]).set(sx - 1, cy + i, C.bean[0]).set(sx + 2, cy + i, C.bean[0]); }
        l.ball(tx - 6, cy + 1, 7.4, 5.4, [C.bean[3], C.bean[4], '#ecc08a'], 0.05); l.rect(tx - 8, cy - 2, 4, 2, LINE);
        if (p.mouth > 0.5) { l.rect(tx - 9, cy + 2, 6, 4, '#7a1c2c'); l.set(tx - 9, cy + 2, '#fff').set(tx - 4, cy + 2, '#fff').rect(tx - 7, cy + 5, 3, 1, '#f0605a'); } else l.rect(tx - 8, cy + 2, 4, 1, LINE);
    });
    eyes(f, tx - 11, cy - 6, 9, p);
    f.part((l) => { l.limb(tx + 1, cy - h - 1, tx + 4, cy - h - 6, 1.4, 1, C.cloth); l.ball(tx + 7, cy - h - 6, 4, 2.4, C.cloth, 0.1); });
    arm(-1);
    if (p.fx === 'swing') swipe(f, x - 8, cy + 5, 34, 14, 1, ['#ee5a1c', '#ffc94a']);
    if (p.glow > 0.3) sparks(f, tx, cy, p.wave % 1, '#ffa62e');
    return f;
}
// ---------------- TEA SLIME: matcha overflowing its own bowl ----------------
function slime(p) {
    const f = new Px(HW, HH), x = CX + p.x, g = HG + p.y, tx = x + p.lean, reach = p.arm > 1 ? (p.arm - 1) : 0;
    const w = 17 + p.sq * 2 + reach * 2, h = 27 - p.sq * 2.6 + (p.arm <= 1 ? p.arm * 7 : 5 - reach * 12), by = g - 10;
    const jelly = (l) => l.each((X, Y) => {
        const v = (by + 4 - Y) / h; if (v < 0 || v > 1.05) return; const cx = tx + (x - tx) * (1 - v) - reach * v * 12;
        const ww = w * Math.sqrt(Math.max(0, 1 - v * v * 0.9)) + Math.sin(Y * 0.55 + p.wave) * 0.9, u = (X + 0.5 - cx) / ww; if (Math.abs(u) > 1 || v > 1 - u * u * 0.3) return;
        const q = 0.52 - u * 0.28 + v * 0.26; l.set(X, Y, Math.abs(u) > 0.86 ? C.slime[1] : C.slime[Math.max(1, Math.min(4, Math.floor(q * 4.6)))]);
    });
    f.part(jelly);
    const cx = tx - reach * 6, cy = by - h * 0.46;
    // foam cap, leaf and floating tea leaves
    f.part((l) => { for (let i = -2; i <= 2; i++) l.ball(cx + i * 4 - reach * 5, by + 3 - h * 0.98 + Math.abs(i) * 1.6 + Math.sin(p.wave + i) * 0.8, 3.6, 2.8, C.foam, 0.12); });
    f.part((l) => { const lx = cx - reach * 5, ly = by - h; l.ball(lx + 4, ly - 2, 4.4, 2.4, C.cloth, 0.12); l.ball(lx - 3, ly - 3.4, 3.6, 2.2, C.cloth, 0.2); l.set(lx + 3, ly - 2, C.cloth[0]); });
    f.set(cx + 8, cy + 4 + Math.sin(p.wave) * 1.5, C.slime[4]).set(cx + 6, cy - 2 - Math.sin(p.wave) * 1.5, C.slime[4]).set(cx - 11, cy + 5, C.slime[4]);
    eyes(f, cx - 7, cy, 9, p, 4);
    f.set(cx - 9, cy + 5, '#ff9c8c').set(cx - 8, cy + 5, '#ff9c8c').set(cx + 5, cy + 5, '#ff9c8c').set(cx + 6, cy + 5, '#ff9c8c');
    if (p.mouth > 0.5) { f.rect(cx - 4, cy + 4, 5, 4, '#1b4a3c'); f.rect(cx - 3, cy + 7, 3, 1, '#f0605a'); } else { f.set(cx - 4, cy + 5, LINE).rect(cx - 3, cy + 6, 3, 1, LINE).set(cx, cy + 5, LINE); }
    // bowl in front
    f.part((l) => {
        const bw = 19 + p.sq * 0.8; l.each((X, Y) => { const v = (Y - by) / 9.5, u = (X + 0.5 - x) / (bw * (1 - v * v * 0.42)); if (v < 0 || v > 1 || Math.abs(u) > 1) return; l.set(X, Y, C.teal[Y - by < 2 ? 3 : u < -0.5 ? 3 : u < 0.35 ? 2 : 1]); });
        for (let i = -4; i <= 4; i++) { l.set(x + i * 4, by + 4, C.paper[2]).set(x + i * 4 + 1, by + 5, C.paper[2]).set(x + i * 4 + 2, by + 4, C.paper[2]); }
        l.rect(x - 7, g - 1, 14, 2, C.teal[0]);
    });
    for (const i of [-10, 5]) f.part((l) => l.rect(x + i, by - 1, 3, 4 + Math.round(Math.sin(p.wave + i)) + 1, C.slime[3]), null);
    if (p.fx === 'swing') { for (let i = 0; i < 12; i++) { const a = 2.2 + i * 0.17, r = 24 + (i * 7) % 14; f.ball(x - 6 + Math.cos(a) * r, by - 4 + Math.sin(a) * r * 0.7 - 4, 2.6 - (i % 3) * 0.6, 2.6 - (i % 3) * 0.6, C.slime, 0.1); } swipe(f, x - 10, by - 4, 28, 9, 1, ['#62c24e', '#e6ffb0']); }
    if (p.glow > 0.3) sparks(f, tx, cy, p.wave % 1, '#a9e866');
    return f;
}
// ---------------- BUTTER GOLEM: a melting butter block with croissant fists ----------------
const croissant = (() => {
    const s = new Px(20, 15);
    s.each((x, y) => { const u = (x + 0.5 - 10) / 9, v = (y + 0.5 - 10) / 8.6, q = u * u + v * v; if (q > 1 || y > 12) return; const in2 = ((x + 0.5 - 10) / 4) ** 2 + ((y + 0.5 - 13) / 4.4) ** 2; if (in2 < 1) return; const seg = (Math.atan2(v, u) + Math.PI) * 2.3; const k = seg % 1; s.set(x, y, k < 0.16 ? C.crust[0] : C.crust[Math.min(4, 1 + Math.floor((1 - k) * 2.4 + (q > 0.6 ? 0.9 : 0)))]); });
    return s.outline();
})();
function golem(p) {
    const f = new Px(HW, HH), x = CX + p.x, g = HG + p.y, tx = x + p.lean, w = 15 + p.sq, h = 25 - p.sq * 1.6, top = g - 7 - h;
    if (p.arm > 1.5) dust(f, x - 22, p.arm - 1.5, ['#ffe39a', '#f8b954']);
    for (const s of [6, -7]) f.part((l) => { l.rect(x + s - 4 + p.step * (s > 0 ? 2 : -2), g - 7, 9, 8, (i, j) => C.crust[j < 2 ? 3 : i < 3 ? 3 : i < 7 ? 2 : 1]); });
    const fist = (s) => {
        const sx = tx + s * (w + 1), sy = top + 9, to = p.arm <= 1 ? [sx + s * 4 - p.arm * s * 5, sy + 13 - p.arm * 28] : [sx + s * -1 - (p.arm - 1) * 16, sy - 15 + (p.arm - 1) * 32];
        f.part((l) => l.limb(sx - s * 2, sy, to[0], to[1] - 2, 2.6, 2.4, C.butter, -0.1));
        f.turn(croissant, 10, 7, to[0], to[1], p.arm * -20 * s + (s > 0 ? 10 : -10));
    };
    fist(1);
    f.part((l) => {
        l.rect(tx - w, top, w * 2, h + 1, (i, j) => C.butter[j < 3 ? 4 : i < 4 ? 3 : i > w * 2 - 5 ? 1 : 2]);
        // wrapper folded down like a tunic
        l.rect(tx - w, top + h - 9, w * 2, 10, (i, j) => { const z = (i + 2) % 8; const edge = z < 4 ? z : 7 - z; return j < edge ? null : j === edge ? '#ffffff' : i % 9 === 4 ? C.paper[1] : i < 3 ? '#ffffff' : i > w * 2 - 5 ? C.paper[1] : C.paper[2]; });
        l.rect(tx - w, top + h - 3, w * 2, 2, (i) => (i % 4 < 2 ? C.red[2] : C.paper[3]));
    });
    // molten top runs down the sides
    f.part((l) => { for (let i = -w - 1; i <= w; i++) { const d = 3 + Math.round((Math.sin(i * 0.9) + Math.sin(i * 0.37 + 1.4)) * 1.8 + Math.sin(p.wave + i * 0.3) * 0.8); l.rect(tx + i, top - 2, 1, Math.max(2, d + 2), (_, j) => (j === 0 ? '#ffffff' : p.glow > 0.4 ? C.ember[3] : C.butter[4])); } });
    f.part((l) => { l.poly([[tx - 5, top - 2], [tx + 5, top - 2], [tx + 4, top - 5], [tx - 4, top - 5]], C.leather[1]); l.ball(tx, top - 6, 5, 3, C.crust, 0.1); });
    eyes(f, tx - 11, top + 8, 11, p, 4);
    if (p.eye !== 'hurt') { f.rect(tx - 12, top + 5 + (p.eye === 'fierce' ? 1 : 0), 5, 1, C.butter[0]); f.rect(tx - 1, top + 5 + (p.eye === 'fierce' ? 1 : 0), 5, 1, C.butter[0]); }
    if (p.mouth > 0.5) { f.rect(tx - 7, top + 13, 7, 3, '#8c3a1c'); f.rect(tx - 6, top + 13, 2, 1, '#fff'); f.rect(tx - 3, top + 13, 2, 1, '#fff'); } else f.rect(tx - 7, top + 14, 6, 1, C.butter[0]);
    fist(-1);
    if (p.fx === 'swing') swipe(f, x - 10, g - 16, 36, 15, 1, ['#dc842e', '#ffe98a']);
    if (p.glow > 0.3) sparks(f, tx, top + 12, p.wave % 1, '#ffcf4c');
    return f;
}
// ---------------- CHASHU BOAR: a tied roast with a temper ----------------
function boar(p) {
    const f = new Px(HW, HH), x = CX + p.x, g = HG + p.y, dive = p.arm > 1 ? p.arm - 1 : 0, w = 19 + p.sq + dive * 2, h = 14 - p.sq * 1.2, cy = g - 5 - h + 1, hx = x - 13 + p.lean - dive * 7, hy = cy + 1 + dive * 4 - (p.arm <= 1 ? p.arm * 6 : 0);
    if (dive || p.arm > 0.6) dust(f, x + 16, 0.2 + Math.abs(Math.sin(p.wave)) * 0.5);
    for (const [s, o] of [[13, 1], [-5, -1], [8, -1], [-10, 1]]) f.part((l) => { const k = p.step * o * 4; l.limb(x + s, g - 8, x + s + k, g - 2, 3, 2.4, C.pork, o > 0 ? -0.2 : 0); l.rect(x + s + k - 3, g - 2, 5, 3, C.coffee[1]); });
    f.part((l) => { l.limb(x + w - 1, cy - 2, x + w + 4, cy - 6 + Math.sin(p.wave) * 2, 1.4, 1, C.pork); l.rect(x + w + 3, cy - 8 + Math.sin(p.wave) * 2, 3, 3, C.ember[2]); });
    // flame mane
    f.part((l) => { for (let i = 0; i < 8; i++) { const fx = x - 12 + i * 4, fh = 7 + ((i * 5) % 4) + Math.sin(p.wave * 2 + i * 1.7) * 2 + p.glow * 5; l.poly([[fx - 3, cy - h + 6], [fx + 3, cy - h + 6], [fx + 2.5 + Math.sin(p.wave + i), cy - h + 2 - fh]], C.ember[0]); l.poly([[fx - 2, cy - h + 6], [fx + 2, cy - h + 6], [fx + 1.6, cy - h + 4 - fh * 0.6]], C.ember[2]); } });
    f.part((l) => {
        l.ball(x + 2, cy, w, h, C.pork, 0.02);
        l.each((X, Y, c) => { if (!c) return; const u = X - x; if (((u + 40) % 9) < 1.4 && u > -4) l.set(X, Y, C.fat[2]); else if (((u + 41) % 9) < 1 && u > -4) l.set(X, Y, C.pork[0]); });
        l.rect(x - 2, cy - 1, w, 1, C.fat[1]);
    });
    f.part((l) => { l.poly([[hx + 1, hy - 7], [hx + 8, hy - 8], [hx + 7, hy - 14]], C.pork[1]); });
    f.part((l) => { l.poly([[hx - 9, hy - 6], [hx - 2, hy - 8], [hx - 8, hy - 13]], C.pork[2]); });
    f.part((l) => l.ball(hx, hy, 11, 10, C.pork, 0.08));
    f.part((l) => { l.ball(hx - 8, hy + 3, 5.4, 4.4, C.pork, 0.3); l.rect(hx - 11, hy + 2, 2, 2, C.pork[0]); l.rect(hx - 7, hy + 2, 2, 2, C.pork[0]); });
    f.part((l) => l.poly([[hx - 5, hy + 8], [hx - 1, hy + 9], [hx - 4, hy + 1]], C.paper[2])); f.part((l) => l.poly([[hx - 15, hy + 7], [hx - 11, hy + 9], [hx - 14, hy + 1]], C.paper[2]));
    eyes(f, hx - 6, hy - 5, 8, p);
    if (p.mouth > 0.5) f.rect(hx - 9, hy + 8, 5, 2, '#7a1c2c');
    if (p.fx === 'swing') { for (let i = 0; i < 7; i++) f.rect(x + 14 + (i % 3) * 5, cy - 10 + i * 4, 10 + (i * 5) % 9, 1, i % 2 ? '#ffffff' : '#ffc94a'); swipe(f, hx, hy, 20, 9, 1, ['#ee5a1c', '#ffc94a']); }
    if (p.glow > 0.3) for (let i = 0; i < 4; i++) f.ball(hx - 14 - i * 4, hy + 2 - i * 2, 2.6 - i * 0.4, 2 - i * 0.3, ['#c8b8d8', '#ffffff'], 0.2);
    return f;
}
// ---------------- NORI KRAKEN: an octopus wearing a rice-ball hat ----------------
function kraken(p) {
    const f = new Px(HW, HH), x = CX + p.x, g = HG + p.y, tx = x + p.lean, w = 15 + p.sq * 1.4, h = 14 - p.sq * 1.2, cy = g - 11 - h + 1;
    const leg = (i, back) => {
        const s = (i - 2.5) * 6.4, reach = p.arm > 1 && i < 3 ? p.arm - 1 : 0, lift = p.arm <= 1 && i < 3 ? p.arm : 0;
        const pts = []; for (let k = 0; k <= 7; k++) { const t = k / 7; let X = x + s * 0.55 + s * t * 0.75 - reach * t * (26 - i * 5), Y = cy + h - 4 + t * 12 - Math.sin(t * Math.PI) * 2 + Math.sin(p.wave + i * 1.3 + t * 4) * 1.6 * t - lift * t * (34 - i * 5) - reach * Math.sin(t * Math.PI) * 8 + 0; X += Math.sin(t * 5 + p.wave + i) * 1.4 * t + lift * Math.sin(t * 4) * -6; pts.push([X, Math.min(g - 1, Y)]); }
        f.part((l) => { for (let k = 0; k < 7; k++) l.limb(...pts[k], ...pts[k + 1], 3.6 - k * 0.3, 3.3 - k * 0.3, C.octo, back ? -0.22 : 0.02); for (let k = 2; k < 7; k += 2) l.set(pts[k][0], pts[k][1] + 1, C.octo[4]); });
    };
    for (const i of [1, 4]) leg(i, true);
    for (const i of [0, 5, 2, 3]) leg(i, false);
    f.part((l) => { l.ball(tx, cy, w, h, C.octo, 0.05); for (const [a, b] of [[8, -6], [10, 0], [6, 3]]) l.rect(tx + a - 1, cy + b, 2, 2, C.octo[1]); });
    eyes(f, tx - 10, cy - 1, 10, p, 4, '#ffffff');
    f.set(tx - 12, cy + 5, C.octo[4]).set(tx - 11, cy + 5, C.octo[4]).set(tx + 4, cy + 5, C.octo[4]).set(tx + 5, cy + 5, C.octo[4]);
    f.part((l) => l.ball(tx - 4, cy + 7, p.mouth > 0.5 ? 3.4 : 2.4, p.mouth > 0.5 ? 3 : 2, C.octo, 0.3)); f.rect(tx - 5, cy + 6, 2, p.mouth > 0.5 ? 3 : 1, LINE);
    // rice-ball hat with its nori strip
    const hy = cy - h + 3 - (p.sq < 0 ? 2 : 0);
    f.part((l) => { l.each((X, Y) => { const v = (Y - hy + 12) / 13, u = (X + 0.5 - tx) / (3 + v * 9); if (v < 0 || v > 1 || Math.abs(u) > 1) return; l.set(X, Y, C.rice[u > 0.5 ? 0 : (X * 3 + Y * 5) % 11 === 0 ? 1 : 2]); }); l.rect(tx - 4, hy - 5, 8, 7, (i, j) => C.nori[i < 2 ? 3 : i > 5 ? 1 : 2]); });
    if (p.fx === 'swing') { swipe(f, x - 12, cy + 6, 32, 11, 1, ['#8f50dc', '#f0d4ff']); for (let i = 0; i < 8; i++) f.ball(x - 28 - (i * 7) % 18, cy - 8 + i * 4, 2.4 - (i % 3) * 0.5, 2.4 - (i % 3) * 0.5, C.violet, -0.1); }
    if (p.glow > 0.3) sparks(f, tx, cy, p.wave % 1, '#c48cf8');
    return f;
}

function clips(draw, o = {}) {
    const bounce = o.bounce ?? 1;
    const idle = cycle(8, (a, i) => ({ sq: Math.sin(a) * bounce, wave: a, arm: Math.max(0, Math.sin(a)) * 0.08, eye: i === 5 ? 'shut' : 'open' }));
    const wind = { x: 6, lean: 3, sq: 1.6, arm: 0.9, eye: 'fierce', mouth: 0 };
    const attack = [...keys(REST, [wind, 3, 'out'], [{ x: -6, lean: -5, sq: -2, arm: 1.4, mouth: 1 }, 1, 'snap'], [{ x: -14, lean: -6, sq: 0.6, arm: 2, fx: 'swing' }, 1, 'snap'], [{ fx: null, sq: 1.6 }, 1], [REST, 2])];
    const big = { x: 9, lean: 4, sq: 3, arm: 1, eye: 'fierce', step: 0.6 };
    const heavy = [
        ...keys(REST, [{ sq: 2, x: 4, eye: 'shut' }, 2, 'out'], [big, 3, 'io']),
        ...cycle(4, (a, i) => pose(pose(REST, big), { x: 9 + (i % 2) * 2, glow: 0.4 + i * 0.2, wave: i * 1.3, mouth: i > 1 ? 1 : 0, sq: 3 + (i % 2) * 0.6 })),
        ...keys(pose(REST, big), [{ x: -2, y: o.hop ?? -14, sq: -3, lean: -2, arm: 1, glow: 1, mouth: 1 }, 1, 'snap'], [{ x: -12, y: (o.hop ?? -14) / 2, lean: -6, arm: 1.6, glow: 0, sq: -2 }, 1, 'snap'], [{ x: -18, y: 0, lean: -7, sq: 4, arm: 2, fx: 'swing', step: 0 }, 1, 'snap'], [{ fx: null, sq: 3 }, 1], [{ sq: -1, mouth: 0 }, 2, 'out'], [REST, 3])
    ];
    const guard = keys(REST, [{ sq: 3, eye: 'shut', arm: 0.45, x: 2 }, 2, 'out'], [{ sq: 2.4 }, 2], [{ sq: -1, eye: 'fierce' }, 1], [REST, 2]);
    const hit = keys(REST, [{ x: 8, lean: 6, sq: -2, eye: 'hurt', mouth: 1, arm: 0.5 }, 1, 'snap'], [{ x: 10, sq: 2.6 }, 1], [{ x: 6, lean: 2, sq: -1 }, 2], [REST, 2]);
    const dead = keys(REST, [{ x: 8, y: -8, lean: 6, sq: -3, eye: 'hurt', mouth: 1, arm: 0.8 }, 2, 'out'], [{ y: 0, sq: 5, lean: 2, arm: 0 }, 2, 'in'], [{ sq: 3 }, 1], [{ sq: 6, eye: 'shut', mouth: 0 }, 2, 'out']);
    const spin = (l) => l.map((k, i) => ({ wave: i * 0.7, ...k, wave: k.wave || i * 0.7 }));
    return Object.fromEntries(Object.entries({ idle, attack: spin(attack), heavy: spin(heavy), guard: spin(guard), hit: spin(hit), dead: spin(dead) }).map(([k, v]) => [k, v.map((q) => ({ render: () => draw(pose(REST, q)).render() }))]));
}
export const MONSTERS = {
    enemy_bean_grizzly: () => clips(grizzly), enemy_leaf_slime: () => clips(slime, { bounce: 1.5, hop: -20 }), enemy_butter_golem: () => clips(golem, { hop: -10 }),
    enemy_chashu_boar: () => clips(boar, { hop: -8 }), enemy_nori_kraken: () => clips(kraken, { bounce: 1.3 })
};
export const MONSTER_HIT = { attack: 4, heavy: 11 };
