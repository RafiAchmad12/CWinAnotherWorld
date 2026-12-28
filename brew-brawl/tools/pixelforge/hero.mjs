/** The tavern's ingredient hunter: a chibi knight in a cooking-pot helm with a cleaver-sword and a pot-lid shield. */
import { Px, C, LINE, keys, cycle, pose } from './px.mjs';

export const HW = 120, HH = 88, HG = 74;
const CX = 56;

const cleaver = (() => {
    const p = new Px(11, 28);
    // broad flat blade: bright edge, two body tones, dark spine
    p.rect(1, 1, 8, 16, (i, j) => (i === 0 ? C.steel[4] : i === 7 ? C.steel[1] : i < 3 || i + j < 9 ? C.steel[3] : C.steel[2]));
    p.clear(1, 1); p.clear(1, 16); p.rect(5, 3, 2, 2, LINE);
    p.rect(3, 18, 5, 2, (i, j) => C.brass[3 - j]); p.rect(4, 20, 3, 5, (i, j) => C.leather[j % 2 ? 2 : 1]); p.rect(4, 25, 3, 1, C.brass[3]);
    return p.outline();
})();
const lid = (k = 1) => {
    const p = new Px(17, 19), r = 7 * k;
    p.ball(8, 9, r, 8, C.brass, -0.12); p.ball(8, 9, r - 1.4, 6.4, C.steel, 0.02);
    p.ball(8, 9, Math.max(1.4, 2.6 * k), 2.6, C.brass, 0.1); p.set(6, 5, C.steel[4]).set(5, 6, C.steel[4]);
    return p.outline();
};

/** The coffee cup the barista was holding when the floor gave way. */
const cup = (() => { const p = new Px(13, 13); p.rect(2, 3, 7, 7, (i) => ['#ffffff', '#f6f4ff', '#f6f4ff', '#f6f4ff', '#d8d6ea', '#d8d6ea', '#a8a4c4'][i]); p.rect(3, 3, 5, 1, C.leather[1]); p.rect(9, 5, 2, 1, '#d8d6ea').rect(10, 5, 1, 3, '#d8d6ea').rect(9, 8, 2, 1, '#a8a4c4'); return p.outline(); })();
const REST = {
    x: 0, y: 0, crouch: 0, lean: 0, head: [0, 0], tilt: 0, sw: [-9, 1], ang: -38, sh: [10, 3], shk: 1, legs: [[-4, 0], [4, 0]],
    cape: 0, lift: 0, plume: 0, eye: 'open', mouth: 0, glow: 0, smear: null, spin: 0, spark: 0,
    /** Loading story only: 0 barista, then +1 boots, +2 armour, +3 helm, +4 shield, 5 the full knight. */
    gear: 5
};

function capePart(f, x, y, p) {
    const top = y - 1, len = 13 - p.crouch * 0.5;
    f.part((l) => {
        for (let j = 0; j <= len; j++) {
            const t = j / len, w = 5 + t * 6, sway = -p.cape * t * t * 9 + Math.sin(t * 5 + p.wave) * t * 1.3;
            const cx = x - 2 - t * 2 + sway, yy = top + j - p.lift * t * t * 8;
            for (let i = -w; i <= w * 0.45; i++) {
                const u = (i + w) / (w * 1.45), fold = Math.sin(u * 9 + t * 2 + p.wave * 0.6);
                if (j > len - 2 && Math.sin(u * 14 + p.wave) > 0.4) continue;
                l.set(cx + i, yy, C.cape[fold > 0.55 ? 3 : fold < -0.35 ? 1 : 2]);
                l.set(cx + i, yy + 1, C.cape[1]);
            }
        }
    });
}
function head(f, x, y, p) {
    const h = new Px(40, 40), ox = 20, oy = 22;
    // plume: a long feather that trails the motion
    if (p.gear >= 3) h.part((l) => { for (let i = 0; i < 9; i++) { const t = i / 8, px = ox - 1 - t * 9 - p.plume * t * 4, py = oy - 14 - Math.sin(t * 2.6) * 4 + t * t * 7 + Math.sin(p.wave + t * 3) * t; l.rect(px, py, 2, i > 6 ? 1 : 3, (_, j) => C.cape[j === 0 ? 4 : j === 1 ? 3 : 2]); } });
    // hair and face
    h.part((l) => {
        l.ball(ox, oy, 10.5, 9.5, C.hair, 0.02);
        l.fill((X, Y) => (X - ox - 2) ** 2 / 78 + (Y - oy - 1) ** 2 / 62 < 1 && X > ox - 6, (X, Y) => C.skin[Y > oy + 6 || X > ox + 8 ? 1 : X < ox + 4 && Y < oy + 5 ? 3 : 2]);
        l.rect(ox - 7, oy, 2, 5, C.hair[2]); l.set(ox - 6, oy + 5, C.hair[1]).set(ox - 5, oy + 1, C.hair[3]);
        l.set(ox - 6, oy + 2, C.skin[2]);
    });
    const e = (X) => {
        const Y = oy + 1;
        if (p.eye === 'shut') h.rect(X - 1, Y + 2, 3, 1, LINE);
        else if (p.eye === 'happy') { h.set(X - 1, Y + 2, LINE).set(X, Y + 1, LINE).set(X + 1, Y + 2, LINE); }
        else if (p.eye === 'hurt') { h.set(X - 1, Y, LINE).set(X, Y + 1, LINE).set(X - 1, Y + 2, LINE).set(X + 1, Y + 1, LINE); }
        else { h.rect(X - 1, Y, 3, 5, '#ffffff'); h.rect(X, Y, 2, 5, LINE); h.set(X, Y + 1, '#ffffff'); h.set(X + 1, Y + 3, C.cloth[2]); if (p.eye === 'fierce') h.set(X - 1, Y - 1, LINE).set(X, Y - 1, LINE).rect(X, Y, 2, 1, LINE); }
    };
    e(ox + 1); e(ox + 7);
    h.set(ox - 2, oy + 6, '#f58c7c').set(ox - 1, oy + 6, '#f58c7c').set(ox + 9, oy + 6, '#f58c7c');
    if (p.mouth > 0.5) h.rect(ox + 4, oy + 6, 2, 2, '#8c2434'); else h.rect(ox + 4, oy + 7, 2, 1, C.skin[0]);
    if (p.gear < 3) {
        // barista: fringe blown up by the fall, green cap with a brass bean
        h.part((l) => { l.each((X, Y) => { const u = (X + 0.5 - ox) / 11, v = (Y + 0.5 - oy + 1) / 10; if (Y < oy - 3 && u * u + v * v < 1) l.set(X, Y, C.cloth[u < -0.3 ? 3 : u > 0.5 ? 1 : 2]); }); l.rect(ox + 2, oy - 8, 3, 3, (i, j) => C.brass[i + j > 2 ? 2 : 4]); });
        h.part((l) => l.rect(ox - 3, oy - 4, 17, 2, (i, j) => C.cloth[j ? 1 : 3]));
        h.part((l) => { for (let i = 0; i < 4; i++) l.rect(ox - 11 + i, oy - 5 - i - (i % 2), 2, 5, C.hair[i % 2 ? 3 : 2]); });
        f.turn(h, ox, oy + 8, x, y, p.tilt); return;
    }
    // pot helm: dome, brass rim, side handle and rivets
    h.part((l) => {
        l.each((X, Y) => { const u = (X + 0.5 - ox) / 11.5, v = (Y + 0.5 - oy + 1) / 12.5; if (Y < oy - 1 && u * u + v * v < 1) { const q = 0.62 - u * 0.4 - v * 0.34 - 0.2; l.set(X, Y, C.steel[Math.max(1, Math.min(4, Math.floor(q * 4.4 + 0.4)))]); } });
        l.rect(ox - 1, oy - 13, 3, 11, (i, j) => C.steel[i === 0 ? 4 : i === 1 ? 3 : 1]); l.rect(ox - 1, oy - 14, 3, 1, C.brass[3]);
        l.set(ox - 6, oy - 8, C.steel[4]).set(ox - 7, oy - 7, C.steel[4]).set(ox - 6, oy - 7, C.steel[4]).set(ox - 7, oy - 6, C.steel[4]);
    });
    h.part((l) => { l.rect(ox - 12, oy - 3, 25, 3, (i, j) => C.brass[j === 0 ? 4 : j === 1 ? (i > 18 ? 2 : 3) : 1]); l.rect(ox - 13, oy - 2, 1, 1, C.brass[2]); for (const i of [-9, -3, 3, 9]) l.set(ox + i, oy - 2, C.brass[0]); });
    h.part((l) => { l.rect(ox - 15, oy - 5, 2, 4, C.leather[2]); l.set(ox - 14, oy - 5, C.leather[3]); });
    f.turn(h, ox, oy + 8, x, y, p.tilt);
}
function leg(f, x, y, fx, fy, gear) {
    f.part((l) => { l.limb(x, y, fx, fy - 2, 2, 2, gear < 1 ? C.leather : C.steel); });
    if (gear < 1) f.part((l) => { l.rect(fx - 2, fy - 2, 5, 2, (i, j) => (j ? '#ffffff' : C.cape[3])); }); else f.part((l) => { l.rect(fx - 2, fy - 2, 6, 3, (i, j) => C.leather[j === 0 ? 3 : i > 3 ? 1 : 2]); l.clear(Math.round(fx) + 3, Math.round(fy) - 2); });
}
export function hero(pp) {
    const p = pose(REST, pp); p.wave = p.wave ?? 0;
    const f = new Px(HW, HH);
    if (p.lie) return lying(f, p);
    const x = CX + p.x, foot = HG + p.y, hip = foot - 7 + p.crouch, tx = x + p.lean, ty = hip - 6 + p.crouch * 0.3;
    if (p.gear >= 5) capePart(f, tx, ty - 3, p);
    leg(f, x + 2, hip, x + p.legs[1][0], foot + Math.min(0, p.legs[1][1]), p.gear);
    leg(f, x - 2, hip, x + p.legs[0][0], foot + Math.min(0, p.legs[0][1]), p.gear);
    // far arm and shield
    const plain = p.gear < 2, SLEEVE = ['#5a5478', '#a8a4c4', '#d8d6ea', '#f6f4ff', '#ffffff'], arm = plain ? SLEEVE : C.steel;
    const shx = tx + p.sh[0], shy = ty + p.sh[1];
    f.part((l) => l.limb(tx + 4, ty - 1, shx - 1, shy, 2, 1.8, arm, -0.12));
    // torso: breastplate over a green tabard, belt with a spice pouch
    if (plain) f.part((l) => {
        // white shirt, green apron with a pocket
        l.ball(tx, ty, 6.6, 6.2, SLEEVE, 0); l.rect(tx - 4, ty - 3, 9, 7, (i) => C.cloth[i < 2 ? 3 : i > 6 ? 1 : 2]);
        l.rect(x - 6, hip - 2, 12, 6, (i, j) => C.cloth[j === 0 ? 1 : i < 3 ? 3 : i > 8 ? 1 : 2]); l.rect(x - 1, hip, 5, 3, (i, j) => C.cloth[j ? 3 : 1]);
    }); else f.part((l) => {
        l.ball(tx, ty, 7, 6.2, C.steel, 0); l.rect(tx - 1, ty - 4, 5, 9, (i, j) => C.cloth[i === 0 ? 3 : i > 3 ? 1 : 2]);
        l.rect(x - 6, hip - 2, 13, 2, (i, j) => C.leather[j ? 1 : 2]); l.rect(x + 1, hip - 2, 2, 2, C.brass[3]);
        l.rect(x - 5, hip, 11, 3, (i, j) => (i > 3 && i < 8 ? C.cloth[j === 2 ? 1 : 2] : C.steel[i < 4 ? 2 : 1]));
    });
    if (!plain) f.part((l) => l.rect(x - 7, hip - 2, 4, 4, (i, j) => C.leather[j === 0 ? 3 : 2]));
    head(f, tx + p.head[0], ty - 7 + p.head[1], p);
    // scarf knot sits over the neck
    if (p.gear >= 5) f.part((l) => l.rect(tx - 5 + p.head[0] * 0.5, ty - 6, 11, 2, (i, j) => C.cape[j ? 2 : i < 6 ? 4 : 3]));
    if (p.gear >= 4) f.turn(lid(p.shk), 8, 9, shx, shy, 0);
    else f.part((l) => l.ball(shx, shy, 2.2, 2.2, plain ? C.skin : C.leather, 0.1));
    // near arm holds the cleaver
    const hx = tx + p.sw[0], hy = ty + p.sw[1];
    const blade = () => {
        if (p.gear < 5) { f.turn(cup, 5, 6, hx, hy - 2, p.ang); return; }
        f.turn(cleaver, 5, 22, hx, hy, p.ang);
        if (p.glow > 0.1) { const q = (p.ang * Math.PI) / 180, bx = hx + Math.sin(q) * 13, by = hy - Math.cos(q) * 13, r = 3 + p.glow * 4; for (let i = 0; i < 8; i++) { const a = i * 0.785 + p.spin, k = i % 2 ? r + 3 : r + 6; f.set(bx + Math.cos(a) * k, by + Math.sin(a) * k, i % 2 ? '#fff0a0' : '#ffffff'); if (p.glow > 0.6) f.set(bx + Math.cos(a) * (k + 2), by + Math.sin(a) * (k + 2), '#ffc94a'); } }
    };
    blade();
    f.part((l) => l.limb(tx - 5, ty - 1, hx, hy, 2.2, 1.8, arm));
    f.part((l) => l.ball(tx - 5, ty - 2, plain ? 2.6 : 3.6, plain ? 2.6 : 3.2, arm, 0.1));
    f.part((l) => l.ball(hx, hy, 2.2, 2.2, plain ? C.skin : C.leather, 0.1));
    if (p.smear) smear(f, tx, ty, p.smear);
    if (p.spark > 0.1) for (let i = 0; i < 6; i++) { const a = -2.6 + i * 0.42, r = 24 + p.spark * 8; f.set(x + Math.cos(a) * r, ty + Math.sin(a) * r, i % 2 ? '#fff0a0' : '#ffffff'); }
    return f;
}
/** Swing arc in three flat tones; from/to are degrees with 0 pointing up. */
function smear(f, x, y, [from, to, r, w]) {
    f.each((X, Y) => {
        const dx = X + 0.5 - x, dy = Y + 0.5 - y, d = Math.hypot(dx, dy * 1.08); let a = (Math.atan2(dx, -dy) * 180) / Math.PI;
        if (a < from) a += 360;
        const t = (a - from) / (to - from);
        if (t < 0 || t > 1 || d > r || d < r - w * t) return;
        const e = (r - d) / Math.max(1, w * t);
        f.set(X, Y, e < 0.35 ? '#ffffff' : e < 0.7 ? '#fff0a0' : '#ffa62e');
    });
}
function lying(f, p) {
    const x = CX - 4 + p.x, y = HG;
    f.part((l) => { for (let i = 0; i < 26; i++) { const h = 3 + Math.sin(i * 0.5) * 1.2 + (i > 20 ? -1 : 0); l.rect(x - 8 + i, y - h, 1, h + 1, (_, j) => C.cape[j === 0 ? 3 : i % 5 === 0 ? 1 : 2]); } });
    f.part((l) => { l.limb(x + 8, y - 4, x + 18, y - 3, 2.4, 2, C.steel); l.rect(x + 18, y - 5, 3, 5, C.leather[2]); });
    f.part((l) => { l.ball(x + 4, y - 5, 7, 4.6, C.steel); l.rect(x + 5, y - 8, 3, 7, C.cloth[2]); });
    head(f, x + 1, y - 7 + p.head[1], pose(p, { tilt: -78, eye: p.eye }));
    f.turn(cleaver, 5, 22, x + 26, y - 1, 84); f.turn(lid(1), 8, 9, x + 34, y - 4, 0, 1, 0.55);
    return f;
}

const walkLeg = (a) => [Math.cos(a) * 6, -Math.max(0, Math.sin(a)) * 4];
export const HERO = () => {
    const idle = cycle(8, (a, i) => ({ head: [0, Math.sin(a) > 0.3 ? 1 : 0], sw: [-9, 1 + (Math.sin(a - 0.6) > 0.2 ? 1 : 0)], sh: [10, 3 + (Math.sin(a - 0.4) > 0 ? 1 : 0)], crouch: Math.sin(a) > 0 ? 1 : 0, wave: a, cape: 0.12 + Math.sin(a) * 0.12, plume: Math.sin(a - 1) * 0.4, eye: i === 6 ? 'shut' : 'open' }));
    const walk = cycle(8, (a) => ({ legs: [walkLeg(a), walkLeg(a + Math.PI)], y: -Math.abs(Math.sin(a)) * 2, lean: 2, head: [0, Math.sin(a * 2) > 0 ? 1 : 0], sw: [-8 - Math.cos(a) * 3, 2], sh: [9 + Math.cos(a) * 2, 3], ang: -50, cape: 0.8 + Math.sin(a * 2) * 0.2, lift: 0.4 + Math.sin(a * 2) * 0.15, plume: 1 + Math.sin(a * 2) * 0.4, wave: a * 2 }));
    const wind = { x: -5, lean: -3, crouch: 3, head: [-1, 1], sw: [-9, -7], ang: -72, sh: [9, 0], legs: [[-7, 0], [5, 0]], cape: -0.3, eye: 'fierce', wave: 1 };
    const attack = [
        ...keys(REST, [wind, 3, 'out']),
        ...keys(pose(REST, wind), [{ x: 6, lean: 4, sw: [2, -11], ang: 10, eye: 'fierce', mouth: 1, cape: 0.8, legs: [[-9, 0], [7, 0]], smear: [-70, 60, 30, 9] }, 1, 'snap'],
            [{ x: 9, lean: 6, crouch: 3, sw: [9, 1], ang: 108, cape: 1, lift: 0.5, smear: [-20, 118, 32, 13] }, 1, 'snap'], [{ sw: [8, 4], ang: 124, smear: [60, 126, 32, 6] }, 1, 'snap'], [{ smear: null, cape: 0.5, lift: 0.2 }, 1, 'out'], [REST, 3, 'io'])
    ].map((k) => ({ wave: 0.6, ...k, smear: k.smear }));
    const up = { x: -6, lean: -4, crouch: 5, head: [-1, 2], sw: [-6, -12], ang: -18, sh: [8, -4], legs: [[-8, 0], [6, 0]], eye: 'fierce', cape: -0.2, plume: -0.6 };
    const heavy = [
        ...keys(REST, [{ crouch: 4, sw: [-10, 5], ang: -96, x: -3, eye: 'shut' }, 2, 'out'], [up, 3, 'io']),
        ...cycle(4, (a, i) => pose(up, { glow: 0.4 + i * 0.2, spin: i * 0.4, x: -6 + (i % 2), sw: [-6, -12 - (i % 2)], lift: 0.2 + i * 0.12, wave: a * 2, spark: i / 4 })),
        ...keys(pose(REST, up), [{ x: 2, y: -11, lean: 3, crouch: 0, sw: [-2, -14], ang: -34, glow: 1, legs: [[-8, 0], [2, 2]], cape: 0.9, lift: 0.9, plume: 1, mouth: 1 }, 1, 'snap'],
            [{ x: 10, y: -6, lean: 6, sw: [6, -9], ang: 50, glow: 0, smear: [-60, 80, 36, 16] }, 1, 'snap'], [{ x: 13, y: 0, crouch: 6, lean: 7, sw: [10, 5], ang: 112, head: [2, 2], legs: [[-10, 0], [6, 0]], smear: [-30, 124, 36, 18], lift: 1 }, 1, 'snap'],
            [{ smear: [70, 128, 36, 7], ang: 116, lift: 0.7 }, 1, 'snap'], [{ smear: null, lift: 0.2, cape: 0.4, mouth: 0 }, 2, 'out'], [REST, 3, 'io'])
    ].map((k) => ({ wave: 0.6, ...k }));
    const g = { sh: [11, -2], shk: 1, crouch: 4, x: 2, lean: 2, head: [-1, 1], sw: [-10, 4], ang: -100, eye: 'fierce', legs: [[-7, 0], [6, 0]], cape: 0.2 };
    const guard = keys(REST, [pose(g, { sh: [14, -3], x: 4 }), 2, 'out'], [g, 2], [{ spark: 0.6 }, 1], [{ spark: 0 }, 1], [REST, 2]);
    const hit = keys(REST, [{ x: -7, lean: -5, head: [-3, 1], tilt: -14, eye: 'hurt', mouth: 1, sw: [-11, -5], ang: -80, sh: [7, -6], cape: -0.8, lift: 0.5, legs: [[-5, 0], [8, -3]] }, 1, 'snap'], [{ x: -9, tilt: -18 }, 1], [{ x: -6, tilt: -6, legs: [[-6, 0], [5, 0]], lift: 0.1 }, 2], [REST, 2]);
    const cast = [...keys(REST, [{ sw: [6, -4], ang: 0, head: [-1, 0], eye: 'shut', crouch: 2 }, 3, 'out']), ...cycle(4, (a, i) => pose(REST, { sw: [6, -5], ang: 0, eye: 'shut', glow: 0.4 + i * 0.15, spin: i * 0.5, lift: 0.5 + Math.sin(a) * 0.2, cape: 0.5, wave: a })), ...keys(pose(REST, { sw: [6, -5], ang: 0, eye: 'happy' }), [REST, 2])];
    const cheer = cycle(8, (a, i) => ({ y: -Math.max(0, Math.sin(a)) * 9, crouch: Math.sin(a) < -0.4 ? 3 : 0, sw: [-6, -12], ang: -8 + Math.sin(a) * 12, sh: [9, -5], eye: 'happy', mouth: 1, cape: 0.3 - Math.sin(a) * 0.3, lift: Math.max(0, -Math.cos(a)) * 0.7, wave: a, legs: Math.sin(a) > 0.2 ? [[-5, 1], [4, -2]] : [[-4, 0], [4, 0]], plume: Math.sin(a), spark: i % 4 === 1 ? 0.8 : 0 }));
    const dead = [...keys(REST, [{ x: -5, tilt: -12, eye: 'hurt', mouth: 1, lean: -4, sw: [-10, -4], ang: -90 }, 2, 'out'], [{ crouch: 7, tilt: 10, x: -5, lean: 0, eye: 'shut', sw: [6, 7], ang: 120, sh: [9, 6] }, 3, 'in']), { lie: 1, head: [0, -2], eye: 'hurt' }, { lie: 1, head: [0, 1], eye: 'shut' }, { lie: 1, head: [0, 0], eye: 'shut' }].map((k) => ({ wave: 0.4, ...k }));
    const wave = cycle(8, (a) => ({ sh: [11, -9 + (Math.sin(a) > 0 ? 2 : 0)], shk: 1, eye: 'happy', mouth: 1, head: [0, Math.sin(a) > 0 ? 1 : 0], wave: a, cape: 0.2, tilt: Math.sin(a) * 4 }));
    return Object.fromEntries(Object.entries({ idle, walk, attack, heavy, guard, hit, cast, cheer, dead, wave }).map(([k, v]) => [k, v.map((q) => ({ render: () => hero(q).render() }))]));
};
/** Frame index inside the clip on which the blow lands. */
export const HERO_HIT = { attack: 4, heavy: 11 };

/** Loading story: one falling loop per piece of gear, then the landing. */
export const STORY = () => {
    const fall = (gear) => cycle(4, (a, i) => ({ gear, x: 2, y: -10, legs: [[-6 - Math.sin(a), -2 - Math.cos(a) * 2], [6 + Math.cos(a), -5 + Math.sin(a) * 2]], sw: [gear < 5 ? -13 : -9, -7 + Math.sin(a) * 2], ang: gear < 5 ? -20 + Math.sin(a) * 14 : -24, sh: [10, -6 - Math.sin(a) * 2], head: [0, Math.sin(a) > 0 ? 0 : 1], cape: 0.2 + Math.sin(a) * 0.2, lift: 1.5 + Math.sin(a) * 0.15, plume: -0.6 + Math.sin(a) * 0.4, wave: a, eye: gear < 2 ? 'hurt' : gear < 5 ? (i === 3 ? 'shut' : 'open') : 'fierce', mouth: gear < 3 ? 1 : 0, spark: gear && i === 0 ? 0.5 : 0 }));
    const drop = { y: -12, crouch: 0, sw: [-8, -9], ang: -24, sh: [10, -5], lift: 1.4, eye: 'fierce', legs: [[-5, 0], [5, -3]], wave: 1 };
    const land = keys(pose(REST, drop), [{ y: 0, crouch: 8, sw: [-10, 4], ang: -100, sh: [10, 5], lift: 0.9, legs: [[-9, 0], [8, 0]], head: [0, 2] }, 2, 'snap'], [{ lift: 0.2, crouch: 7 }, 2, 'out'], [{ crouch: 0, sw: [-4, -13], ang: 12, sh: [10, 1], lift: 0.3, cape: 0.6, eye: 'happy', mouth: 1, head: [0, 0], glow: 0.7, legs: [[-5, 0], [5, 0]] }, 4, 'out']).map((k) => ({ wave: 0.8, ...k }));
    const clips = Object.fromEntries([0, 1, 2, 3, 4, 5].map((g) => [`gear_${g}`, fall(g)])); clips.land = land;
    return Object.fromEntries(Object.entries(clips).map(([k, v]) => [k, v.map((q) => ({ render: () => hero(q).render() }))]));
};
