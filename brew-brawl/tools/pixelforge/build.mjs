/** Renders every PixelForge asset. Usage: node tools/pixelforge/build.mjs [filter] [--out dir] [--check | --sync]
 *  --check verifies the sheet metadata in masterconfig.json, --sync writes it. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { savePng, sheet } from './core.mjs';
import { UNITS, mascotFrames, FW, FH, GROUND } from './units.mjs';
import { MENU, DROPS, CARDS, ICONS, VFX } from './items.mjs';
import { FRAMES, cardSheet, portalSheet, crest } from './ui.mjs';
import { title, board, BATTLE } from './scenes.mjs';

const argv = process.argv.slice(2), outAt = argv.indexOf('--out'), check = argv.includes('--check'), sync = argv.includes('--sync');
const ROOT = outAt >= 0 ? argv[outAt + 1] : join(dirname(fileURLToPath(import.meta.url)), '../../public/assets');
const filter = argv.find((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1)) ?? '';
const FPS = { idle: 9, attack: 16, hit: 14, guard: 12, cast: 12, cheer: 10, dead: 8, wave: 10 };

/** Lays out named clips one after another and returns the matching config animation map. */
function clips(anims, cols) {
    const frames = [], animations = {};
    for (const [name, list] of Object.entries(anims)) {
        animations[name] = { start: frames.length, end: frames.length + list.length - 1, frameRate: FPS[name] ?? 10, repeat: name === 'idle' ? -1 : 0 };
        if (name === 'attack') animations[name].hitFrame = 4;
        frames.push(...list.map((f) => (f.render ? f.render() : f)));
    }
    return { img: sheet(frames, cols), animations };
}
const loop = (n, make) => Array.from({ length: n }, (_, i) => make(i / n, i));
const jobs = {}, manifest = {};
/** First frame as a still image: the fallback when a sheet cannot load. */
const still = (path, make) => (jobs[path] = () => { const f = make(); return f.render ? f.render() : f; });
const isHero = (k) => k.startsWith('hero');
for (const [key, unit] of Object.entries(UNITS)) {
    const dir = isHero(key) ? 'characters/hero' : 'characters/enemies';
    jobs[`${dir}/${key}_sheet.png`] = () => {
        const { img, animations } = clips(typeof unit === 'function' ? unit() : Object.fromEntries(Object.entries(unit).map(([n, v]) => [n, typeof v === 'function' ? v() : v])), 8);
        manifest[key] = { url: `./assets/${dir}/${key}_sheet.png`, frameWidth: FW, frameHeight: FH, displayScale: 2, anchorY: GROUND / FH, animations };
        return img;
    };
}
for (const [key, unit] of Object.entries(UNITS)) still(`${isHero(key) ? 'characters/hero' : 'characters/enemies'}/${key}.png`, () => { const a = typeof unit === 'function' ? unit() : unit; return (typeof a.idle === 'function' ? a.idle() : a.idle)[0]; });
still('characters/hero/hero_barista_portrait.png', () => mascotFrames().idle[0]);
for (const [k, f] of [...Object.entries(MENU), ...Object.entries(DROPS)]) still(`items/${k}.png`, () => f(0));
for (const [k, f] of Object.entries(CARDS)) still(`icons/cards/${k}.png`, () => f(0));
jobs['characters/hero/hero_barista_portrait_sheet.png'] = () => {
    const { img, animations } = clips(mascotFrames(), 8);
    manifest.hero_barista_portrait = { url: './assets/characters/hero/hero_barista_portrait_sheet.png', frameWidth: 168, frameHeight: 136, displayScale: 2, animations };
    return img;
};
const strip = (dir, key, make, name, size, n, rate, repeat, opts) => (jobs[`${dir}/${name}.png`] = () => {
    manifest[key] = { url: `./assets/${dir}/${name}.png`, frameWidth: size, frameHeight: size, displayScale: 2, animations: { [repeat ? 'idle' : 'play']: { start: 0, end: n - 1, frameRate: rate, repeat } } };
    return sheet(loop(n, (t, i) => make(t, i).render(opts)), n);
});
for (const [k, f] of Object.entries(MENU)) strip('items', k, f, `${k}_sheet`, 48, 8, 7, -1);
for (const [k, f] of Object.entries(DROPS)) strip('items', k, f, `${k}_sheet`, 48, 8, 7, -1);
for (const [k, f] of Object.entries(CARDS)) strip('icons/cards', k.replace('card_', 'icon_'), f, `${k}_sheet`, 48, 8, 7, -1);
for (const [k, f] of Object.entries(VFX)) strip('vfx', k, f, k, 96, 6, 18, 0, { outline: false });
for (const [k, f] of Object.entries(ICONS)) jobs[`icons/${k}.png`] = () => f().render();
for (const [k, f] of Object.entries(FRAMES)) jobs[`ui/${k}.png`] = f;
jobs['ui/card_textures_sheet.png'] = cardSheet;
jobs['ui/portal_isekai_sheet.png'] = portalSheet;
jobs['branding/brand_logo.png'] = crest;
jobs['backgrounds/bg_title.png'] = title;
jobs['backgrounds/bg_board.png'] = board;
for (const [k, f] of Object.entries(BATTLE)) jobs[`backgrounds/${k}.png`] = f;

if (check || sync) {
    const file = join(ROOT, '../../gameconfig/masterconfig.json'), cfg = JSON.parse(readFileSync(file));
    for (const [p, job] of Object.entries(jobs)) if (/_sheet\.png|vfx\//.test(p) && !/ui\//.test(p)) job();
    const same = (k) => JSON.stringify(cfg.assets.spritesheets[k]) === JSON.stringify(manifest[k]);
    const bad = Object.keys(manifest).filter((k) => !same(k));
    if (sync) { for (const k of bad) cfg.assets.spritesheets[k] = manifest[k]; writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n'); }
    console.log(sync ? `synced ${bad.length} sheets` : bad.length ? `MISMATCH: ${bad.join(', ')}` : `OK: ${Object.keys(manifest).length} sheets match the config`);
    process.exit(check && bad.length ? 1 : 0);
}
let n = 0; const t0 = Date.now();
for (const [path, job] of Object.entries(jobs)) if (path.includes(filter)) { savePng(join(ROOT, path), job()); n++; }
console.log(`${n} files -> ${ROOT} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
