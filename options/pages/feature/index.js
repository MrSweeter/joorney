import { importFeatureCustomizationFile } from '../../../configuration.js';
import { escapeHTML } from '../../../src/html_generator.js';
import { Runtime } from '../../../src/utils/browser.js';
import { applyI18n, featureDescription, featureDetails, featureName, t } from '../../../src/utils/i18n.js';
import { iconHTML } from '../../../src/utils/icons.js';
import { MESSAGE_ACTION } from '../../../src/utils/messaging.js';
import { routeURL } from '../../src/layout.js';
import {
    anchorRegexOrigin,
    isRegexOrigin,
    isUnanchoredRegexOrigin,
    normalizeOrigin,
    OriginError,
    regexAnchorHintHTML,
} from '../../src/origins.js';
import { bindChoices, setChoice } from '../../src/ui/choices.js';
import { UI_EVENTS } from '../../src/ui/events.js';
import {
    FEATURE_PAGE_ID,
    featureFacts,
    hasFeatureSettings,
    hostStatus,
    modeButtonHTML,
    stateHelp,
    switchHTML,
} from '../../src/ui/feature_card.js';
import { openModeMenu } from '../../src/ui/mode_menu.js';
import {
    addHost,
    FEATURE_MODE,
    FEATURE_STATE,
    getFeatureMode,
    getFeatureState,
    getListingHosts,
    isActiveOnHost,
    listHosts,
    readStateSettings,
    renameHost,
    setFeatureActive,
    setHostFeature,
} from '../../src/ui/state.js';
import { ambientSettingsHTML, loadAmbientSettings, unloadAmbientSettings } from './ambient.js';
import { settingsBlockHTML } from './settings.js';

/**
 * Feature page: one feature with its default, its settings and the hosts it runs on.
 * Route: '?page=page-feature&feature=<id>[&tab=hosts]', not in the menu (Features stays active). The header and the list
 * of hosts re-render on every STATE_CHANGE; the settings are rendered once, so typing there is never lost.
 */

const FEATURES_PAGE_ID = 'page-features';
const VIDEO_FILE = /\.(mp4|webm|ogg)$/i;
const TAB = { SETTINGS: 'settings', HOSTS: 'hosts' };
// 'http://' stays: it tells a host apart from its 'https://' twin
const HIDDEN_SCHEME = /^(https|regex):\/\//;

function videoURL(feature) {
    if (!feature.video) return undefined;
    try {
        const url = new URL(feature.video);
        return url.protocol === 'https:' ? url : undefined;
    } catch {
        return undefined;
    }
}

function videoHTML(feature, name) {
    const url = videoURL(feature);
    if (!url) return '';
    const label = escapeHTML(t('optionsUi_infoVideo', name));
    const player = VIDEO_FILE.test(url.pathname)
        ? `<video controls preload="metadata" src="${escapeHTML(url.href)}" aria-label="${label}"></video>`
        : `<iframe src="${escapeHTML(url.href)}" title="${label}" allow="fullscreen; picture-in-picture" allowfullscreen></iframe>`;
    return `<div class="joorney-feature-video">${player}</div>`;
}

function notFoundHTML() {
    return `
        <h1 class="joorney-page-title">${escapeHTML(t('optionsFeature_notFound'))}</h1>
        <p class="joorney-page-subtitle">${escapeHTML(t('optionsFeature_notFoundText'))}</p>
        <a class="joorney-btn" href="?page=${FEATURES_PAGE_ID}">${iconHTML('arrow_back')}${escapeHTML(t('optionsFeature_back'))}</a>
    `;
}

function originHTML(origin) {
    const mono = isRegexOrigin(origin) ? ' class="joorney-mono"' : '';
    return `<span${mono}>${escapeHTML(origin.replace(HIDDEN_SCHEME, ''))}</span>`;
}

// A regex host saved without ^...$: a warning and a button rewriting it anchored, keeping its features
function unanchoredHTML(host) {
    if (!isUnanchoredRegexOrigin(host)) return '';
    return `<small><span class="joorney-chip is-warning" title="${escapeHTML(t('options_unanchoredTitle'))}">${iconHTML('warning')}${escapeHTML(t('options_unanchoredChip'))}</span></small>`;
}

function anchorButtonHTML(host) {
    if (!isUnanchoredRegexOrigin(host)) return '';
    const label = escapeHTML(t('options_anchorHost', host));
    return `<button type="button" class="joorney-icon-btn" data-action="anchor-host" data-host="${escapeHTML(host)}" aria-label="${label}" title="${label}">${iconHTML('build')}</button>`;
}

function aboutHTML(feature, name) {
    return `
        <section class="joorney-panel is-first" aria-labelledby="joorney-feature-about-title">
            <h2 class="joorney-panel-title" id="joorney-feature-about-title">${escapeHTML(t('optionsFeature_about'))}</h2>
            ${videoHTML(feature, name)}
            <p class="joorney-fpage-about">${escapeHTML(featureDetails(feature) || featureDescription(feature))}</p>
            <p class="joorney-facts">${escapeHTML(featureFacts(feature))}</p>
        </section>
    `;
}

function tabsHTML(name) {
    const tab = (value, label) =>
        `<button type="button" role="tab" id="joorney-feature-tab-${value}" aria-controls="joorney-feature-panel-${value}" data-tab="${value}" data-value="${value}">${escapeHTML(label)}</button>`;
    return `<div class="joorney-tabs is-line" role="tablist" aria-label="${escapeHTML(name)}">${tab(TAB.SETTINGS, t('optionsFeature_settings'))}${tab(TAB.HOSTS, t('optionsFeature_aboutHosts'))}</div>`;
}

const panelAttributes = (value) =>
    `role="tabpanel" id="joorney-feature-panel-${value}" aria-labelledby="joorney-feature-tab-${value}"`;

export async function loadPage(features, currentSettings, params = {}) {
    const root = document.getElementById('joorney-feature');
    const feature = features.find((f) => f.id === params.feature);
    if (!feature) {
        root.innerHTML = notFoundHTML();
        return;
    }

    const name = featureName(feature);
    const hasSettings = hasFeatureSettings(feature);
    let settings = await readStateSettings(features, currentSettings);
    // Another page was loaded meanwhile
    if (!root.isConnected) return;
    let adding = false;
    let newHost = '';
    let error = '';

    //#region Markup
    root.innerHTML = `
        <a class="joorney-fpage-back" href="?page=${FEATURES_PAGE_ID}">${iconHTML('arrow_back')}${escapeHTML(t('optionsFeature_back'))}</a>
        <div data-role="head"></div>
        ${
            hasSettings
                ? `${tabsHTML(name)}
                <div class="joorney-fpage-set is-${escapeHTML(feature.id)}" ${panelAttributes(TAB.SETTINGS)}>
                    <p class="joorney-fpage-off" data-role="off" hidden>${escapeHTML(t('optionsFeature_behaviourOff'))}</p>
                    <div data-role="settings"></div>
                </div>`
                : '<hr class="joorney-fpage-rule">'
        }
        <div class="joorney-fpage-hosts" data-role="hosts-panel" ${hasSettings ? panelAttributes(TAB.HOSTS) : ''}>
            ${aboutHTML(feature, name)}
            <section class="joorney-panel" data-role="where" aria-labelledby="joorney-feature-where-title"></section>
        </div>
    `;
    const headEl = root.querySelector('[data-role="head"]');
    const whereEl = root.querySelector('[data-role="where"]');
    const offEl = root.querySelector('[data-role="off"]');
    const dynamicEls = [headEl, whereEl];
    //#endregion

    //#region Tabs
    if (hasSettings) {
        const tablist = root.querySelector('[role="tablist"]');
        const hostsPanelEl = root.querySelector('[data-role="hosts-panel"]');
        const settingsPanelEl = root.querySelector('.joorney-fpage-set');
        const showTab = (tab) => {
            setChoice(tablist, tab);
            settingsPanelEl.hidden = tab !== TAB.SETTINGS;
            hostsPanelEl.hidden = tab !== TAB.HOSTS;
        };
        showTab(params.tab === TAB.HOSTS ? TAB.HOSTS : TAB.SETTINGS);
        bindChoices(tablist, (tab) => {
            showTab(tab);
            const route = { feature: feature.id, tab: tab === TAB.HOSTS ? tab : undefined };
            window.history.replaceState(window.history.state, '', routeURL(FEATURE_PAGE_ID, route));
        });
    }
    //#endregion

    //#region Render
    function headerHTML(state) {
        const control = feature.limited
            ? switchHTML({
                  on: state !== FEATURE_STATE.DEACTIVATED,
                  label: name,
                  attributes: 'data-action="active"',
              })
            : modeButtonHTML(feature, state);
        return `
            <div class="joorney-fpage-head">
                ${iconHTML(feature.icon, { filled: true })}
                <div>
                    <h1>${escapeHTML(name)}</h1>
                    <p>${escapeHTML(featureDescription(feature))}</p>
                </div>
                ${control}
            </div>
        `;
    }

    function hostRowHTML(host) {
        const on = isActiveOnHost(settings, feature, host);
        const status = hostStatus(settings, feature, host);
        const exception = getListingHosts(settings, host, feature.id).length > 0;
        const listedMode = getFeatureMode(settings, feature) === FEATURE_MODE.LISTED;
        const note = listedMode ? t('optionsFeature_onHere') : t('optionsFeature_offHere');
        return `
            <li class="joorney-line">
                <span class="joorney-line-text">
                    ${originHTML(host)}
                    ${exception ? `<small>${escapeHTML(note)}</small>` : ''}
                    ${unanchoredHTML(host)}
                </span>
                ${anchorButtonHTML(host)}
                ${switchHTML({ on, label: `${name}, ${host.replace(HIDDEN_SCHEME, '')}: ${status}`, title: status, attributes: `data-action="host" data-host="${escapeHTML(host)}"` })}
            </li>
        `;
    }

    function addHostHTML() {
        if (!adding) {
            return `<p class="joorney-fpage-addopen"><button type="button" class="joorney-link-btn" data-action="add-open">${escapeHTML(t('optionsHome_addHost'))}</button></p>`;
        }
        return `
            <form class="joorney-fpage-add" novalidate>
                <label class="joorney-label" for="joorney-feature-new-host">${escapeHTML(t('optionsHome_addHost'))}</label>
                <div>
                    <input id="joorney-feature-new-host" class="joorney-input" type="text" autocomplete="off"
                        placeholder="${escapeHTML(t('optionsHome_addPlaceholder'))}" value="${escapeHTML(newHost)}">
                    <button type="submit" id="joorney-feature-add" class="joorney-btn">${escapeHTML(t('optionsHome_add'))}</button>
                    <button type="button" class="joorney-btn is-secondary" data-action="add-close">${escapeHTML(t('optionsFeature_cancel'))}</button>
                </div>
                ${regexAnchorHintHTML(newHost, escapeHTML(t('options_warning_regexAnchors')), escapeHTML(t('options_anchorRegex')))}
                ${error ? `<p class="joorney-error is-small" role="alert">${escapeHTML(error)}</p>` : ''}
            </form>
        `;
    }

    function whereHTML(state) {
        const title = `<h2 class="joorney-panel-title" id="joorney-feature-where-title">${escapeHTML(t('optionsFeature_whereTitle'))}</h2>`;
        if (feature.limited) {
            const origins = (feature.limitedOrigins ?? []).map(
                (origin) => `<li>${iconHTML('lock')}${originHTML(origin)}</li>`
            );
            return `
                ${title}
                <p class="joorney-help">${escapeHTML(t('optionsFeature_limitedHelp'))}</p>
                <ul class="joorney-fpage-fixed">${origins.join('')}</ul>
            `;
        }
        if (state === FEATURE_STATE.DEACTIVATED) {
            return `${title}<p class="joorney-help">${escapeHTML(stateHelp(state))}</p>`;
        }
        const hosts = listHosts(settings);
        const count = hosts.filter((host) => isActiveOnHost(settings, feature, host)).length;
        const counts = [`${count}`, `${hosts.length}`];
        const sentence = count > 1 ? t('optionsFeature_onCount', ...counts) : t('optionsFeature_onCountOne', ...counts);
        const countText = hosts.length ? ` ${sentence}` : '';
        return `
            ${title}
            <p class="joorney-help">${escapeHTML(stateHelp(state) + countText)}</p>
            ${hosts.length ? `<ul class="joorney-fpage-list">${hosts.map(hostRowHTML).join('')}</ul>` : ''}
            ${addHostHTML()}
        `;
    }

    // What survives a re-render, which replaces the nodes
    const focusKey = (el) => el.id || (el.dataset.action && `${el.dataset.action}:${el.dataset.host ?? ''}`);

    function render() {
        const state = getFeatureState(settings, feature);
        const input = whereEl.querySelector('#joorney-feature-new-host');
        if (input) newHost = input.value;
        const container = dynamicEls.find((el) => el.contains(document.activeElement));
        const focus = container && focusKey(document.activeElement);

        headEl.innerHTML = headerHTML(state);
        whereEl.innerHTML = whereHTML(state);
        if (offEl) offEl.hidden = state !== FEATURE_STATE.DEACTIVATED;

        if (focus) {
            Array.from(container.querySelectorAll('input, button'))
                .find((el) => focusKey(el) === focus)
                ?.focus({ preventScroll: true });
        }
    }

    async function refresh() {
        settings = await readStateSettings(features, currentSettings);
        if (headEl.isConnected) render();
    }
    //#endregion

    //#region Actions
    // Actions that wrote nothing to show: a re-render would replace the menu's trigger or the form just opened
    const NO_REFRESH = Symbol('no refresh');

    const hostSwitch = (host) => whereEl.querySelector(`[data-action="host"][data-host="${CSS.escape(host)}"]`);

    function closeForm() {
        const input = whereEl.querySelector('#joorney-feature-new-host');
        if (input) input.value = '';
        adding = false;
        newHost = '';
        error = '';
        render();
        whereEl.querySelector('[data-action="add-open"]')?.focus();
    }

    async function addNewHost() {
        newHost = whereEl.querySelector('#joorney-feature-new-host').value;
        error = '';
        try {
            const host = normalizeOrigin(newHost);
            // A host that only follows the default lists nothing: setHostFeature alone would not save it
            if (!listHosts(settings).includes(host)) await addHost(host);
            await setHostFeature(host, feature, true);
        } catch (ex) {
            if (!(ex instanceof OriginError)) throw ex;
            error = t(ex.messageKey);
            await refresh();
            return;
        }
        settings = await readStateSettings(features, currentSettings);
        if (headEl.isConnected) closeForm();
    }

    const ACTIONS = {
        active: async (el) => {
            await setFeatureActive(feature, el.getAttribute('aria-checked') !== 'true');
        },
        mode: (el) => {
            openModeMenu({ trigger: el, feature, settings });
            return NO_REFRESH;
        },
        host: async (el) => {
            await setHostFeature(el.dataset.host, feature, el.getAttribute('aria-checked') !== 'true');
        },
        'add-open': () => {
            adding = true;
            render();
            whereEl.querySelector('#joorney-feature-new-host').focus();
            return NO_REFRESH;
        },
        'add-close': () => {
            closeForm();
            return NO_REFRESH;
        },
        'anchor-regex': () => {
            const input = whereEl.querySelector('#joorney-feature-new-host');
            input.value = anchorRegexOrigin(input.value);
            whereEl.querySelector('[data-role="regex-hint"]').hidden = true;
            input.focus();
            return NO_REFRESH;
        },
        'anchor-host': async (el) => {
            const anchored = anchorRegexOrigin(el.dataset.host);
            try {
                const host = await renameHost(el.dataset.host, anchored);
                await refresh();
                if (host) hostSwitch(host)?.focus();
            } catch (ex) {
                if (!(ex instanceof OriginError)) throw ex;
                error = t(ex.messageKey);
                adding = true;
            }
        },
    };

    const onClick = async (event) => {
        const el = event.target.closest('[data-action]');
        if (!el || !dynamicEls.some((container) => container.contains(el))) return;
        if ((await ACTIONS[el.dataset.action]?.(el)) === NO_REFRESH) return;
        // Host writes that change nothing (same value) fire no STATE_CHANGE
        await refresh();
    };
    const onSubmit = (event) => {
        event.preventDefault();
        addNewHost();
    };
    const onInput = (event) => {
        if (event.target.id !== 'joorney-feature-new-host') return;
        const hint = whereEl.querySelector('[data-role="regex-hint"]');
        if (hint) hint.hidden = !isUnanchoredRegexOrigin(event.target.value);
    };
    for (const container of dynamicEls) container.addEventListener('click', onClick);
    whereEl.addEventListener('submit', onSubmit);
    whereEl.addEventListener('input', onInput);
    //#endregion

    //#region Refresh and cleanup
    let refreshTimer;
    // Coalesce the events of a bulk write into one render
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
        if (feature.id === 'ambient') unloadAmbientSettings();
        customization?.unload();
    };
    document.addEventListener(UI_EVENTS.STATE_CHANGE, onStateChange);
    document.addEventListener(UI_EVENTS.PAGE_CHANGE, onPageChange);
    Runtime.onMessage.addListener(onPopupMessage);
    //#endregion

    // The option_customization of the settings, unloaded with the page
    let customization = null;
    render();
    await loadSettings();

    async function loadSettings() {
        const container = root.querySelector('[data-role="settings"]');
        if (!container) return;
        if (feature.id === 'ambient') {
            container.innerHTML = ambientSettingsHTML();
            applyI18n(container);
            await loadAmbientSettings();
            return;
        }
        const html = settingsBlockHTML(feature.id);
        // customization.option without a block in settings.js (BLOCKS): say so rather than show an empty tab
        if (!html) {
            container.innerHTML = `<p class="joorney-empty">${escapeHTML(t('optionsFeature_settingsMissing'))}</p>`;
            return;
        }
        container.innerHTML = html;
        applyI18n(container);
        customization = await importFeatureCustomizationFile(feature.id);
        await customization.load();
    }
}

export const PAGE = {
    id: FEATURE_PAGE_ID,
    tour: 'tour_preferences',
    // The tour needs a feature with a Settings card; a feature page opened by a link keeps its own params
    tourParams: { feature: 'themeSwitch' },
    labelKey: 'options_menu_features',
    hidden: true,
    activeMenu: FEATURES_PAGE_ID,
    path: './pages/feature/index.html',
    loader: loadPage,
};
