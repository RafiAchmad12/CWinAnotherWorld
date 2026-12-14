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

const phasermsg = () => {
    return {
        name: 'phasermsg',
        buildStart() {
            process.stdout.write(`Building for production...\n`);
        },
        buildEnd() {
            const line = "---------------------------------------------------------";
            const msg = `❤️❤️❤️ Tell us about your game! - games@phaser.io ❤️❤️❤️`;
            process.stdout.write(`${line}\n${msg}\n${line}\n`);

            process.stdout.write(`✨ Done ✨\n`);
        }
    };
};

export default defineConfig({
    base: './',
    logLevel: 'warning',
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    phaser: ['phaser']
                }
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
        copyGameConfigs(),
        phasermsg()
    ]
});
