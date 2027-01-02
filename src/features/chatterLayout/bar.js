import { ensureJoorneyStyle, escapeHTML, stringToHTML } from '../../html_generator.js';
import { t } from '../../utils/i18n.js';
import { MODE } from './layout.js';

export const BAR_CLASS = 'joorney-chatter-bar';

// Drawn here: Font Awesome left Odoo in 20.0, and its new icon font only has the icons Odoo uses
const BUTTONS = {
    hide: { labelKey: 'chatterLayout_hide', icon: '<path d="M2 3h12v10H2zM10 3v10M5 6l2 2-2 2"/>' },
    show: { labelKey: 'chatterLayout_show', icon: '<path d="M2 3h12v10H2zM10 3v10M7 6 5 8l2 2"/>' },
    reset: { labelKey: 'chatterLayout_reset', icon: '<path d="M8 2v12M1 8h4M3 6l2 2-2 2M15 8h-4M13 6l-2 2 2 2"/>' },
    focus: { labelKey: 'chatterLayout_focus', icon: '<path d="M6 2H2v4M10 2h4v4M6 14H2v-4M10 14h4v-4"/>' },
    unfocus: { labelKey: 'chatterLayout_unfocus', icon: '<path d="M2 6h4V2M14 6h-4V2M2 10h4v4M14 10h-4v4"/>' },
};
const LOGO =
    '<svg class="joorney-chatter-logo" viewBox="0 0 256 256" aria-hidden="true"><path fill-rule="evenodd" d="M256 128a128 128 0 0 1-209.1 99H136a6 6 0 0 0 0-12H34.1A128 128 0 0 1 21.5 199H109a6 6 0 0 0 0-12H14.4A128 128 0 0 1 7.4 171H109a6 6 0 0 0 0-12H3.8A128 128 0 0 1 .9 143H45a6 6 0 0 0 0-12H0a128 128 0 0 1 256-3ZM183 41a21 21 0 1 1-43 0 21 21 0 0 1 43 0ZM229 115.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z"/></svg>';

const buttonHTML = (action) => `<button type="button" data-joorney-action="${action}"></button>`;

/**
 * One element for everything Joorney adds to a chatter (line, handle): Odoo drops it with its container.
 * @param {{resize: boolean, hide: boolean, focus: boolean}} enabled
 */
export function createBar(enabled) {
    ensureJoorneyStyle();
    const actions = [enabled.resize && 'reset', enabled.hide && 'hide', enabled.focus && 'focus'].filter(Boolean);
    const line = `
        <div class="joorney-chatter-line" title="${escapeHTML(t('common_injectedButtonTitle'))}">
            ${LOGO}
            <span class="joorney-chatter-title">${escapeHTML(t('chatterLayout_title'))}</span>
            ${actions.map(buttonHTML).join('')}
            <span class="joorney-chatter-count" hidden></span>
            <span class="joorney-chatter-dot" role="img" aria-label="${escapeHTML(t('chatterLayout_newMessage'))}" title="${escapeHTML(t('chatterLayout_newMessage'))}" hidden></span>
        </div>
    `;
    const handle = `<div class="joorney-chatter-handle" title="${escapeHTML(t('chatterLayout_resize'))}"></div>`;
    return stringToHTML(`
        <div class="${BAR_CLASS}">
            ${line}
            ${enabled.resize ? handle : ''}
        </div>
    `);
}

// Only what changed is written: the feature observes the whole document, this bar included
export function updateBar(bar, { mode, activities, hasNewMessage }) {
    const states = {
        hide: mode === MODE.HIDDEN ? 'show' : 'hide',
        reset: 'reset',
        focus: mode === MODE.FOCUS ? 'unfocus' : 'focus',
    };
    for (const button of bar.querySelectorAll('[data-joorney-action]')) {
        const state = states[button.dataset.joorneyAction];
        if (button.dataset.joorneyState === state) continue;
        button.dataset.joorneyState = state;
        const { labelKey, icon } = BUTTONS[state];
        const label = t(labelKey);
        button.title = `${label}\n${t('common_injectedButtonTitle')}`;
        button.setAttribute('aria-label', label);
        button.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${icon}</svg>`;
    }

    const count = bar.querySelector('.joorney-chatter-count');
    const text = mode === MODE.HIDDEN && activities > 0 ? String(activities) : '';
    if (count.textContent !== text) {
        count.textContent = text;
        count.title = activities === 1 ? t('chatterLayout_activitiesOne') : t('chatterLayout_activities', text);
        count.hidden = !text;
    }
    bar.querySelector('.joorney-chatter-dot').hidden = !(mode === MODE.HIDDEN && hasNewMessage);
}
