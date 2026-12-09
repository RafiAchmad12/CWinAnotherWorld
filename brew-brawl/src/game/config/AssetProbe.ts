import type { GameConfig } from '../types/config';

export interface AvailableAssetsResult {
    images: Set<string>;
    spritesheets: Set<string>;
    audio: Set<string>;
}

async function isRealAssetAvailable(url: string): Promise<boolean> {
    if (!url || typeof fetch === 'undefined') return false;
    if (url.startsWith('blob:') || url.startsWith('data:')) return true;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);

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
        return false;
    }
}

export async function probeAvailableAssets(config: GameConfig): Promise<AvailableAssetsResult> {
    const images = new Set<string>();
    const spritesheets = new Set<string>();
    const audio = new Set<string>();

    const tasks: Array<Promise<void>> = [];
    const sheets = config.assets.spritesheets;

    for (const [key, url] of Object.entries(config.assets.images)) {
        if (!url || sheets[key]) continue;
        tasks.push(
            isRealAssetAvailable(url).then((ok) => {
                if (ok) images.add(key);
            })
        );
    }

    for (const [key, sheet] of Object.entries(sheets)) {
        if (!sheet.url) continue;
        tasks.push(
            isRealAssetAvailable(sheet.url).then((ok) => {
                if (ok) spritesheets.add(key);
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
    return { images, spritesheets, audio };
}
