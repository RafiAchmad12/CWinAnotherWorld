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
            const studioChunks = /^assets\/(EditorForms|PreviewPicker|uiPrimitives|lucideIcons|shellIcons|x)-[\w-]+\.js$/;
            const walk = (dir) => {
                for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
                    const full = path.join(dir, ent.name);
                    if (ent.isDirectory()) {
                        walk(full);
                    } else if (ent.isFile()) {
                        const rel = path.relative(distDir, full).replace(/\\/g, '/');
                        if (
                            // Music (7 MB) is cached when first played; the Studio is not for players
                            rel.startsWith('assets/audio/bgm/') ||
                            studioChunks.test(rel) ||
                            ent.name === 'sw.js' ||
                            ent.name.endsWith('.map') ||
                            ent.name.endsWith('.md') ||
                            ent.name === '.gitkeep'
                        ) {
                            continue;
                        }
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

  // Page and config: newest first, saved copy when offline. Query strings (?demo, ?_t) share one copy
  const isPage = req.mode === 'navigate';
  if (isPage || url.pathname.includes('/gameconfig/')) {
    const key = isPage ? './' : url.origin + url.pathname;
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(key, copy));
          }
          return res;
        })
        .catch(() => caches.match(key).then((r) => r || Response.error()))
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

export default defineConfig({
    base: './',
    logLevel: 'warn',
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
        copyGameConfigs(),
        generatePwaServiceWorker()
    ]
});
