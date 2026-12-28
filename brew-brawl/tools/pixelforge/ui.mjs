/** 9-slice frames and card faces at 4 logical px per texel. Centres are flat so they stretch without artefacts. */
import { sheet, upscale } from './core.mjs';
import { Px, C, LINE } from './px.mjs';

export const edge = (x, y, w, h, cr) => {
    const dx = Math.min(x, w - 1 - x), dy = Math.min(y, h - 1 - y);
    if (dx < cr && dy < cr && dx + dy < cr) return -1;
    return Math.min(dx, dy, dx + dy - cr);
};
function frame(n, { cr = 1, fill, hi, lip, trim, shade }) {
    const f = new Px(n, n);
    f.each((x, y) => {
        const d = edge(x, y, n, n, cr); if (d < 0) return;
        let c = fill;
        if (d === 0) c = LINE;
        else if (trim && d === 1) c = trim[y < n / 2 ? 0 : 1];
        else if (!trim && y === n - 2) c = lip;
        else if (hi && y === (trim ? 2 : 1)) c = hi;
        else if (shade && y === n - 3) c = shade;
        f.set(x, y, c);
    });
    return upscale(f.render(), 4);
}
export const FRAMES = {
    btn_primary_9slice: () => frame(12, { fill: '#ffc233', hi: '#fff0a0', lip: '#b8651c' }),
    btn_secondary_9slice: () => frame(12, { fill: '#3a56c4', hi: '#7ca6f0', lip: '#232f78' }),
    btn_endturn_9slice: () => frame(12, { fill: '#ececec', hi: '#ffffff', lip: '#9c9c9c' }),
    btn_hud_9slice: () => frame(9, { fill: '#2c3c98', hi: '#6a8ce4', lip: '#1a2260' }),
    panel_9slice: () => frame(14, { fill: '#fff4d8', trim: ['#ffc94a', '#a85a1c'], hi: '#ffffff' }),
    card_frame_9slice: () => frame(12, { fill: '#fff4d8', trim: ['#ffc94a', '#a85a1c'] }),
    receipt_9slice: () => frame(13, { cr: 0, fill: '#fffaf0', hi: '#ffffff', lip: '#e6cfa6' })
};

// ---------------- CARD FACES (41x55 texels) ----------------
export const CW = 41, CH = 55;
/** Every card family gets its own hue and its own pattern behind the art. */
function face(r, pattern) {
    const f = new Px(CW, CH);
    f.each((x, y) => {
        const d = edge(x, y, CW, CH, 2); if (d < 0) return;
        let c = d === 0 ? LINE : d === 1 ? C.brass[y < 5 ? 4 : x < 3 || y < 26 ? 3 : 1] : d === 2 ? r[0] : r[y < 6 ? 3 : y < 11 ? 2 : (x + y) % 6 === 0 ? 1 : 2];
        if (d > 2 && y > 39) c = r[1];
        const wx = x - 5, wy = y - 15, w = edge(wx, wy, 31, 25, 1);
        if (wx >= 0 && wx < 31 && wy >= 0 && wy < 25 && w >= 0) c = w === 0 ? LINE : pattern(wx - 15, wy - 12, r);
        const vx = x - 3, vy = y - 42, v = edge(vx, vy, 35, 11, 2);
        if (vx >= 0 && vx < 35 && vy >= 0 && vy < 11 && v >= 0) c = v === 0 ? LINE : v === 1 ? r[vy < 5 ? 3 : 1] : r[0];
        f.set(x, y, c);
    });
    // cost medallion
    f.part((l) => { l.ball(7, 8, 6, 6, C.brass, 0.05); l.ball(7, 8, 4.6, 4.6, [r[0], r[0], C.stone[0]], 0); });
    // riveted corners
    for (const [x, y] of [[2, 2], [CW - 3, 2], [2, CH - 3], [CW - 3, CH - 3]]) f.set(x, y, '#ffffff');
    // gem on the lower edge of the art window
    f.art(['.o.', 'owo', 'obo', '.o.'], { o: LINE, w: r[4], b: r[2] }, 19, 38);
    return f.render();
}
const rays = (x, y, r) => { const a = Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 14); return Math.hypot(x, y) < 8 ? r[4] : a % 2 ? r[3] : r[4]; };
const bricks = (x, y, r) => ((y + 12) % 6 === 0 || (x + 15 + (Math.floor((y + 12) / 6) % 2) * 5) % 10 === 0 ? r[3] : r[4]);
const bubbles = (x, y, r) => { const q = Math.hypot(((x + 60) % 10) - 5, ((y + 60 + (Math.floor((x + 60) / 10) % 2) * 5) % 10) - 5); return q < 3.2 && q > 1.9 ? r[3] : r[4]; };
const waves = (x, y, r) => ((y + 40 + Math.round(Math.sin(x * 0.55) * 1.6)) % 6 < 2 ? r[3] : r[4]);
const checks = (x, y, r) => ((Math.floor((x + 40) / 5) + Math.floor((y + 40) / 5)) % 2 ? r[3] : r[4]);
const burst = (x, y, r) => { const d = Math.hypot(x, y * 1.2); return d < 7 ? '#ffffff' : Math.floor(d / 3) % 2 ? r[4] : r[3]; };
const GOLD = ['#7a3a10', '#b8651c', '#ef9a1e', '#ffd050', '#fff3b8'];
function back() {
    const f = new Px(CW, CH);
    f.each((x, y) => { const d = edge(x, y, CW, CH, 2); if (d >= 0) f.set(x, y, d === 0 ? LINE : d === 1 ? C.brass[y < 26 ? 3 : 1] : d === 2 ? C.stone[0] : (x + y) % 6 === 0 || (x - y + 60) % 6 === 0 ? C.stone[2] : C.stone[1]); });
    return f.render();
}
/** 0 shield, 1 strike, 2 violet, 3 green, 4 teal, 5 pink, 6 gold, 7 back. */
export const cardSheet = () => sheet([face(C.blue, bricks), face(C.red, rays), face(C.violet, bubbles), face(C.green, checks), face(C.teal, waves), face(C.pink, checks), face(GOLD, burst), back()], 4);

/** Neutral tavern crest: crossed cleavers behind a pot lid. No brand name. */
export function crest() {
    const f = new Px(48, 24);
    const knife = new Px(8, 26);
    knife.rect(1, 1, 6, 10, (i) => C.steel[i === 0 ? 4 : i < 3 ? 3 : 2]).rect(2, 11, 4, 1, C.brass[3]).rect(3, 12, 2, 12, C.leather[2]);
    knife.outline();
    f.turn(knife, 4, 13, 24, 12, -50); f.turn(knife, 4, 13, 24, 12, 50);
    f.part((l) => { l.ball(24, 12, 10, 9.6, C.brass); l.ball(24, 12, 8, 7.6, C.stone, -0.1); });
    f.part((l) => { l.rect(19, 10, 8, 6, (i) => C.paper[i < 2 ? 3 : i < 6 ? 2 : 1]); l.rect(27, 11, 2, 3, C.paper[1]); }); f.rect(20, 10, 6, 1, C.coffee[2]).set(21, 7, '#ffffff').set(22, 6, '#ffffff').set(24, 8, '#ffffff').set(25, 7, '#ffffff');
    return f.render();
}
