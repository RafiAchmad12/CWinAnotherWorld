import { ChevronRight, Minus, Plus, Settings2, Trash2, type IconNode } from 'lucide';
import { makeLucideIcon } from './lucideIcons';

export function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

export function createSectionHeader(kicker: string, title: string, hintText: string): HTMLElement {
    const row = el('div', 'wb-header-row');
    const left = el('div');
    left.append(el('div', 'wb-kicker', kicker), el('h1', 'wb-title', title));
    row.append(left, el('span', 'wb-hint-pill', hintText));
    return row;
}

export function createGroupCard(title: string, actionBtn?: HTMLButtonElement): HTMLElement {
    const box = el('div', 'controls-group');
    const head = el('div', 'controls-group-head');
    head.appendChild(el('h3', 'controls-group-title', title));
    if (actionBtn) head.appendChild(actionBtn);
    box.appendChild(head);
    return box;
}

/**
 * Progressive-disclosure drawer hiding technical keys/paths/multipliers from non-IT daily flows.
 */
export function createCollapsibleAdvanced(
    label = 'Pengaturan Teknis / Lanjutan',
    children: HTMLElement[]
): HTMLDetailsElement {
    const details = document.createElement('details');
    details.className = 'advanced-drawer';

    const summary = document.createElement('summary');
    summary.className = 'advanced-summary';
    summary.append(
        makeLucideIcon(ChevronRight, 14, 'lucide-icon chevron-arrow'),
        makeLucideIcon(Settings2, 13),
        el('span', undefined, label)
    );

    const body = el('div', 'advanced-body');
    body.append(...children);

    details.append(summary, body);
    return details;
}

export function createDangerButton(label: string, onClick: () => void): HTMLButtonElement {
    const btn = el('button', 'icon-action-btn danger');
    btn.type = 'button';
    btn.append(makeLucideIcon(Trash2, 13), el('span', undefined, label));
    btn.addEventListener('click', onClick);
    return btn;
}

export function createAddRowButton(label: string, onClick: () => void, icon: IconNode = Plus): HTMLButtonElement {
    const btn = el('button', 'icon-action-btn add');
    btn.type = 'button';
    btn.append(makeLucideIcon(icon, 14), el('span', undefined, label));
    btn.addEventListener('click', onClick);
    return btn;
}

export function createTextField(
    label: string,
    value: string,
    onInput: (val: string) => void,
    options?: { fullSpan?: boolean; hint?: string; mono?: boolean }
): HTMLElement {
    const row = el('div', `field-row${options?.fullSpan ? ' full-span' : ''}`);
    row.appendChild(el('label', 'field-label', label));
    const input = el('input', `field-input${options?.mono ? ' mono-input' : ''}`);
    input.type = 'text';
    input.value = value;
    input.addEventListener('input', () => onInput(input.value));
    row.appendChild(input);
    if (options?.hint) {
        row.appendChild(el('span', 'field-hint', options.hint));
    }
    return row;
}

export function createNumberStepperField(
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onInput: (val: number) => void,
    hint?: string
): HTMLElement {
    const row = el('div', 'field-row');
    row.appendChild(el('label', 'field-label', label));
    const wrap = el('div', 'number-stepper');

    const btnMinus = el('button', 'stepper-btn');
    btnMinus.type = 'button';
    btnMinus.setAttribute('aria-label', `Kurangi ${label}`);
    btnMinus.appendChild(makeLucideIcon(Minus, 14));

    const input = el('input', 'field-input mono-num');
    input.type = 'number';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);

    const btnPlus = el('button', 'stepper-btn');
    btnPlus.type = 'button';
    btnPlus.setAttribute('aria-label', `Tambah ${label}`);
    btnPlus.appendChild(makeLucideIcon(Plus, 14));

    const apply = (next: number) => {
        const clamped = Math.max(min, Math.min(max, next));
        input.value = String(clamped);
        onInput(clamped);
    };

    input.addEventListener('input', () => {
        const parsed = Number(input.value);
        if (Number.isFinite(parsed)) onInput(Math.max(min, Math.min(max, parsed)));
    });
    btnMinus.addEventListener('click', () => apply(Number(input.value || value) - step));
    btnPlus.addEventListener('click', () => apply(Number(input.value || value) + step));

    wrap.append(btnMinus, input, btnPlus);
    row.appendChild(wrap);
    if (hint) row.appendChild(el('span', 'field-hint', hint));
    return row;
}

export function createSelectField(
    label: string,
    value: string,
    options: Array<{ value: string; label: string }>,
    onChange: (val: string) => void
): HTMLElement {
    const row = el('div', 'field-row');
    row.appendChild(el('label', 'field-label', label));
    const select = el('select', 'field-select');
    for (const opt of options) {
        const o = el('option', undefined, opt.label);
        o.value = opt.value;
        if (opt.value === value) o.selected = true;
        select.appendChild(o);
    }
    select.addEventListener('change', () => onChange(select.value));
    row.appendChild(select);
    return row;
}

export function createToggleSwitchField(
    label: string,
    checked: boolean,
    onChange: (val: boolean) => void,
    hint?: string
): HTMLElement {
    const row = el('label', 'toggle-row');
    const textWrap = el('div', 'toggle-text-wrap');
    textWrap.appendChild(el('span', 'field-label', label));
    if (hint) textWrap.appendChild(el('span', 'field-hint', hint));

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'switch-input';
    input.checked = checked;
    input.addEventListener('change', () => onChange(input.checked));

    const track = el('span', 'switch-track');
    const thumb = el('span', 'switch-thumb');
    track.appendChild(thumb);

    const switchWrap = el('span', 'switch-wrap');
    switchWrap.append(input, track);

    row.append(textWrap, switchWrap);
    return row;
}

export function createColorCardField(
    label: string,
    hexValue: string,
    onInput: (hex: string) => void
): HTMLElement {
    const card = el('div', 'color-item-card');
    const normalized = /^#[0-9a-fA-F]{6}$/.test(hexValue) ? hexValue.toUpperCase() : '#007ACC';

    const meta = el('div');
    const hexText = el('div', 'color-item-hex', normalized);
    meta.append(el('div', 'color-item-title', label), hexText);

    const picker = el('input', 'color-input');
    picker.type = 'color';
    picker.value = normalized;
    picker.addEventListener('input', () => {
        const up = picker.value.toUpperCase();
        hexText.textContent = up;
        onInput(up);
    });

    card.append(meta, picker);
    return card;
}

export function createTextureCanvas(key: string, pxSize: number): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = pxSize;
    cv.height = pxSize;
    cv.style.width = `${pxSize}px`;
    cv.style.height = `${pxSize}px`;
    cv.className = 'pixel-preview-canvas';
    cv.dataset.texKey = key;
    return cv;
}
