import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const devSaveConfigPlugin = () => ({
    name: 'dev-save-config',
    configureServer(server) {
        server.middlewares.use('/__dev/save-config', (req, res, next) => {
            if (req.method !== 'POST') {
                next();
                return;
            }
            const MAX_BODY_BYTES = 8 * 1024 * 1024;
            let body = '';
            let overflow = false;
            req.on('data', (chunk) => {
                body += chunk;
                if (body.length > MAX_BODY_BYTES) {
                    overflow = true;
                    res.statusCode = 413;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ ok: false, error: 'Config payload exceeds 8MB limit' }));
                    req.destroy();
                }
            });
            req.on('end', () => {
                if (overflow) return;
                try {
                    const parsed = JSON.parse(body);
                    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                        res.statusCode = 400;
                        res.setHeader('Content-Type', 'application/json');
                        res.end(JSON.stringify({ ok: false, error: 'Config must be a JSON object' }));
                        return;
                    }
                    const targetPath = path.resolve(process.cwd(), 'gameconfig', 'masterconfig.json');
                    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
                    fs.writeFileSync(targetPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf-8');
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ ok: true, path: 'gameconfig/masterconfig.json' }));
                } catch (err) {
                    res.statusCode = 500;
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
                }
            });
        });
    }
});

export default defineConfig({
    base: './',
    define: { __ASSET_VERSION__: JSON.stringify('') },
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    phaser: ['phaser']
                }
            }
        },
    },
    server: {
        port: 8080
    },
    plugins: [devSaveConfigPlugin()]
});
