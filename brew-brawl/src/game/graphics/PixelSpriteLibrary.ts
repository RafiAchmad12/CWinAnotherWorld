import type { ThemePalette } from '../types/config';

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
        '....KBBBBBBK....',
        '...KBBBBBBBBKK..',
        '....KSSSSSSK....',
        '....KSKWKWSK....',
        '....KSSSSSSK....',
        '...KKGGGGGGKK...',
        '..KWWGGGGGGWWK..',
        '..KWWGGGGGGWWK..',
        '..KSSGGGGGGKKM..',
        '...KKGGGGGGKMMK.',
        '....KGGGGGGKKMK.',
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
        '..KSSRRRRRRKMMK.',
        '...KKRRRRRRKMMK.',
        '....KRRRRRRK.K..',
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
        '.KBBBBBBBBBBBBK.',
        '.KBBKWWBBWWKBBK.',
        '.KBBKWKBBKWKBBK.',
        '.KBBBBCCCCBBBBK.',
        '.KBBBCKWWKCBBBK.',
        '..KBBBCCCCBBBK..',
        '..KBBBBbbBBBBK..',
        '.KBBBBbBBbBBBBK.',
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
        '.KGGGGGGGGGGGGK.',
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
        '.KYYYYYYYYYYYYK.',
        '.KYYKRRYYRRKYYK.',
        '.KYYKYYKKYYKYYK.',
        'KYYCCCCCCCCCCYYK',
        'KYYYYYYYYYYYYYYK',
        'KyyYYCCCCCCYYyyK',
        'KyyKYYYYYYYYKyyK',
        '.KK.KYYYYYYK.KK.',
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
        '.KBBBBBBBBBBBBK.',
        '.KBBKWWBBWWKBBK.',
        '.KBBKWKBBKWKBBK.',
        '.KBBPPPPPPPPBBK.',
        '.KWWPKPKKPKPWWK.',
        '..KKPPPPPPPPKK..',
        '..KBBBBBBBBBBK..',
        '.KBBPPPPPPPPBBK.',
        '.KBBBBBBBBBBBBK.',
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
        '...KMMMMMK..',
        '...KmmmmmK..',
        '....KKKKK...',
        '.....KBBK...',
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

function hashString(input: string): number {
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

/**
 * Generates a deterministic symmetrical pixel-art creature/icon matrix for any
 * unknown custom asset key added by a client in gameconfig/*.json without a PNG.
 */
export function generateDeterministicMatrix(
    key: string,
    palette: ThemePalette
): { matrix: string[]; colorMap: Record<string, string | null> } {
    const seed = hashString(key);
    const isHeroOrEnemy = key.startsWith('enemy_') || key.startsWith('hero_');
    const size = isHeroOrEnemy ? 16 : 12;
    const half = size / 2;

    const colorMap: Record<string, string | null> = {
        ...DEFAULT_CHAR_PALETTE,
        K: palette.ink,
        A: seed % 2 === 0 ? palette.primary : palette.cardUtility,
        a: palette.primaryDark,
        H: palette.accent,
        E: palette.textLight
    };

    const grid: string[][] = Array.from({ length: size }, () => Array(size).fill('.'));
    let s = seed || 1;
    const nextBit = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return (s >>> 24) & 1;
    };

    const marginTop = 2;
    const marginBot = size - 2;
    for (let y = marginTop; y < marginBot; y++) {
        for (let x = 2; x < half; x++) {
            const distCenter = Math.abs(y - half) / half + Math.abs(x - half) / half;
            const fill = distCenter < 0.9 || (distCenter < 1.2 && nextBit() === 1);
            if (fill) {
                const ch = y > size * 0.65 ? 'a' : y < size * 0.35 ? 'H' : 'A';
                grid[y][x] = ch;
                grid[y][size - 1 - x] = ch;
            }
        }
    }

    // Add cute eyes on creatures
    if (isHeroOrEnemy) {
        grid[6][5] = 'E';
        grid[6][10] = 'E';
        grid[6][6] = 'K';
        grid[6][9] = 'K';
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
