import { createElement, type IconNode } from 'lucide';

/**
 * Renders a crisp Lucide SVG element for Dev Studio controls without emojis or inline icon strings.
 */
export function makeLucideIcon(iconNode: IconNode, size = 15, className = 'lucide-icon'): SVGElement {
    const svg = createElement(iconNode, {
        width: String(size),
        height: String(size),
        'stroke-width': '2'
    });
    if (className) {
        svg.setAttribute('class', className);
    }
    return svg;
}

export function setButtonWithIcon(
    btn: HTMLElement | null,
    iconNode: IconNode,
    label: string,
    size = 14
): void {
    if (!btn) return;
    btn.replaceChildren(makeLucideIcon(iconNode, size), document.createTextNode(label));
}
