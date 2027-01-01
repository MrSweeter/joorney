import { escapeHTML } from '../../../src/html_generator.js';
import { Runtime } from '../../../src/utils/browser.js';
import { categoryName, featureDescription, featureName, t } from '../../../src/utils/i18n.js';
import { iconHTML } from '../../../src/utils/icons.js';
import { MESSAGE_ACTION } from '../../../src/utils/messaging.js';
import { UI_EVENTS } from '../../src/ui/events.js';
import {
    bindFeatureCards,
    CATEGORY_ORDER,
    categoryTabsHTML,
    featureCardHTML,
    modeButtonHTML,
    stateLabel,
} from '../../src/ui/feature_card.js';
import { openModeMenu } from '../../src/ui/mode_menu.js';
import { FEATURE_STATE, getFeatureState, readStateSettings, setFeatureActive } from '../../src/ui/state.js';

/**
 * Features: the default of every feature, by category. Every write goes through options/src/ui/state.js and the
 * list re-renders on its STATE_CHANGE event, so changes from the popup show up too.
 */

const ALL = 'all';

const plain = (text) =>
    text
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '');
// Redundant inside the Runbot group, the other places need it
const runbotName = (feature) => featureName(feature).replace(/^\[Runbot\]\s*/, '');

export async function loadPage(features, currentSettings) {
    const root = document.getElementById('joorney-features');
    const normal = features.filter((f) => !f.limited);
    const limited = features.filter((f) => f.limited);
    const byID = (id) => features.find((f) => f.id === id);
    // A feature without a category must not add an empty tab
    const categories = [...new Set([...CATEGORY_ORDER, ...normal.map((f) => f.category)])].filter(
        (c) => c && normal.some((f) => f.category === c)
    );

    let settings = await readStateSettings(features, currentSettings);
    // Another page was loaded meanwhile
    if (!root.isConnected) return;
    const view = { search: '', category: ALL };

    //#region Markup
    const searchLabel = escapeHTML(t('optionsFeatures_search'));
    const tabs = [
        { value: ALL, label: t('optionsHome_categoryAll') },
        ...categories.map((c) => ({ value: c, label: categoryName(c) })),
    ];
    root.innerHTML = `
        <h1 class="joorney-page-title">${escapeHTML(t('optionsFeatures_title'))}</h1>
        <p class="joorney-page-subtitle">${escapeHTML(t('optionsFeatures_subtitle'))}</p>
        <div class="joorney-features-tools" data-role="tools">
            <label class="joorney-search">
                ${iconHTML('search')}
                <input class="joorney-input" type="search" autocomplete="off" placeholder="${searchLabel}" aria-label="${searchLabel}">
            </label>
            ${categoryTabsHTML(tabs, view.category)}
        </div>
        <div data-role="list"></div>
        <div class="joorney-visually-hidden" role="status" aria-live="polite" data-role="status"></div>
    `;
    const listEl = root.querySelector('[data-role="list"]');
    const searchEl = root.querySelector('input[type="search"]');
    const statusEl = root.querySelector('[data-role="status"]');
    //#endregion

    //#region Render
    const found = (feature, name) =>
        plain(`${name} ${featureDescription(feature)}`).includes(plain(view.search.trim()));

    const announce = (message) => {
        // Same text twice in a row is not announced again
        statusEl.textContent = statusEl.textContent === message ? `${message} ` : message;
    };

    const rowHTML = (feature) => {
        const state = getFeatureState(settings, feature);
        return featureCardHTML(feature, {
            action: modeButtonHTML(feature, state),
            muted: state === FEATURE_STATE.DEACTIVATED,
            info: false,
        });
    };

    const runbotRowHTML = (feature) => {
        const name = runbotName(feature);
        const enabled = Boolean(settings[`${feature.id}Enabled`]);
        return featureCardHTML(feature, {
            name,
            switchOn: enabled,
            switchLabel: t('optionsHome_runbotGlobal', name),
            muted: !enabled,
            info: false,
        });
    };

    const groupHTML = (title, note, rows) => `
        <section class="joorney-group" aria-label="${escapeHTML(title)}">
            <h2 class="joorney-group-title">${escapeHTML(title)}${note ? ` <span>${escapeHTML(note)}</span>` : ''}</h2>
            ${rows}
        </section>
    `;

    function render() {
        const active = document.activeElement;
        const card = listEl.contains(active) ? active.closest('.joorney-fcard') : null;
        const focus = card
            ? `.joorney-fcard[data-feature-id="${CSS.escape(card.dataset.featureId)}"] ${active.dataset.action ? `[data-action="${active.dataset.action}"]` : '.joorney-fcard-name'}`
            : undefined;

        const groups = categories
            .filter((c) => view.category === ALL || view.category === c)
            .map((category) => {
                const list = normal.filter((f) => f.category === category && found(f, featureName(f)));
                return list.length ? groupHTML(categoryName(category), '', list.map(rowHTML).join('')) : '';
            })
            .join('');
        const runbot = view.category === ALL ? limited.filter((f) => found(f, runbotName(f))) : [];
        const runbotGroup = runbot.length
            ? groupHTML(
                  t('optionsHome_runbotName'),
                  t('optionsFeatures_runbotNote'),
                  runbot.map(runbotRowHTML).join('')
              )
            : '';

        listEl.innerHTML =
            groups || runbotGroup
                ? `${groups}${runbotGroup}`
                : `<p class="joorney-empty">${escapeHTML(t('optionsFeatures_none'))} <button type="button" class="joorney-link-btn" data-action="show-all">${escapeHTML(t('optionsFeatures_showAll'))}</button></p>`;
        if (focus) listEl.querySelector(focus)?.focus({ preventScroll: true });
    }

    function filter() {
        for (const tab of root.querySelectorAll('[data-category]'))
            tab.setAttribute('aria-pressed', `${tab.dataset.category === view.category}`);
        render();
        if (listEl.querySelector('.joorney-empty')) announce(t('optionsFeatures_none'));
        else statusEl.textContent = '';
    }

    async function refresh() {
        const states = () => normal.map((f) => getFeatureState(settings, f));
        const before = states();
        settings = await readStateSettings(features, settings);
        const after = states();
        render();
        const changed = normal.filter((_f, index) => before[index] !== after[index]);
        if (changed.length !== 1) return;
        const state = getFeatureState(settings, changed[0]);
        announce(t('optionsFeatures_changed', featureName(changed[0]), stateLabel(state)));
    }
    //#endregion

    //#region Events
    const ACTIONS = {
        category: (button) => {
            view.category = button.dataset.category;
            filter();
        },
        mode: (button) => {
            const id = button.closest('.joorney-fcard').dataset.featureId;
            openModeMenu({ trigger: button, feature: byID(id), settings });
        },
        'show-all': () => {
            view.category = ALL;
            view.search = '';
            searchEl.value = '';
            filter();
            searchEl.focus();
        },
    };

    const onClick = (event) => {
        const button = event.target.closest('[data-action]');
        if (button && root.contains(button)) ACTIONS[button.dataset.action]?.(button);
    };

    const onInput = (event) => {
        if (event.target !== searchEl) return;
        view.search = searchEl.value;
        filter();
    };

    const onKeyDown = (event) => {
        if (event.key !== 'Escape' || event.target !== searchEl || !searchEl.value) return;
        searchEl.value = '';
        view.search = '';
        filter();
    };
    //#endregion

    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('keydown', onKeyDown);
    bindFeatureCards(listEl, { onSwitch: (id, value) => setFeatureActive(byID(id), value) });
    // Coalesce the events of a bulk write into one render
    let refreshTimer;
    const onStateChange = () => {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(refresh, 0);
    };
    // The popup toggles a feature from a tab: it tells the options page with this message
    const onPopupMessage = (message) => {
        if (message?.action === MESSAGE_ACTION.TO_CONTENT.POPUP_HAS_CHANGE) onStateChange();
    };
    const onPageChange = () => {
        clearTimeout(refreshTimer);
        document.removeEventListener(UI_EVENTS.STATE_CHANGE, onStateChange);
        document.removeEventListener(UI_EVENTS.PAGE_CHANGE, onPageChange);
        Runtime.onMessage.removeListener(onPopupMessage);
    };
    document.addEventListener(UI_EVENTS.STATE_CHANGE, onStateChange);
    document.addEventListener(UI_EVENTS.PAGE_CHANGE, onPageChange);
    Runtime.onMessage.addListener(onPopupMessage);

    render();
}

export const PAGE = {
    id: 'page-features',
    tour: 'tour_features',
    labelKey: 'options_menu_features',
    path: './pages/features/index.html',
    loader: loadPage,
};
