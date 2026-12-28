/** Renders all music and sound effects. Usage: node tools/soundforge/build.mjs [filter] [--out dir] [--sync | --check | --report]
 *  --sync also writes the sound entries into masterconfig.json, --check verifies them, --report prints loudness. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SR, ff, lufs, wav } from './dsp.mjs';
import { FINISH, SONGS } from './songs.mjs';
import { SFX, renderSfx } from './sfx.mjs';

const argv = process.argv.slice(2), has = (f) => argv.includes(f), outAt = argv.indexOf('--out');
const REPO = join(dirname(fileURLToPath(import.meta.url)), '../..'), ROOT = outAt >= 0 ? argv[outAt + 1] : join(REPO, 'public/assets/audio');
const filter = argv.find((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1)) ?? '';
/** Extra audio on both sides of the loop: the file stays periodic, so the encoder's padding never reaches the ears. */
const PAD = 0.12;
/** Where each tune plays, and the heat (0..1) at which each layer has fully joined. */
const PLACES = { bgm_battle_meadow: ['bg_battle_meadow'], bgm_battle_forest: ['bg_battle_forest'], bgm_battle_barren: ['bg_battle_barren'], bgm_battle_volcano: ['bg_battle_volcano'] };
const JOIN = [0, 0.45, 0.85], GAIN = 0.7, LOUD = -15;

const music = {}, audio = {};
for (const [key, make] of Object.entries(SONGS)) {
    const song = make(), n = song.stems.length, name = (i) => `bgm/${key}${n > 1 ? `_${i + 1}` : ''}.mp3`;
    music[key] = { places: PLACES[key] ?? [], gain: GAIN, loopStart: PAD, loopSec: Number(song.sec.toFixed(6)), layers: song.stems.map((_, i) => ({ url: `./assets/audio/${name(i)}`, heat: JOIN[i] })) };
    if (song.warn) console.log(`${key}: melody rubs against the chord at ${song.warn.join(', ')}`);
    if (has('--check') || !`bgm/${key}$`.includes(filter)) continue;
    const { echoSteps = 0, ...fin } = FINISH[key] ?? {};
    song.stems.forEach((s) => s.finish({ ...fin, echo: echoSteps * song.step }));
    const sum = ['l', 'r'].map((c) => song.stems[0][c].map((_, i) => song.stems.reduce((a, s) => a + s[c][i], 0)));
    const quiet = sum.map((c) => c.map((x) => x * 0.1)), g = 10 ** ((LOUD + (n > 1 ? 0 : -3) - (lufs(quiet) + 20)) / 20);
    if (has('--report')) console.log(key, song.sec.toFixed(1) + 's', 'layers', song.stems.map((s) => lufs([s.l, s.r].map((c) => c.map((x) => x * g)))).join(' / '), 'peak', Math.max(...sum.map((c) => c.reduce((a, x) => Math.max(a, Math.abs(x * g)), 0))).toFixed(2));
    mkdirSync(join(ROOT, 'bgm'), { recursive: true });
    const pad = Math.round(PAD * 2 * SR);
    song.stems.forEach((s, i) => { const ch = [s.l, s.r].map((c) => { const o = new Float32Array(s.n + pad); for (let k = 0; k < o.length; k++) o[k] = c[k % s.n] * g; return o; }); ff(['-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', '-joint_stereo', '1', join(ROOT, name(i))], wav(ch)); });
}
let count = 0;
for (const [key, def] of Object.entries(SFX)) for (let v = 0; v < def[1]; v++) {
    const id = v ? `${key}_${v + 1}` : key; audio[id] = `./assets/audio/sfx/${id}.mp3`;
    if (has('--check') || !`sfx/${id}$`.includes(filter)) continue;
    mkdirSync(join(ROOT, 'sfx'), { recursive: true });
    ff(['-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', join(ROOT, `sfx/${id}.mp3`)], wav(renderSfx(def, v))); count++;
}
if (has('--sync') || has('--check')) {
    const file = join(REPO, 'gameconfig/masterconfig.json'), cfg = JSON.parse(readFileSync(file)), a = cfg.assets;
    if (has('--sync')) { a.audio = audio; a.music = music; writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n'); console.log('config synced'); }
    else { const bad = JSON.stringify(a.audio) !== JSON.stringify(audio) || JSON.stringify(a.music) !== JSON.stringify(music); console.log(bad ? 'MISMATCH: run with --sync, or keep your own sounds' : `OK: ${Object.keys(audio).length} effects, ${Object.keys(music).length} tunes match the config`); process.exit(bad ? 1 : 0); }
}
console.log(`${count} effects -> ${ROOT}`);
