import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const copyGameConfigs = () => {
    return {
        name: 'copy-gameconfigs',
        closeBundle() {
            const srcDir = path.resolve(process.cwd(), 'gameconfig');
            const outDir = path.resolve(process.cwd(), 'dist', 'gameconfig');
            if (!fs.existsSync(srcDir)) return;
            fs.mkdirSync(outDir, { recursive: true });
            for (const entry of fs.readdirSync(srcDir)) {
                if (entry.endsWith('.json')) {
                    fs.copyFileSync(path.join(srcDir, entry), path.join(outDir, entry));
                }
            }
        }
    };
};

/** Every file below `dir` as a path relative to it, without notes and placeholders. */
const listFiles = (dir) =>
    fs
        .readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((ent) => ent.isFile() && !/\.(md|map)$|^\.gitkeep$|^sw\.js$/.test(ent.name))
        .map((ent) => path.relative(dir, path.join(ent.parentPath, ent.name)).replace(/\\/g, '/'))
        .sort();

const hashFiles = (dir, files) => {
    const hash = createHash('sha256');
    for (const file of files) hash.update(file).update(fs.readFileSync(path.join(dir, file)));
    return hash.digest('hex').slice(0, 10);
};

const publicDir = path.resolve(process.cwd(), 'public');
const assetVersion = hashFiles(path.join(publicDir, 'assets'), listFiles(path.join(publicDir, 'assets')));
const styleVersion = hashFiles(publicDir, ['style.css']);

const versionStylesheet = () => ({
    name: 'version-stylesheet',
    transformIndexHtml: (html) => html.replace('./style.css', `./style.css?v=${styleVersion}`)
});

const generatePwaServiceWorker = () => ({
    name: 'generate-pwa-sw',
    closeBundle() {
        const distDir = path.resolve(process.cwd(), 'dist');
        if (!fs.existsSync(distDir)) return;
        const files = listFiles(distDir);
        const shipped = new Set(listFiles(path.join(publicDir, 'assets')).map((file) => `assets/${file}`));
        // Music (7 MB) is cached when first played; the Studio is not for players
        const studio = /^assets\/(EditorForms|PreviewPicker|uiPrimitives|lucideIcons|shellIcons|x)-[\w-]+\.js$/;
        const assets = files.filter((f) => shipped.has(f) && !f.startsWith('assets/audio/bgm/')).map((f) => `./${f}?v=${assetVersion}`);
        const shell = files
            .filter((f) => !shipped.has(f) && !studio.test(f) && f !== 'index.html')
            .map((f) => (f === 'style.css' ? `./style.css?v=${styleVersion}` : `./${f}`));
        const source = fs
            .readFileSync(path.resolve(process.cwd(), 'vite/sw.template.js'), 'utf8')
            .replace('__SHELL_VERSION__', hashFiles(distDir, files.filter((f) => !shipped.has(f))))
            .replace('__ASSET_VERSION__', assetVersion)
            .replace('__SHELL_URLS__', JSON.stringify(['./', ...shell]))
            .replace('__ASSET_URLS__', JSON.stringify(assets));
        fs.writeFileSync(path.join(distDir, 'sw.js'), source, 'utf-8');
    }
});

export default defineConfig({
    base: './',
    logLevel: 'warn',
    define: { __ASSET_VERSION__: JSON.stringify(assetVersion) },
    resolve: {
        // The game uses no physics: this official build leaves out Matter (110 KB)
        alias: [{ find: /^phaser$/, replacement: path.resolve(process.cwd(), 'node_modules/phaser/dist/phaser-arcade-physics.min.js') }]
    },
    build: {
        rollupOptions: {
            output: {
                manualChunks: (id) => (id.includes('node_modules/phaser/') ? 'phaser' : undefined)
            }
        },
        sourcemap: false,
        minify: 'terser',
        terserOptions: {
            compress: {
                passes: 2,
                drop_console: true,
                drop_debugger: true
            },
            mangle: {
                toplevel: true
            },
            format: {
                comments: false
            }
        }
    },
    server: {
        port: 8080
    },
    plugins: [
        versionStylesheet(),
        copyGameConfigs(),
        generatePwaServiceWorker()
    ]
});
