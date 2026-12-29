import { GameStore } from './GameStore';

/** Chrome's install event; not part of the standard DOM types. */
interface InstallPromptEvent extends Event {
    prompt(): Promise<unknown>;
}

/** `prompt`: the browser can show its install dialog. `manual`: iOS, where only the share menu can install. */
export type InstallMode = 'prompt' | 'manual' | null;

let installEvent: InstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
const notifyInstall = () => installListeners.forEach((listener) => listener());

function isInstalledApp(): boolean {
    return (
        (navigator as Navigator & { standalone?: boolean }).standalone === true ||
        window.matchMedia('(display-mode: standalone)').matches ||
        // Our own fullscreen also matches this query, so it only counts when no element asked for it
        (window.matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement)
    );
}

export function getInstallMode(): InstallMode {
    if (isInstalledApp()) return null;
    if (installEvent) return 'prompt';
    // iPadOS calls itself a Mac. In-app browsers and WebViews leave out "Safari" and cannot install
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    return ios && /Safari\//.test(ua) ? 'manual' : null;
}

export function promptInstall(): void {
    const event = installEvent;
    if (!event) return;
    // The browser accepts each event only once
    installEvent = null;
    notifyInstall();
    event.prompt().catch(() => {
        // Refused, for example because the same tap just entered fullscreen: the next tap can try again
        installEvent = event;
        notifyInstall();
    });
}

/** Calls back whenever installing becomes possible or impossible. Returns the unsubscribe function. */
export function onInstallChange(listener: () => void): () => void {
    installListeners.add(listener);
    return () => installListeners.delete(listener);
}

/** True while a phone player still sees the browser bars and a tap would hide them. */
export function needsFullscreenTap(): boolean {
    return (
        document.fullscreenEnabled === true &&
        !document.fullscreenElement &&
        // An installed game is fullscreen from the start
        !window.matchMedia('(display-mode: fullscreen)').matches &&
        window.matchMedia('(pointer: coarse)').matches &&
        document.body.classList.contains('prod-mode') &&
        GameStore.getConfig()?.render.autoFullscreen === true
    );
}

/**
 * Hides the browser bars on any tap while they show, so an accidental swipe out of fullscreen is undone
 * by the next tap. Browsers refuse without a tap, and differ in which event of the tap they accept.
 */
function bindAutoFullscreen(): void {
    let pending = false;
    const enter = () => {
        if (pending || navigator.userActivation?.isActive === false || !needsFullscreenTap()) return;
        pending = true;
        document.documentElement
            .requestFullscreen({ navigationUI: 'hide' })
            .then(() => {
                const orientation = screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> };
                // Not every phone allows the lock; fullscreen works without it
                orientation?.lock?.('portrait').catch(() => {});
            })
            .catch(() => {
                // Refused: the game plays on inside the tab and the next tap tries again
            })
            .finally(() => {
                pending = false;
            });
    };
    for (const type of ['pointerup', 'touchend', 'click']) {
        document.addEventListener(type, enter, { capture: true, passive: true });
    }
}

/** Everything that makes the page behave like an app instead of a website. */
export function initAppShell(): void {
    window.addEventListener('beforeinstallprompt', (ev) => {
        ev.preventDefault();
        installEvent = ev as InstallPromptEvent;
        notifyInstall();
    });
    window.addEventListener('appinstalled', () => {
        installEvent = null;
        notifyInstall();
    });
    bindAutoFullscreen();
}

/** Call once the game is loaded, so filling the offline cache never competes with the first start. */
export function registerServiceWorker(): void {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
        // Not available in some embedded WebViews
    });
}
