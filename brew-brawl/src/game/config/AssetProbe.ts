import type { GameConfig } from '../types/config';

export interface AvailableAssetsResult {
    images: Set<string>;
    spritesheets: Set<string>;
    staticForSheets: Set<string>;
    audio: Set<string>;
}

export function isForceFallbackEnabled(): boolean {
    if (typeof window === 'undefined' || !window.location?.search) {
        return false;
    }
    const params = new URLSearchParams(window.location.search);
    return params.get('fallback') === '1' || params.get('forceFallback') === '1';
}

async function isRealAssetAvailable(url: string): Promise<boolean> {
    if (!url || typeof fetch === 'undefined') return false;
    if (url.startsWith('blob:') || url.startsWith('data:')) return true;

    const isRemoteHttp = url.startsWith('http://') || url.startsWith('https://');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1500);

    try {
        let res = await fetch(url, { method: 'HEAD', signal: controller.signal });
        if (res.status === 405) {
            res = await fetch(url, { method: 'GET', signal: controller.signal });
        }
        window.clearTimeout(timer);

        if (!res.ok) return false;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html') || ct.includes('application/xhtml')) {
            return false;
        }
        return true;
    } catch {
        window.clearTimeout(timer);
        // Slow is not missing: let the loader fetch it, and its own error path still falls back
        if (controller.signal.aborted) return true;
        // Allow external CDN URLs to attempt Phaser load (CORS on HEAD may fail while <img> succeeds)
        if (isRemoteHttp && /\.(png|jpe?g|webp|gif|svg|mp3|wav|ogg|m4a)(\?|$)/i.test(url)) {
            return true;
        }
        return false;
    }
}

export async function probeAvailableAssets(config: GameConfig): Promise<AvailableAssetsResult> {
    const images = new Set<string>();
    const spritesheets = new Set<string>();
    const staticForSheets = new Set<string>();
    const audio = new Set<string>();

    if (isForceFallbackEnabled()) {
        return { images, spritesheets, staticForSheets, audio };
    }

    const tasks: Array<Promise<void>> = [];
    const sheets = config.assets.spritesheets;

    for (const [key, url] of Object.entries(config.assets.images)) {
        if (!url) continue;
        // Keys with a sheet only need their static file when the sheet itself is missing
        if (sheets[key]) continue;
        tasks.push(
            isRealAssetAvailable(url).then((ok) => {
                if (ok) images.add(key);
            })
        );
    }

    for (const [key, sheet] of Object.entries(sheets)) {
        if (!sheet.url && !config.assets.images[key]) continue;
        tasks.push(
            isRealAssetAvailable(sheet.url).then(async (ok) => {
                if (ok) {
                    spritesheets.add(key);
                    return;
                }
                const staticUrl = config.assets.images[key];
                if (staticUrl && (await isRealAssetAvailable(staticUrl))) staticForSheets.add(key);
            })
        );
    }

    for (const [key, url] of Object.entries(config.assets.audio)) {
        if (!url) continue;
        tasks.push(
            isRealAssetAvailable(url).then((ok) => {
                if (ok) audio.add(key);
            })
        );
    }

    await Promise.allSettled(tasks);
    return { images, spritesheets, staticForSheets, audio };
}
