import { escapeHTML } from '../../../src/html_generator.js';
import { Console, Runtime } from '../../../src/utils/browser.js';
import { t } from '../../../src/utils/i18n.js';
import { iconHTML } from '../../../src/utils/icons.js';

/**
 * Credits page: the people, and everything Joorney reuses. Route: '?page=page-credits', opened from the footer.
 * Something new from outside gets a row here. When its license asks for the notice in every copy, its LICENSE file goes
 * next to it and in the bundle (rollup.config.mjs), and its row shows it ('license', 'file').
 */
// People and AI: same list as CONTRIBUTORS.md
const GROUPS = [
    {
        titleKey: 'optionsCredits_people',
        credits: [
            {
                name: 'MrSweeter',
                by: 'GaetanVandenBergh',
                byKey: 'optionsCredits_also',
                url: 'https://github.com/MrSweeter',
                icon: 'edit',
                useKey: 'optionsCredits_author',
            },
            {
                nameKey: 'optionsCredits_colleaguesName',
                by: 'mao-odoo',
                byKey: 'optionsCredits_pioneer',
                icon: 'how_to_reg',
                useKey: 'optionsCredits_colleagues',
            },
        ],
    },
    {
        titleKey: 'optionsCredits_ai',
        credits: [
            {
                name: 'Claude',
                by: 'Anthropic',
                url: 'https://claude.ai/',
                icon: 'terminal',
                useKey: 'optionsCredits_claude',
            },
            {
                name: 'ChatGPT',
                by: 'OpenAI',
                url: 'https://chatgpt.com/',
                icon: 'forum',
                useKey: 'optionsCredits_chatgpt',
            },
        ],
    },
    {
        titleKey: 'optionsCredits_code',
        credits: [
            {
                name: 'canvas-confetti',
                by: 'Kiril Vatev',
                url: 'https://github.com/catdad/canvas-confetti',
                icon: 'celebration',
                useKey: 'optionsCredits_confetti',
                license: 'ISC License',
                file: 'lib/canvas-confetti/LICENSE',
            },
            {
                name: 'json-formatter',
                by: 'Callum Locke',
                url: 'https://github.com/callumlocke/json-formatter',
                icon: 'code_blocks',
                useKey: 'optionsCredits_json',
                license: 'BSD 3-Clause',
                file: 'lib/json-formatter/LICENSE',
            },
            {
                name: 'Material Symbols',
                by: 'Google',
                url: 'https://fonts.google.com/icons',
                icon: 'widgets',
                useKey: 'optionsCredits_icons',
                license: 'Apache 2.0',
                file: 'assets/icons/LICENSE',
            },
        ],
    },
    {
        titleKey: 'optionsCredits_interface',
        credits: [
            {
                name: 'MDB UI Kit',
                by: 'Material Design for Bootstrap',
                url: 'https://mdbootstrap.com/',
                icon: 'web_asset',
                useKey: 'optionsCredits_styles',
            },
            {
                name: 'Roboto',
                by: 'Google Fonts',
                url: 'https://fonts.google.com/specimen/Roboto',
                icon: 'description',
                useKey: 'optionsCredits_font',
            },
        ],
    },
    {
        titleKey: 'optionsCredits_services',
        credits: [
            {
                name: 'SunriseSunset.io',
                url: 'https://sunrisesunset.io/',
                icon: 'light_mode',
                useKey: 'optionsCredits_sun',
            },
            {
                name: 'odoo.com',
                by: 'Odoo S.A.',
                url: 'https://www.odoo.com',
                icon: 'confirmation_number',
                useKey: 'optionsCredits_events',
            },
        ],
    },
    {
        titleKey: 'optionsCredits_images',
        credits: [
            {
                nameKey: 'optionsCredits_homeMenuName',
                by: 'Odoo S.A.',
                url: 'https://www.odoo.com',
                icon: 'home',
                useKey: 'optionsCredits_homeMenu',
            },
            {
                name: 'Mona',
                by: 'GitHub',
                url: 'https://github.com',
                icon: 'image',
                useKey: 'optionsCredits_loader',
            },
            { name: 'Tenor', url: 'https://tenor.com', icon: 'image', useKey: 'optionsCredits_loaderHost' },
            { name: 'Fandom', url: 'https://www.fandom.com', icon: 'image', useKey: 'optionsCredits_loaderHost' },
        ],
    },
];

export function loadPage() {
    const list = document.getElementById('joorney-credits-list');
    list.innerHTML = GROUPS.map(groupHTML).join('');
    for (const row of list.querySelectorAll('details')) row.ontoggle = () => loadLicense(row);
}

function groupHTML({ titleKey, credits }) {
    const title = escapeHTML(t(titleKey));
    return `
        <section class="joorney-group" aria-label="${title}">
            <h2 class="joorney-group-title">${title}</h2>
            ${credits.map(creditHTML).join('')}
        </section>
    `;
}

function creditHTML({ name, nameKey, by, byKey, url, icon, useKey, license, file }) {
    const shownName = nameKey ? t(nameKey) : name;
    const author = byKey ? t(byKey, by) : by;
    const title = url
        ? `<a class="joorney-fcard-name" href="${escapeHTML(url)}" target="_blank" rel="noopener">${escapeHTML(shownName)}</a>`
        : `<span class="joorney-fcard-name">${escapeHTML(shownName)}</span>`;
    const content = `
        ${iconHTML(icon, { filled: true, classes: 'joorney-fcard-icon' })}
        <div>
            ${title}${author ? `<span class="joorney-credits-by">${escapeHTML(author)}</span>` : ''}
            <p class="joorney-fcard-desc">${escapeHTML(t(useKey))}</p>
        </div>
    `;
    if (!file) return `<div class="joorney-fcard">${content}</div>`;
    return `
        <details class="joorney-credits-row" data-license="${escapeHTML(file)}">
            <summary class="joorney-fcard">${content}<span class="joorney-fcard-side">${escapeHTML(license)}${iconHTML('expand_more')}</span></summary>
            <!-- biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be reachable by keyboard -->
            <pre class="joorney-credits-license" tabindex="0" role="region" aria-label="${escapeHTML(`${shownName}, ${license}`)}"></pre>
        </details>
    `;
}

// Shown as text in the page: a LICENSE file has no extension, a link could download it
async function loadLicense(row) {
    const text = row.querySelector('.joorney-credits-license');
    if (!row.open || text.textContent) return;
    try {
        const response = await fetch(Runtime.getURL(row.dataset.license));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        // Not trim(): the title of the Apache License is centered with spaces
        text.textContent = (await response.text()).replace(/^\n+/, '').trimEnd();
    } catch (error) {
        Console.error(error);
        text.textContent = t('optionsCredits_licenseError');
    }
}

export const PAGE = {
    id: 'page-credits',
    tour: undefined,
    labelKey: 'options_credits',
    hidden: true,
    path: './pages/credits/index.html',
    loader: loadPage,
};
