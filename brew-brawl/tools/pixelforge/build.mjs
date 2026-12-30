/** Renders every PixelForge asset. Usage: node tools/pixelforge/build.mjs [filter] [--out dir] [--check | --sync]
 *  --check verifies the sheet metadata in masterconfig.json and the texture budget, --sync writes the metadata. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pack, savePng, sheet } from './core.mjs';
import { HERO, HERO_HIT, STORY, HW, HH, HG } from './hero.mjs';
import { MONSTERS, MONSTER_HIT } from './monsters.mjs';
import { MENU, DROPS, CARDS, ICONS, VFX } from './items.mjs';
import { FRAMES, cardSheet, crest } from './ui.mjs';
import { BATTLE, DOOR_ANIMS, board, doorFrames, gateSheet, WELL, well, lamp, platform, stairs, title } from './dungeon.mjs';

const argv = process.argv.slice(2), outAt = argv.indexOf('--out'), check = argv.includes('--check'), sync = argv.includes('--sync');
const ROOT = outAt >= 0 ? argv[outAt + 1] : join(dirname(fileURLToPath(import.meta.url)), '../../public/assets');
const filter = argv.find((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1)) ?? '';
const FPS = { idle: 8, walk: 12, attack: 18, heavy: 15, hit: 16, guard: 14, cast: 13, cheer: 12, dead: 10, wave: 10 };
/** Logical pixels per texel: the world is chunkier than the interface. */
const WORLD = 5, UI = 4;
/** All art of the game together, as it sits in the memory of a phone (4 bytes per pixel). */
const BUDGET_MB = 10;

const jobs = {}, manifest = {}, still = (path, make) => (jobs[path] = () => make().render());
function unit(dir, key, make, hits, names) {
    const url = `${dir}/${key}_pack.png`;
    jobs[url] = () => {
        const frames = [], animations = {};
        for (const [name, list] of Object.entries(make())) {
            if (names && !names.includes(name)) continue;
            animations[name] = { start: frames.length, end: frames.length + list.length - 1, frameRate: FPS[name] ?? 10, repeat: name === 'idle' || name === 'walk' ? -1 : 0 };
            if (hits[name] !== undefined) animations[name].hitFrame = hits[name];
            frames.push(...list.map((f) => f.render()));
        }
        const { img, packed } = pack(frames);
        manifest[key] = { url: `./assets/${url}`, frameWidth: HW, frameHeight: HH, packed, displayScale: WORLD, anchorY: HG / HH, animations };
        return img;
    };
    still(`${dir}/${key}.png`, () => make().idle[0]);
}
unit('characters/hero', 'hero_barista', HERO, HERO_HIT);
unit('characters/hero', 'hero_barista_portrait', HERO, {}, ['idle', 'walk', 'wave', 'cheer']);
jobs['story/story_fall_pack.png'] = () => {
    const frames = [], animations = {};
    for (const [name, list] of Object.entries(STORY())) { animations[name] = { start: frames.length, end: frames.length + list.length - 1, frameRate: name === 'land' ? 12 : 9, repeat: name === 'land' ? 0 : -1 }; frames.push(...list.map((f) => f.render())); }
    const { img, packed } = pack(frames);
    manifest.story_fall = { url: './assets/story/story_fall_pack.png', frameWidth: HW, frameHeight: HH, packed, displayScale: 7, anchorY: 0.6, animations };
    return img;
};
jobs['story/story_well_sheet.png'] = () => {
    manifest.story_well = { url: './assets/story/story_well_sheet.png', frameWidth: WELL.w, frameHeight: WELL.h, displayScale: 8, animations: { idle: { start: 0, end: WELL.n - 1, frameRate: 14, repeat: -1 } } };
    return sheet(Array.from({ length: WELL.n }, (_, i) => well(i / WELL.n).render()), 4);
};
for (const [k, make] of Object.entries(MONSTERS)) unit('characters/enemies', k, make, MONSTER_HIT);

const strip = (dir, key, make, name, size, n, rate, loop, scale) => (jobs[`${dir}/${name}.png`] = () => {
    manifest[key] = { url: `./assets/${dir}/${name}.png`, frameWidth: size, frameHeight: size, displayScale: scale, animations: { [loop ? 'idle' : 'play']: { start: 0, end: n - 1, frameRate: rate, repeat: loop ? -1 : 0 } } };
    return sheet(Array.from({ length: n }, (_, i) => make(i / n, i).render()), n);
});
for (const [k, f] of [...Object.entries(MENU), ...Object.entries(DROPS)]) { strip('items', k, f, `${k}_sheet`, 24, 8, 7, true, UI); still(`items/${k}.png`, () => f(0)); }
for (const [k, f] of Object.entries(CARDS)) { strip('icons/cards', k.replace('card_', 'icon_'), f, `${k}_sheet`, 24, 8, 7, true, UI); still(`icons/cards/${k}.png`, () => f(0)); }
for (const [k, f] of Object.entries(VFX)) strip('vfx', k, f, k, 48, 6, 18, false, WORLD);
for (const [k, f] of Object.entries(ICONS)) still(`icons/${k}.png`, f);
for (const [k, f] of Object.entries(FRAMES)) jobs[`ui/${k}.png`] = f;

jobs['map/map_door_sheet.png'] = () => {
    const frames = doorFrames().map((f) => f.render());
    manifest.map_door = { url: './assets/map/map_door_sheet.png', frameWidth: frames[0].w, frameHeight: frames[0].h, displayScale: UI, animations: Object.fromEntries(Object.entries(DOOR_ANIMS).map(([k, [start, end, frameRate, repeat]]) => [k, { start, end, frameRate, repeat }])) };
    return sheet(frames, 8);
};
jobs['map/map_floor.png'] = platform;
jobs['map/map_stairs.png'] = stairs;
still('map/map_lamp_on.png', () => lamp(true));
still('map/map_lamp_off.png', () => lamp(false));
jobs['ui/card_textures_sheet.png'] = cardSheet;
jobs['ui/portal_isekai_sheet.png'] = gateSheet;
jobs['branding/brand_logo.png'] = crest;
jobs['backgrounds/bg_title.png'] = title;
jobs['backgrounds/bg_board.png'] = board;
for (const [k, f] of Object.entries(BATTLE)) jobs[`backgrounds/${k}.png`] = f;

if (check || sync) {
    const file = join(ROOT, '../../gameconfig/masterconfig.json'), cfg = JSON.parse(readFileSync(file));
    for (const [p, job] of Object.entries(jobs)) if (/_(sheet|pack)\.png|vfx\//.test(p) && !/ui\//.test(p)) job();
    const bad = Object.keys(manifest).filter((k) => JSON.stringify(cfg.assets.spritesheets[k]) !== JSON.stringify(manifest[k]));
    if (sync) { for (const k of bad) cfg.assets.spritesheets[k] = manifest[k]; writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n'); }
    console.log(sync ? `synced ${bad.length} sheets` : bad.length ? `MISMATCH: ${bad.join(', ')}` : `OK: ${Object.keys(manifest).length} sheets match the config`);
    const urls = new Set([...Object.values(cfg.assets.images), ...Object.values(cfg.assets.spritesheets).map((s) => s.url)]);
    // A key with a sheet never loads its still picture
    for (const k of Object.keys(cfg.assets.spritesheets)) urls.delete(cfg.assets.images[k]);
    let bytes = 0;
    for (const url of urls) {
        const png = join(ROOT, url.replace('./assets/', ''));
        if (!url.startsWith('./assets/') || !existsSync(png)) continue;
        const head = readFileSync(png);
        bytes += head.readUInt32BE(16) * head.readUInt32BE(20) * 4;
    }
    const mb = bytes / 1048576, over = mb > BUDGET_MB;
    console.log(`${over ? 'OVER BUDGET' : 'OK'}: ${mb.toFixed(2)} MB of textures, limit ${BUDGET_MB} MB`);
    process.exit(check && (bad.length || over) ? 1 : 0);
}
let n = 0; const t0 = Date.now();
for (const [path, job] of Object.entries(jobs)) if (path.includes(filter)) { savePng(join(ROOT, path), job()); n++; }
console.log(`${n} files -> ${ROOT} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
