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

const generatePwaServiceWorker = () => {
    return {
        name: 'generate-pwa-sw',
        closeBundle() {
            const distDir = path.resolve(process.cwd(), 'dist');
            if (!fs.existsSync(distDir)) return;
            const urls = ['./'];
            const walk = (dir) => {
                for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
                    const full = path.join(dir, ent.name);
                    if (ent.isDirectory()) {
                        walk(full);
                    } else if (ent.isFile()) {
                        if (
                            ent.name === 'sw.js' ||
                            ent.name.endsWith('.map') ||
                            ent.name.endsWith('.md') ||
                            ent.name === '.gitkeep'
                        ) {
                            continue;
                        }
                        const rel = path.relative(distDir, full).replace(/\\/g, '/');
                        urls.push(`./${rel}`);
                    }
                }
            };
            walk(distDir);
            const version = `brew-brawl-${Date.now().toString(36)}`;
            const swSource = `/* Auto-generated Brew Brawl Offline PWA Service Worker */
const CACHE_NAME = '${version}';
const PRECACHE_URLS = ${JSON.stringify(urls)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isDynamic = req.mode === 'navigate' || url.pathname.includes('/gameconfig/');
  if (isDynamic) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
`;
            fs.writeFileSync(path.join(distDir, 'sw.js'), swSource, 'utf-8');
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
        generatePwaServiceWorker(),
        phasermsg()
    ]
});
