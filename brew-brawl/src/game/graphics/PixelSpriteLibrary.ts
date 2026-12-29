import type { ThemePalette } from '../types/config';

export function parseHexRgb(hex: string): [number, number, number] {
    const clean = (hex || '#000000').trim().replace('#', '');
    if (clean.length === 3) {
        const r = parseInt(clean[0] + clean[0], 16) || 0;
        const g = parseInt(clean[1] + clean[1], 16) || 0;
        const b = parseInt(clean[2] + clean[2], 16) || 0;
        return [r, g, b];
    }
    const r = parseInt(clean.slice(0, 2), 16) || 0;
    const g = parseInt(clean.slice(2, 4), 16) || 0;
    const b = parseInt(clean.slice(4, 6), 16) || 0;
    return [r, g, b];
}

export function rgbToHex(r: number, g: number, b: number): string {
    const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
    const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function mixHex(hexA: string, hexB: string, t: number): string {
    const clamped = Math.max(0, Math.min(1, t));
    const [r1, g1, b1] = parseHexRgb(hexA);
    const [r2, g2, b2] = parseHexRgb(hexB);
    return rgbToHex(
        r1 + (r2 - r1) * clamped,
        g1 + (g2 - g1) * clamped,
        b1 + (b2 - b1) * clamped
    );
}

export function lightenHex(hex: string, amount: number): string {
    return mixHex(hex, '#FFFFFF', amount);
}

export function darkenHex(hex: string, amount: number): string {
    return mixHex(hex, '#000000', amount);
}

export function hexToRgba(hex: string, alpha: number): string {
    const [r, g, b] = parseHexRgb(hex);
    const a = Math.max(0, Math.min(1, alpha));
    return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

const DEFAULT_CHAR_PALETTE: Record<string, string | null> = {
    '.': null,
    K: '#1E1410', // outline ink
    W: '#FFFAF2', // warm white
    S: '#F7CBA4', // skin
    R: '#D94343', // crimson red
    r: '#9E2626', // dark red
    B: '#6B4226', // coffee brown
    b: '#422513', // dark roast
    C: '#C98A55', // caramel / crust
    G: '#4EA862', // matcha green
    g: '#2E7340', // dark green
    Y: '#F4B942', // golden yellow
    y: '#C98A18', // dark gold
    U: '#3B82C4', // blue
    u: '#225285', // dark blue
    M: '#94A3B8', // steel grey
    m: '#475569', // dark metal
    P: '#F28CA6', // pink
    O: '#E86F2C', // orange
    E: '#E6D3B3', // cream / noodle
    N: '#1E462F', // nori dark seaweed
    n: '#2C6143' // nori highlight
};

export const BUILTIN_PIXEL_SPRITES: Record<string, string[]> = {
    hero_barista: [
        '.....KKKKKK.....',
        '....KBBCCBBK....',
        '...KBBBBBBBBKK..',
        '....KSSSSSSK....',
        '....KSKWKWSK....',
        '....KSSSSSSK....',
        '...KKGGGGGGKK...',
        '..KWWGGYYGGWWK..',
        '..KWWGGGGGGWWK..',
        '..KSSGGggGGKKM..',
        '...KKGGggGGKMMK.',
        '....KggGGggKKmK.',
        '....KbbKKbbK.K..',
        '....KbbKKbbK....',
        '...KKbbKKbbKK...',
        '...KKKK..KKKK...'
    ],
    hero_chef: [
        '....KKKKKKKK....',
        '...KWWWWWWWWK...',
        '...KWWWRRWWWK...',
        '....KSSSSSSK....',
        '....KSKWKWSK....',
        '....KSSSSSSK....',
        '...KKRRRRRRKK...',
        '..KRRWWWRRWWKK..',
        '..KRRWWWRRWWKMK.',
        '..KSSRRrrRRKMMK.',
        '...KKRRrrRRKmMK.',
        '....KrrRRrrK.K..',
        '....KmmKKmmK.K..',
        '....KmmKKmmK....',
        '...KKmmKKmmKK...',
        '...KKKK..KKKK...'
    ],
    enemy_bean_grizzly: [
        '..KKK......KKK..',
        '.KBBBK....KBBBK.',
        '.KBCBK.KK.KBCBK.',
        '..KBBBBBBBBBBK..',
        '.KBBCCBBBBCCBBK.',
        '.KBBKWWBBWWKBBK.',
        '.KBBKWKBBKWKBBK.',
        '.KBBBBCCCCBBBBK.',
        '.KBBBCKWWKCBBBK.',
        '..KBBBCCCCBBBK..',
        '..KBBBBbbBBBBK..',
        '.KBBBBbCCbBBBBK.',
        '.KBBKBBbbBBKBBK.',
        '..KK.KBBBBK.KK..',
        '.....KbbKbbK....',
        '.....KKK.KKK....'
    ],
    enemy_leaf_slime: [
        '.....KK..KK.....',
        '....KWWKKWWK....',
        '...KWWWWWWWWK...',
        '...KKWWWWWWKK...',
        '..KGGGGGGGGGGK..',
        '.KGGWWGGGGGGGGK.',
        '.KGGKWWGGWWKGGK.',
        '.KGGKWKGGKWKGGK.',
        '.KGGGGGGGGGGGGK.',
        '.KGGGGGKKGGGGGK.',
        'KGGGGGGGGGGGGGGK',
        'KggGGGGGGGGGGggK',
        'KggggGGGGGGggggK',
        '.KggggggggggggK.',
        '..KKKKKKKKKKKK..',
        '................'
    ],
    enemy_butter_golem: [
        '....KKKKKKKK....',
        '...KYYYYYYYYK...',
        '..KYYCCCCCCYYK..',
        '.KYYWWYYYYYYYYK.',
        '.KYYKRRYYRRKYYK.',
        '.KYYKYYKKYYKYYK.',
        'KYYCCCCCCCCCCYYK',
        'KYYYYYYYYYYYYYYK',
        'KyyYYCCCCCCYYyyK',
        'KyyKYYYYYYYYKyyK',
        '.KK.KYYyyYYK.KK.',
        '....KCCYYCCK....',
        '...KYYK..KYYK...',
        '...KyyK..KyyK...',
        '..KKKKK..KKKKK..',
        '................'
    ],
    enemy_chashu_boar: [
        '..KK........KK..',
        '.KPPK.KKKK.KPPK.',
        '..KBBBBBBBBBBK..',
        '.KBBCCBBBBBBBBK.',
        '.KBBKWWBBWWKBBK.',
        '.KBBKWKBBKWKBBK.',
        '.KBBPPPPPPPPBBK.',
        '.KWWPKPKKPKPWWK.',
        '..KKPPPPPPPPKK..',
        '..KBBBBBBBBBBK..',
        '.KBBPPPPPPPPBBK.',
        '.KBBbbBBBBbbBBK.',
        '..KBBKBBBBKBBK..',
        '...KK.KbbK.KK...',
        '......KbbK......',
        '......KKKK......'
    ],
    enemy_nori_kraken: [
        '....KKKKKKKK....',
        '...KNNNNNNNNK...',
        '..KNnNNNNNNnNK..',
        '..KNNNNNNNNNNK..',
        '.KNNKYYKKYYKNNK.',
        '.KNNKYKnnKYKNNK.',
        '.KNNNNNNNNNNNNK.',
        '.KNNnRRRRRRnNNK.',
        '..KNNNNNNNNNNK..',
        '..KKNnNNNNnNKK..',
        '.KRRKRRKKRRKRRK.',
        '.KrrKrrKKrrKrrK.',
        'KrrK.KrrKrrK.Krr',
        '.KK..KrrKrrK..KK',
        '.....KKK.KKK....',
        '................'
    ],
    menu_americano: [
        '......KK....',
        '.....KGGK...',
        '..KKKKKKKK..',
        '..KWWWWWWK..',
        '...KBBBBK...',
        '...KBWWBK...',
        '...KBBBBK...',
        '...KbbWWK...',
        '...KbbbbK...',
        '....KbbK....',
        '....KKKK....',
        '............'
    ],
    menu_matcha: [
        '......KK....',
        '.....KWWK...',
        '..KKKKKKKK..',
        '..KWWWWWWK..',
        '...KWWWWK...',
        '...KGGGGK...',
        '...KGGGGK...',
        '...KggGGK...',
        '...KggggK...',
        '....KggK....',
        '....KKKK....',
        '............'
    ],
    menu_croissant: [
        '............',
        '....KKKK....',
        '..KKYYYYKK..',
        '.KYYCCCCYYK.',
        'KYYCYYYYCYYK',
        'KyyCYYYYCyyK',
        'KyyKYYYYKyyK',
        '.KK.KCCK.KK.',
        '....KKKK....',
        '............',
        '............',
        '............'
    ],
    menu_tonkotsu: [
        '....KWWK....',
        '...KWWWWK...',
        '.KKKKKKKKKK.',
        '.KEEYYPPWWK.',
        '.KEEEEEEEEK.',
        '.KRRRRRRRRK.',
        '..KRRRRRRK..',
        '...KRRRRK...',
        '....KKKK....',
        '............',
        '............',
        '............'
    ],
    menu_shoyu: [
        '...KW..WK...',
        '....KWWK....',
        '.KKKKKKKKKK.',
        '.KNNYYPPWWK.',
        '.KBBBBBBBBK.',
        '.KrrrrrrrrK.',
        '..KrrrrrrK..',
        '...KrrrrK...',
        '....KKKK....',
        '............',
        '............',
        '............'
    ],
    icon_portafilter: [
        '....KKKKK...',
        '...KMWMMMK..',
        '...KmmmmmK..',
        '....KKKKK...',
        '.....KCBK...',
        '.....KBBK...',
        '.....KBBK...',
        '.....KBBK...',
        '.....KbbK...',
        '.....KKKK...',
        '............',
        '............'
    ],
    icon_steam: [
        '....KKKK....',
        '..KKWWWWKK..',
        '.KWWYYYYWWK.',
        '.KWYOOOOYWK.',
        '.KWOORROOWK.',
        '..KWWOOOWK..',
        '...KKWWKK...',
        '..KWWKKWWK..',
        '...KK..KK...',
        '............',
        '............',
        '............'
    ],
    icon_tray: [
        '............',
        '..KKKKKKKK..',
        '.KUUUUUUUUK.',
        '.KUWWWWWWUK.',
        '.KUWUUUUWUK.',
        '.KUWUUUUWUK.',
        '..KUWWWWUK..',
        '...KUUUUUK..',
        '....KuuUK...',
        '.....KKK....',
        '............',
        '............'
    ],
    icon_apron: [
        '....KKKK....',
        '...KGGGGK...',
        '..KGGWWGGK..',
        '..KGGGGGGK..',
        '..KGGYYGGK..',
        '..KGGGGGGK..',
        '..KggGGggK..',
        '..KggggggK..',
        '...KKKKKK...',
        '............',
        '............',
        '............'
    ],
    icon_doubleshot: [
        '.KKKK..KKKK.',
        'KYYYYKKYYYYK',
        'KYBBYKKYBBYK',
        'KYYYYKKYYYYK',
        '.KKKK..KKKK.',
        '....KYYK....',
        '...KYYYYK...',
        '....KYYK....',
        '.....KK.....',
        '............',
        '............',
        '............'
    ],
    icon_quicksip: [
        '....KKKK....',
        '....KGGK....',
        '..KKKGGKKK..',
        '..KGGGGGGK..',
        '..KGGWWGGK..',
        '..KGGGGGGK..',
        '..KKKGGKKK..',
        '....KGGK....',
        '....KKKK....',
        '............',
        '............',
        '............'
    ],
    icon_ladle: [
        '..KKKKK.....',
        '.KMMMMMK....',
        '.KmWWmmK....',
        '..KKKKK.....',
        '....KmmK....',
        '.....KmmK...',
        '......KBBK..',
        '.......KBBK.',
        '........KKK.',
        '............',
        '............',
        '............'
    ],
    icon_chili: [
        '......KKK...',
        '.....KGGK...',
        '....KRRRRK..',
        '...KRRRRRK..',
        '..KRRWWrrK..',
        '..KRRRRrrK..',
        '..KRRrrrK...',
        '...KrrrK....',
        '....KKK.....',
        '............',
        '............',
        '............'
    ],
    icon_wok: [
        '....KKKK....',
        '...KmmmmK...',
        '.KKMMMMMMKK.',
        'KMMWWmmmmMMK',
        'KmmmmmmmmmmK',
        '.KKKKKKKKKK.',
        '..KMMMMMMK..',
        '...KKKKKK...',
        '............',
        '............',
        '............',
        '............'
    ],
    icon_broth_boost: [
        '....KWWK....',
        '...KWWWWK...',
        '..KKKKKKKK..',
        '.KYYYYYYYYK.',
        '.KYOOYYOOYK.',
        '.KYYYYYYYYK.',
        '..KyyyyyyK..',
        '...KKKKKK...',
        '............',
        '............',
        '............',
        '............'
    ],
    icon_tamago: [
        '....KKKK....',
        '..KKWWWWKK..',
        '.KWWWWWWWWK.',
        '.KWWYYYYWWK.',
        '.KWYYOOYYWK.',
        '.KWWYYYYWWK.',
        '.KWWWWWWWWK.',
        '..KKWWWWKK..',
        '....KKKK....',
        '............',
        '............',
        '............'
    ],
    intent_attack: [
        '.........KK.',
        '........KMWK',
        '.......KMWK.',
        '......KMWK..',
        '..KK.KMWK...',
        '..KMKMWK....',
        '...KMMK.....',
        '..KBYBK.....',
        '.KBYK.KK....',
        '.KKK........',
        '............',
        '............'
    ],
    intent_heavy: [
        '.....KK.....',
        '....KORK....',
        '...KOYORK...',
        '..KROYYORK..',
        '.KRRYYYYORK.',
        '.KRYWWWWYRK.',
        '.KRYWWWWYRK.',
        '..KRYYYYRK..',
        '..KKRRRRKK..',
        '....KKKK....',
        '............',
        '............'
    ],
    intent_block: [
        '..KKKKKKKK..',
        '.KUUUUUUUUK.',
        '.KUWWWWWWUK.',
        '.KUWUUUUWUK.',
        '.KUWUUUUWUK.',
        '.KUUUUUUUUK.',
        '..KUUUUUUK..',
        '...KuuuUK...',
        '....KuuK....',
        '.....KK.....',
        '............',
        '............'
    ],
    icon_energy: [
        '.....KKKK...',
        '....KYYYK...',
        '...KYYWK....',
        '..KYYWKKKK..',
        '.KYYYYYYYK..',
        '..KKKKYYK...',
        '....KYYK....',
        '...KYYK.....',
        '..KYKK......',
        '..KK........',
        '............',
        '............'
    ],
    icon_shield: [
        '..KKKKKKKK..',
        '.KUUUUUUUUK.',
        '.KUWWWWWWUK.',
        '.KUWUUUUWUK.',
        '.KUUUUUUUUK.',
        '..KUUUUUUK..',
        '...KuuuUK...',
        '....KuuK....',
        '.....KK.....',
        '............',
        '............',
        '............'
    ],
    icon_buff: [
        '....KKKK....',
        '...KOOOOK...',
        '..KOOYYOOK..',
        '.KOYWWWWYOK.',
        '.KOYWWWWYOK.',
        '..KYYYYYYK..',
        '...KYYYYK...',
        '....KYYK....',
        '.....KK.....',
        '............',
        '............',
        '............'
    ],
    icon_sound_on: [
        '......KK....',
        '....KKMK.KK.',
        '..KKMMMK..KK',
        '.KMMMMMK.K.K',
        '.KMMMMMK.K.K',
        '.KMMMMMK.K.K',
        '..KKMMMK..KK',
        '....KKMK.KK.',
        '......KK....',
        '............',
        '............',
        '............'
    ],
    icon_sound_off: [
        '......KK....',
        '....KKMK....',
        '..KKMMMK.K.K',
        '.KMMMMMK..K.',
        '.KMMMMMK.K.K',
        '.KMMMMMK....',
        '..KKMMMK....',
        '....KKMK....',
        '......KK....',
        '............',
        '............',
        '............'
    ],
    icon_install: [
        '....KKKK....',
        '....KYYK....',
        '....KYYK....',
        '.KKKKYYKKKK.',
        '..KYYYYYYK..',
        '...KYYYYK...',
        '....KYYK....',
        '.KK..KK..KK.',
        '.KWK....KWK.',
        '.KWWWWWWWWK.',
        '.KKKKKKKKKK.',
        '............'
    ],
    icon_back: [
        '............',
        '.....KK.....',
        '....KWWK....',
        '...KWWWK....',
        '..KWWWWKKKK.',
        '.KWWWWWWWWK.',
        '..KWWWWKKKK.',
        '...KWWWK....',
        '....KWWK....',
        '.....KK.....',
        '............',
        '............'
    ],
    icon_star_filled: [
        '.....KK.....',
        '....KYYK....',
        '.KKKKYYKKKK.',
        'KYYYYYYYYYYK',
        '.KYYYYYYYYK.',
        '..KYYYYYYK..',
        '..KYYKKYYK..',
        '.KYYK..KYYK.',
        '.KKK....KKK.',
        '............',
        '............',
        '............'
    ],
    icon_star_empty: [
        '.....KK.....',
        '....KMMK....',
        '.KKKKMMKKKK.',
        'KMMMMMMMMMMK',
        '.KmmmmmmmmK.',
        '..KmmmmmmK..',
        '..KmmKKmmK..',
        '.KmmK..KmmK.',
        '.KKK....KKK.',
        '............',
        '............',
        '............'
    ],
    icon_check: [
        '............',
        '.........KK.',
        '........KGGK',
        '.......KGGK.',
        '.KK...KGGK..',
        'KGGK.KGGK...',
        '.KGGKGGK....',
        '..KGGGK.....',
        '...KKK......',
        '............',
        '............',
        '............'
    ]
};

export interface ShadedPixelGrid {
    width: number;
    height: number;
    pixels: Array<Array<string | null>>;
    inkMask: boolean[][];
}

function hashString(input: string): number {
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

/**
 * Generates a deterministic symmetrical 16-bit pixel-art creature/icon matrix with
 * distinct silhouette contrast, directional shading tones, and crisp ink outline.
 */
export function generateDeterministicMatrix(
    key: string,
    palette: ThemePalette
): { matrix: string[]; colorMap: Record<string, string | null> } {
    const seed = hashString(key);
    const isHeroOrEnemy = key.startsWith('enemy_') || key.startsWith('hero_');
    const size = isHeroOrEnemy ? 16 : 12;
    const half = size / 2;

    const bodyCandidates = [
        palette.primary,
        palette.cardUtility,
        palette.cardDefend,
        palette.cardAttack,
        palette.cardBuff
    ];
    const baseBody = bodyCandidates[seed % bodyCandidates.length];
    const secondaryBody = bodyCandidates[(seed + 2) % bodyCandidates.length];

    const colorMap: Record<string, string | null> = {
        ...DEFAULT_CHAR_PALETTE,
        K: palette.ink,
        A: baseBody,
        H: lightenHex(baseBody, 0.3),
        a: darkenHex(baseBody, 0.28),
        d: darkenHex(baseBody, 0.48),
        C: mixHex(secondaryBody, palette.accent, 0.45),
        E: palette.textLight
    };

    const grid: string[][] = Array.from({ length: size }, () => Array(size).fill('.'));
    let s = seed || 1;
    const nextRand = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return (s >>> 16) / 65536;
    };

    if (isHeroOrEnemy) {
        // Grounded creature/character silhouette: distinct crown/ears, expressive head, torso, feet
        const crestStyle = seed % 3;
        for (let y = 2; y < size - 2; y++) {
            const ny = (y - 7.5) / 6.2;
            const rowHalfSpan =
                y <= 4
                    ? 4.2 - Math.abs(y - 3.5) * 0.9
                    : y <= 11
                      ? 5.6 - Math.abs(ny) * 1.4
                      : 4.5 - (y - 11) * 0.6;
            for (let x = 2; x < half; x++) {
                const dx = half - 0.5 - x;
                const fill =
                    dx <= rowHalfSpan - 0.9 ||
                    (dx <= rowHalfSpan + 0.4 && nextRand() > 0.46);
                if (!fill) continue;
                let ch = 'A';
                if (y <= 4 || (y <= 6 && x >= 4)) {
                    ch = 'H';
                } else if (y >= 11) {
                    ch = 'a';
                } else if (x >= 5 && y >= 8 && y <= 10) {
                    ch = 'C';
                }
                grid[y][x] = ch;
                grid[y][size - 1 - x] = ch;
            }
        }

        // Distinctive ears/horns/crown silhouette contrast
        if (crestStyle === 0) {
            grid[1][3] = 'H';
            grid[2][3] = 'H';
            grid[1][size - 4] = 'H';
            grid[2][size - 4] = 'H';
        } else if (crestStyle === 1) {
            grid[1][6] = 'C';
            grid[1][7] = 'C';
            grid[1][8] = 'C';
            grid[1][9] = 'C';
        } else {
            grid[2][2] = 'C';
            grid[3][2] = 'A';
            grid[2][size - 3] = 'C';
            grid[3][size - 3] = 'A';
        }

        // Grounded legs/feet notch
        grid[size - 3][half - 1] = '.';
        grid[size - 3][half] = '.';
        grid[size - 2][half - 1] = '.';
        grid[size - 2][half] = '.';
        grid[size - 2][4] = 'd';
        grid[size - 2][5] = 'd';
        grid[size - 2][size - 5] = 'd';
        grid[size - 2][size - 6] = 'd';

        // Crisp 2-pixel expressive eyes
        grid[5][5] = 'E';
        grid[5][6] = 'K';
        grid[6][5] = 'E';
        grid[6][6] = 'K';
        grid[5][size - 6] = 'E';
        grid[5][size - 7] = 'K';
        grid[6][size - 6] = 'E';
        grid[6][size - 7] = 'K';
    } else {
        // Crisp 12x12 item/emblem silhouette with clear rim and highlight
        for (let y = 2; y < size - 2; y++) {
            for (let x = 2; x < half; x++) {
                const dist = Math.hypot((x - (half - 0.5)) / 4.2, (y - (half - 0.5)) / 4.2);
                const fill = dist < 0.78 || (dist < 1.05 && nextRand() > 0.45);
                if (!fill) continue;
                let ch = 'A';
                if (y <= 3 || (x === 3 && y <= 5)) ch = 'H';
                else if (y >= size - 4) ch = 'a';
                else if (dist < 0.42) ch = 'C';
                grid[y][x] = ch;
                grid[y][size - 1 - x] = ch;
            }
        }
        // Subtle top-left specular gleam
        grid[3][4] = 'E';
    }

    // Add dark ink outline around filled pixels
    const outlined = grid.map((row) => [...row]);
    const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
    ];
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            if (grid[y][x] !== '.') continue;
            for (const [dx, dy] of dirs) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx >= 0 && nx < size && ny >= 0 && ny < size && grid[ny][nx] !== '.') {
                    outlined[y][x] = 'K';
                    break;
                }
            }
        }
    }

    return {
        matrix: outlined.map((r) => r.join('')),
        colorMap
    };
}

export function resolvePaletteMap(
    palette: ThemePalette,
    customPalette?: Record<string, string>
): Record<string, string | null> {
    return {
        ...DEFAULT_CHAR_PALETTE,
        K: palette.ink,
        ...(customPalette ?? {})
    };
}

/**
 * Upscales a pixel matrix 2x using EPX / Scale2x for rounded 16-bit pixel corners,
 * then applies top-left directional highlight and bottom-right shadow auto-shading
 * while keeping the dark ink outline crisp.
 */
export function upscaleAndShadeMatrix(
    matrix: string[],
    colorMap: Record<string, string | null>,
    inkHex: string
): ShadedPixelGrid {
    const srcH = matrix.length;
    const srcW = matrix[0]?.length ?? 12;
    const normInk = inkHex.trim().toLowerCase();

    const srcChars: string[][] = [];
    for (let y = 0; y < srcH; y++) {
        const row = matrix[y] ?? '';
        const chars: string[] = [];
        for (let x = 0; x < srcW; x++) {
            const ch = row[x] ?? '.';
            chars.push(colorMap[ch] ? ch : '.');
        }
        srcChars.push(chars);
    }

    const dstW = srcW * 2;
    const dstH = srcH * 2;
    const epxChars: string[][] = Array.from({ length: dstH }, () => Array(dstW).fill('.'));

    const charAt = (x: number, y: number): string => {
        if (x < 0 || y < 0 || x >= srcW || y >= srcH) return '.';
        return srcChars[y][x];
    };

    // Pass 1: EPX / Scale2x corner-rounding upscale
    for (let y = 0; y < srcH; y++) {
        for (let x = 0; x < srcW; x++) {
            const P = charAt(x, y);
            const A = charAt(x, y - 1);
            const B = charAt(x + 1, y);
            const C = charAt(x - 1, y);
            const D = charAt(x, y + 1);

            let p1 = P;
            let p2 = P;
            let p3 = P;
            let p4 = P;

            if (C === A && C !== D && A !== B) p1 = A;
            if (A === B && A !== C && B !== D) p2 = B;
            if (D === C && D !== B && C !== A) p3 = C;
            if (B === D && B !== A && D !== C) p4 = D;

            epxChars[y * 2][x * 2] = p1;
            epxChars[y * 2][x * 2 + 1] = p2;
            epxChars[y * 2 + 1][x * 2] = p3;
            epxChars[y * 2 + 1][x * 2 + 1] = p4;
        }
    }

    // Resolve base hex colors and ink mask
    const baseHex: Array<Array<string | null>> = Array.from({ length: dstH }, () =>
        Array(dstW).fill(null)
    );
    const inkMask: boolean[][] = Array.from({ length: dstH }, () => Array(dstW).fill(false));

    for (let y = 0; y < dstH; y++) {
        for (let x = 0; x < dstW; x++) {
            const ch = epxChars[y][x];
            const col = colorMap[ch] ?? null;
            baseHex[y][x] = col;
            if (col && (ch === 'K' || col.trim().toLowerCase() === normInk)) {
                inkMask[y][x] = true;
            }
        }
    }

    const isBorderOrEmpty = (x: number, y: number): boolean => {
        if (x < 0 || y < 0 || x >= dstW || y >= dstH) return true;
        return baseHex[y][x] === null || inkMask[y][x];
    };

    // Pass 2: 16-bit top-left auto-shading (highlight top/left edges, shade bottom/right edges)
    const shaded: Array<Array<string | null>> = Array.from({ length: dstH }, () =>
        Array(dstW).fill(null)
    );

    for (let y = 0; y < dstH; y++) {
        const yFrac = y / Math.max(1, dstH - 1);
        for (let x = 0; x < dstW; x++) {
            const col = baseHex[y][x];
            if (!col) continue;

            if (inkMask[y][x]) {
                shaded[y][x] = col;
                continue;
            }

            const topEdge = isBorderOrEmpty(x, y - 1);
            const leftEdge = isBorderOrEmpty(x - 1, y);
            const botEdge = isBorderOrEmpty(x, y + 1);
            const rightEdge = isBorderOrEmpty(x + 1, y);

            let out = col;
            if ((topEdge || leftEdge) && !(botEdge && rightEdge)) {
                const hiAmt = topEdge && leftEdge ? 0.22 : 0.13;
                out = lightenHex(col, hiAmt);
            } else if (botEdge || rightEdge) {
                const shAmt = botEdge && rightEdge ? 0.24 : 0.15;
                out = darkenHex(col, shAmt);
            } else if (yFrac < 0.35) {
                out = lightenHex(col, 0.05);
            } else if (yFrac > 0.72) {
                out = darkenHex(col, 0.07);
            }

            shaded[y][x] = out;
        }
    }

    return {
        width: dstW,
        height: dstH,
        pixels: shaded,
        inkMask
    };
}

/**
 * Produces a gentle eye-blink copy of a character matrix by closing bright eye pixels
 * in the upper-middle face rows for idle animation frame 2.
 */
export function createBlinkMatrix(matrix: string[]): string[] {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 16;
    const out = matrix.map((r) => r.split(''));

    const minY = Math.max(2, Math.floor(rows * 0.2));
    const maxY = Math.min(rows - 4, Math.ceil(rows * 0.56));
    const eyeChars = new Set(['W', 'E', 'Y', 'R']);

    for (let y = minY; y <= maxY; y++) {
        for (let x = 2; x < cols - 2; x++) {
            const ch = matrix[y]?.[x];
            if (!ch || !eyeChars.has(ch)) continue;
            const left = matrix[y]?.[x - 1];
            const right = matrix[y]?.[x + 1];
            const above = matrix[y - 1]?.[x];
            if (left === 'K' || right === 'K') {
                // Close eyelid using skin/face char from row above if available, else dark ink blink slit
                out[y][x] = above && above !== '.' && !eyeChars.has(above) ? above : 'K';
            }
        }
    }

    return out.map((r) => r.join(''));
}

export function renderShadedGridToContext(
    ctx: CanvasRenderingContext2D,
    grid: ShadedPixelGrid,
    offsetX: number,
    offsetY: number,
    scale: number,
    solidFillOverride?: string
): void {
    for (let y = 0; y < grid.height; y++) {
        const row = grid.pixels[y];
        for (let x = 0; x < grid.width; x++) {
            const color = row[x];
            if (!color) continue;
            ctx.fillStyle = solidFillOverride ?? color;
            ctx.fillRect(
                offsetX + x * scale,
                offsetY + y * scale,
                scale,
                scale
            );
        }
    }
}
