import { ACE_VERSION, THEME } from './tools.js';

const toThemes = (names, isDark) =>
    names.map((name) => {
        const [label, id = label.toLowerCase().replaceAll(' ', '_')] = [name].flat();
        return { id, label, isDark };
    });

// Same list and names as Ace's own (ext-themelist.js), without TextMate: it is the default one
export const THEMES = [
    ...toThemes(
        [
            'Chrome',
            ['CloudEditor', 'cloud_editor'],
            'Clouds',
            'Crimson Editor',
            'Dawn',
            'Dreamweaver',
            'Eclipse',
            ['GitHub (Legacy)', 'github'],
            'GitHub Light Default',
            'IPlastic',
            'KatzenMilch',
            'Kuroir',
            'Solarized Light',
            ['SQL Server', 'sqlserver'],
            'Tomorrow',
            'XCode',
        ],
        false
    ),
    ...toThemes(
        [
            'Ambiance',
            'Chaos',
            ['CloudEditor Dark', 'cloud_editor_dark'],
            'Clouds Midnight',
            'Cobalt',
            'Dracula',
            'GitHub Dark',
            ['Green on Black', 'gob'],
            'Gruvbox',
            'idle Fingers',
            ['krTheme', 'kr_theme'],
            'Merbivore',
            'Merbivore Soft',
            'Mono Industrial',
            ['Monokai', THEME.MONOKAI],
            'Nord Dark',
            'One Dark',
            'Pastel on dark',
            'Solarized Dark',
            'Terminal',
            'Tomorrow Night',
            ['Tomorrow Night 80s', 'tomorrow_night_eighties'],
            'Tomorrow Night Blue',
            'Tomorrow Night Bright',
            'Twilight',
            'Vibrant Ink',
        ],
        true
    ),
];

// The style only. Ace's own themes are scripts: an extension can't run code it doesn't ship
const DOWNLOAD_TIMEOUT = 10_000;
const getThemeURL = (id) => `https://cdn.jsdelivr.net/npm/ace-builds@${ACE_VERSION}/css/theme/${id}.css`;

// Images next to the file (indent guides): the page would ask its own server for them. Ace has default ones
const IMAGE = /[\w-]+\s*:\s*url\((["']?)\.\.\/[^)]*\)[^;}]*;?/g;
// A backslash can hide any of them, and no theme has one
const REQUEST = /url\(|image-set\(|@import|\\/i;
const THEME_CLASS = /\.(ace-[\w-]+)/;

export const isDownloadedTheme = (id) => id !== THEME.ODOO && id !== THEME.MONOKAI;

/**
 * @param {string} css a theme published by Ace
 * @returns {{cssClass: string, cssText: string}} what Ace needs, the style no longer requests anything
 */
export function readThemeStyle(css) {
    const cssText = css.replace(IMAGE, '');
    const cssClass = cssText.match(THEME_CLASS)?.[1];
    if (!cssClass || REQUEST.test(cssText)) throw new Error('Unexpected content in the theme');
    return { cssClass, cssText };
}

/**
 * For the background script only: from a page, the request would tell the CDN the address of the Odoo site.
 * Nothing to store: the browser keeps the file for up to a year. jsDelivr asks for it (max-age=31536000, immutable)
 * because the URL has an exact version of Ace: its content never changes, and another version is another URL.
 * @param {string} id
 * @returns {Promise<{cssClass: string, cssText: string, isDark: boolean}>}
 */
export async function downloadTheme(id) {
    const theme = THEMES.find((other) => other.id === id);
    if (!theme || !isDownloadedTheme(id)) throw new Error(`Unknown theme: ${id}`);
    const response = await fetch(getThemeURL(id), {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} while fetching the theme ${id}`);
    return { ...readThemeStyle(await response.text()), isDark: theme.isDark };
}
