import type { BrewBrawlApi, PickBox } from '../../types/game';
import { el } from './uiPrimitives';

export interface PreviewPickerOptions {
    api: BrewBrawlApi;
    container: HTMLElement;
    describe: (ref: string) => string;
    onPick: (ref: string) => void;
}

const contains = (b: PickBox, x: number, y: number) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
const area = (b: PickBox) => b.w * b.h;

/** The component drawn on top at a point, or a smaller one that sits entirely inside it. */
export function boxAt(boxes: PickBox[], x: number, y: number): PickBox | null {
    const hits = boxes.filter((b) => contains(b, x, y));
    const top = hits.pop();
    if (!top) return null;
    const inside = hits.filter((b) => contains(top, b.x, b.y) && contains(top, b.x + b.w, b.y + b.h) && area(b) < area(top) * 0.6);
    return inside.pop() ?? top;
}

/** Glass sheet over the live preview: hovering outlines a component, pressing it opens its editor. */
export class PreviewPicker {
    private readonly layer = el('div', 'pick-layer');
    private readonly hover = this.makeOutline('hover');
    private readonly chosen = this.makeOutline('chosen');
    private pointer: { x: number; y: number } | null = null;
    private selectedRef: string | null = null;
    private timer: number | null = null;

    constructor(private readonly options: PreviewPickerOptions) {
        this.layer.append(this.chosen.box, this.hover.box);
        this.layer.hidden = true;
        options.container.appendChild(this.layer);
        this.layer.addEventListener('pointermove', (ev) => {
            this.pointer = this.toFraction(ev);
            this.refresh();
        });
        this.layer.addEventListener('pointerleave', () => {
            this.pointer = null;
            this.refresh();
        });
        this.layer.addEventListener('click', (ev) => {
            const { x, y } = this.toFraction(ev);
            const scene = options.api.getActiveSceneKey?.();
            if (!scene) return;
            const ref = boxAt(this.boxes(), x, y)?.ref ?? `scene:${scene}`;
            this.select(ref);
            options.onPick(ref);
        });
        // Phaser also listens on the window, so a press here must not bubble on and play the game
        for (const type of ['mousedown', 'mouseup', 'mousemove', 'touchstart', 'touchmove', 'touchend', 'touchcancel']) {
            this.layer.addEventListener(type, (ev) => ev.stopPropagation(), { passive: true });
        }
        // Long maps still scroll while picking
        this.layer.addEventListener(
            'wheel',
            (ev) => {
                ev.preventDefault();
                options.container.querySelector('canvas')?.dispatchEvent(new WheelEvent('wheel', ev));
            },
            { passive: false }
        );
    }

    public setActive(active: boolean): void {
        this.layer.hidden = !active;
        if (this.timer !== null) window.clearInterval(this.timer);
        // Things move and scenes restart after an edit, so outlines follow
        this.timer = active ? window.setInterval(() => this.refresh(), 200) : null;
        if (active) this.refresh();
    }

    public select(ref: string | null): void {
        this.selectedRef = ref;
        if (!this.layer.hidden) this.refresh();
    }

    private boxes(): PickBox[] {
        return this.options.api.getPickBoxes?.() ?? [];
    }

    private toFraction(ev: MouseEvent): { x: number; y: number } {
        const rect = this.layer.getBoundingClientRect();
        return { x: (ev.clientX - rect.left) / rect.width, y: (ev.clientY - rect.top) / rect.height };
    }

    private refresh(): void {
        const boxes = this.boxes();
        this.place(this.chosen, boxes.find((b) => b.ref === this.selectedRef) ?? null);
        const over = this.pointer ? boxAt(boxes, this.pointer.x, this.pointer.y) : null;
        this.place(this.hover, over?.ref === this.selectedRef ? null : over);
    }

    private place(outline: ReturnType<PreviewPicker['makeOutline']>, box: PickBox | null): void {
        outline.box.hidden = !box;
        if (!box) return;
        const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
        Object.assign(outline.box.style, { left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) });
        outline.box.classList.toggle('label-below', box.y < 0.05);
        outline.box.classList.toggle('label-end', box.x > 0.5);
        const name = this.options.describe(box.ref);
        if (outline.label.textContent !== name) outline.label.textContent = name;
    }

    private makeOutline(kind: string): { box: HTMLElement; label: HTMLElement } {
        const box = el('div', `pick-outline ${kind}`);
        const label = el('span', 'pick-label');
        box.hidden = true;
        box.appendChild(label);
        return { box, label };
    }
}
