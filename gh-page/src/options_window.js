import { bindChoices, setChoice } from '../../options/src/ui/choices.js';
import { UI_EVENTS } from '../../options/src/ui/events.js';
import {
    bindFeatureCards,
    CATEGORY_ORDER,
    categoryTabsHTML,
    featureCardHTML,
    featureFacts,
    hostStatus,
    modeButtonHTML,
    switchHTML,
} from '../../options/src/ui/feature_card.js';
import { openModeMenu } from '../../options/src/ui/mode_menu.js';
import {
    FEATURE_STATE,
    getFeatureState,
    getListingHosts,
    isActiveOnHost,
    readStateSettings,
    setHostFeature,
    setHostFeatures,
} from '../../options/src/ui/state.js';
import { escapeHTML } from '../../src/html_generator.js';
import { StorageSync } from '../../src/utils/browser.js';
import { categoryName, featureDescription, featureDetails, featureName, t } from '../../src/utils/i18n.js';
import { iconHTML } from '../../src/utils/icons.js';
import { isOnByDefault } from './features.js';

/**
 * Options section: three views of the options page, drawn with its own styles and run by its own state code, on the
 * in-memory storage of the site: nothing is kept once the page is left.
 */

const PICKS = [
    { id: 'list', icon: 'checklist', labelKey: 'site_options_list', helpKey: 'site_options_listHelp' },
    { id: 'hosts', icon: 'home', labelKey: 'site_options_hosts', helpKey: 'site_options_hostsHelp' },
    { id: 'page', icon: 'tune', labelKey: 'site_options_page', helpKey: 'site_options_pageHelp' },
];
const ALL = 'all';

const HOSTS = ['https://mycompany.odoo.com', 'https://mycompany-staging.odoo.com', 'https://crm.example.com'];
// A host lists its exceptions to the default of a feature: on for 'Off by default', off for 'On by default'
const EXCEPTIONS = [
    ['assignMeTask', 'unfocusApp'],
    ['assignMeTask', 'starringPriorityEffect', 'ambient'],
    ['assignMeTask', 'showMyBadge', 'contextOdooMenus'],
];
const LISTED = ['assignMeTask', 'unfocusApp', 'ambient', 'followUnfollow'];
const SHOWN_FEATURE = 'unfocusApp';
const BEHAVIOURS = [
    {
        setting: 'unfocusAppReorderEnabled',
        icon: 'swap_vert',
        labelKey: 'optionsUnfocus_reorder',
        helpKey: 'optionsUnfocus_reorderHelp',
    },
    {
        setting: 'unfocusAppShareEnabled',
        icon: 'share',
        labelKey: 'optionsUnfocus_share',
        helpKey: 'optionsUnfocus_shareHelp',
    },
];

const view = {
    pick: 'list',
    host: HOSTS[0],
    category: ALL,
    search: '',
    tab: 'settings',
    behaviours: new Set(['unfocusAppReorderEnabled']),
};
let features = [];
let settings;
let seeded;

const plain = (text) =>
    text
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '');
const shortHost = (host) => host.replace(/^https:\/\//, '');
const getRoot = () => document.getElementById('site-options');

function seed() {
    const values = {
        originsFilterOrigins: Object.fromEntries(
            HOSTS.map((host, index) => [host, Object.fromEntries(EXCEPTIONS[index].map((id) => [id, true]))])
        ),
    };
    for (const feature of features) {
        const listed = LISTED.includes(feature.id);
        values[`${feature.id}Enabled`] = listed || isOnByDefault(feature);
        values[`${feature.id}WhitelistMode`] = listed;
    }
    return StorageSync.set(values);
}

export async function renderOptions(allFeatures) {
    features = allFeatures.filter((feature) => !feature.limited);
    if (!seeded) {
        seeded = seed();
        bind(getRoot());
    }
    await seeded;
    settings = await readStateSettings(features);
    render();
}

//#region Views
const categories = () => [...new Set([...CATEGORY_ORDER, ...features.map((feature) => feature.category)])];
const stateOf = (feature) => getFeatureState(settings, feature);
const isDeactivated = (feature) => stateOf(feature) === FEATURE_STATE.DEACTIVATED;
const inCategory = (feature) => view.category === ALL || feature.category === view.category;

function tabsHTML() {
    const tabs = categories().map((category) => ({ value: category, label: categoryName(category) }));
    return categoryTabsHTML([{ value: ALL, label: t('optionsHome_categoryAll') }, ...tabs], view.category);
}

function groupHTML(title, note, rows) {
    return `
        <section class="joorney-group" aria-label="${escapeHTML(title)}">
            <h3 class="joorney-group-title">${escapeHTML(title)}${note ? ` <span>${escapeHTML(note)}</span>` : ''}</h3>
            ${rows}
        </section>
    `;
}

function listHTML() {
    const query = plain(view.search.trim());
    const found = features.filter(
        (feature) =>
            inCategory(feature) && plain(`${featureName(feature)} ${featureDescription(feature)}`).includes(query)
    );
    if (!found.length) return `<p class="joorney-empty">${escapeHTML(t('optionsFeatures_none'))}</p>`;
    return categories()
        .map((category) => {
            const rows = found
                .filter((feature) => feature.category === category)
                .map((feature) =>
                    featureCardHTML(feature, {
                        action: modeButtonHTML(feature, stateOf(feature)),
                        muted: isDeactivated(feature),
                        href: '',
                        info: false,
                    })
                );
            return rows.length ? groupHTML(categoryName(category), '', rows.join('')) : '';
        })
        .join('');
}

function hostRowHTML(feature) {
    const deactivated = isDeactivated(feature);
    const on = isActiveOnHost(settings, feature, view.host);
    const status = hostStatus(settings, feature, view.host);
    let note = '';
    if (!deactivated && getListingHosts(settings, view.host, feature.id).length) {
        note = on ? t('optionsHome_noteOnHere') : t('optionsHome_noteOffHere');
    }
    return featureCardHTML(feature, {
        switchOn: deactivated ? undefined : on,
        switchLabel: `${featureName(feature)}: ${status}`,
        switchTitle: status,
        action: deactivated
            ? `<button type="button" class="joorney-link-btn" data-action="activate" aria-haspopup="menu" aria-expanded="false">${escapeHTML(t('optionsHome_activate'))}</button>`
            : '',
        note,
        muted: deactivated,
        href: '',
        info: false,
    });
}

function countText(list, host) {
    const on = list.filter((feature) => isActiveOnHost(settings, feature, host));
    return t('optionsHome_sectionCount', `${on.length}`, `${list.length}`);
}

function homeHTML() {
    const hosts = HOSTS.map((host) => {
        const selected = host === view.host;
        const active = features.filter((feature) => isActiveOnHost(settings, feature, host)).length;
        return `
            <li class="joorney-home-host${selected ? ' is-selected' : ''}">
                <button type="button" class="joorney-home-hostbtn" data-action="host" data-host="${host}" data-focus="host:${host}" aria-pressed="${selected}">
                    <span class="joorney-home-hostname">${escapeHTML(shortHost(host))}</span>
                    <span class="joorney-home-hostcount">${escapeHTML(t('optionsHome_hostsActive', `${active}`))}</span>
                </button>
            </li>
        `;
    });
    const groups = categories().map((category) => {
        const list = features.filter(
            (feature) => feature.category === category && inCategory(feature) && !isDeactivated(feature)
        );
        if (!list.length) return '';
        return groupHTML(categoryName(category), countText(list, view.host), list.map(hostRowHTML).join(''));
    });
    const off = features.filter((feature) => inCategory(feature) && isDeactivated(feature));
    const offGroup = off.length
        ? groupHTML(t('optionsHome_deactivatedTitle'), t('optionsHome_deactivatedNote'), off.map(hostRowHTML).join(''))
        : '';
    const alive = features.filter((feature) => !isDeactivated(feature));
    return `
        <div class="joorney-home-layout">
            <aside class="joorney-home-side">
                <div class="joorney-home-sidehead"><h3 class="joorney-panel-title">${escapeHTML(t('optionsHome_title'))}</h3></div>
                <ul class="joorney-home-hostlist">${hosts.join('')}</ul>
            </aside>
            <div class="joorney-home-main">
                <div class="joorney-home-head">
                    <div class="joorney-home-heading">
                        <h3 class="joorney-home-title">${escapeHTML(shortHost(view.host))}</h3>
                        <p class="joorney-home-sub">${escapeHTML(countText(alive, view.host))}</p>
                    </div>
                    <div class="joorney-home-headbtns">
                        <button type="button" class="joorney-btn is-secondary is-small" data-action="all" data-on="true" data-focus="all:on">${escapeHTML(t('optionsHome_allOn'))}</button>
                        <button type="button" class="joorney-btn is-secondary is-small" data-action="all" data-on="false" data-focus="all:off">${escapeHTML(t('optionsHome_allOff'))}</button>
                    </div>
                </div>
                ${tabsHTML()}
                ${groups.join('')}${offGroup}
            </div>
        </div>
    `;
}

function settingsTabHTML() {
    return BEHAVIOURS.map(({ setting, icon, labelKey, helpKey }) => {
        const label = t(labelKey);
        return `
            <div class="joorney-opt">
                ${iconHTML(icon)}
                <div>
                    <span class="joorney-opt-label">${escapeHTML(label)}</span>
                    <p class="joorney-opt-help">${escapeHTML(t(helpKey))}</p>
                </div>
                ${switchHTML({ on: view.behaviours.has(setting), label, attributes: `data-action="behaviour" data-setting="${setting}" data-focus="behaviour:${setting}"` })}
            </div>
        `;
    }).join('');
}

function hostsTabHTML(feature) {
    const rows = HOSTS.map((host) => {
        const on = isActiveOnHost(settings, feature, host);
        const status = hostStatus(settings, feature, host);
        const exception = getListingHosts(settings, host, feature.id).length > 0;
        const note = on ? t('optionsFeature_onHere') : t('optionsFeature_offHere');
        return `
            <li class="joorney-line">
                <span class="joorney-line-text">${escapeHTML(shortHost(host))}${exception ? `<small>${escapeHTML(note)}</small>` : ''}</span>
                ${switchHTML({
                    on,
                    label: `${featureName(feature)}, ${shortHost(host)}: ${status}`,
                    title: status,
                    disabled: isDeactivated(feature),
                    attributes: `data-action="hostswitch" data-host="${host}" data-focus="hostswitch:${host}"`,
                })}
            </li>
        `;
    });
    return `
        <section class="joorney-panel is-first">
            <h4 class="joorney-panel-title">${escapeHTML(t('optionsFeature_about'))}</h4>
            <p class="joorney-fpage-about">${escapeHTML(featureDetails(feature) || featureDescription(feature))}</p>
            <p class="joorney-facts">${escapeHTML(featureFacts(feature))}</p>
        </section>
        <section class="joorney-panel">
            <h4 class="joorney-panel-title">${escapeHTML(t('optionsFeature_whereTitle'))}</h4>
            <ul class="joorney-fpage-list">${rows.join('')}</ul>
        </section>
    `;
}

function pageHTML() {
    const feature = features.find(({ id }) => id === SHOWN_FEATURE);
    const name = featureName(feature);
    const tab = (value, label) =>
        `<button type="button" role="tab" data-value="${value}" data-focus="tab:${value}">${escapeHTML(label)}</button>`;
    return `
        <div class="joorney-fpage-head">
            ${iconHTML(feature.icon, { filled: true })}
            <div>
                <h3 class="joorney-panel-title">${escapeHTML(name)}</h3>
                <p>${escapeHTML(featureDescription(feature))}</p>
            </div>
            ${modeButtonHTML(feature, stateOf(feature))}
        </div>
        <div class="joorney-tabs is-line" role="tablist" aria-label="${escapeHTML(name)}">
            ${tab('settings', t('optionsFeature_settings'))}${tab('hosts', t('optionsFeature_aboutHosts'))}
        </div>
        <div class="joorney-fpage-hosts" role="tabpanel">${view.tab === 'hosts' ? hostsTabHTML(feature) : settingsTabHTML()}</div>
    `;
}

function bodyHTML() {
    if (view.pick === 'hosts') return homeHTML();
    if (view.pick === 'page') return pageHTML();
    const label = escapeHTML(t('optionsFeatures_search'));
    return `
        <div class="joorney-features-tools">
            <label class="joorney-search">
                ${iconHTML('search')}
                <input class="joorney-input" type="search" autocomplete="off" data-focus="search" value="${escapeHTML(view.search)}" placeholder="${label}" aria-label="${label}">
            </label>
            ${tabsHTML()}
        </div>
        <div data-role="list" aria-live="polite">${listHTML()}</div>
    `;
}
//#endregion

function pickHTML({ id, icon, labelKey, helpKey }) {
    return `
        <li>
            <button type="button" data-action="pick" data-pick="${id}" data-focus="pick:${id}" aria-pressed="${view.pick === id}">
                ${iconHTML(icon, { filled: true })}
                <span><strong>${escapeHTML(t(labelKey))}</strong><span>${escapeHTML(t(helpKey))}</span></span>
            </button>
        </li>
    `;
}

function navHTML(pick, label, active) {
    return `<li class="joorney-nav-item"><button type="button" class="joorney-nav-link${active ? ' active' : ''}" data-action="pick" data-pick="${pick}" data-focus="nav:${pick}">${escapeHTML(label)}</button></li>`;
}

// The controls of a row or of the category tabs have no name of their own
function focusKey(element) {
    if (element.dataset.focus) return element.dataset.focus;
    if (element.dataset.category) return `category:${element.dataset.category}`;
    const card = element.closest('[data-feature-id]');
    return card && `${card.dataset.featureId}|${element.dataset.action}`;
}

function render() {
    const root = getRoot();
    const active = root.contains(document.activeElement) ? document.activeElement : undefined;
    const focus = active && focusKey(active);
    const previous = root.querySelector('.site-window-body');
    const scroll = previous?.dataset.pick === view.pick ? previous.scrollTop : 0;

    root.innerHTML = `
        <ul class="site-picks">${PICKS.map(pickHTML).join('')}</ul>
        <div class="site-window">
            <div class="joorney-nav">
                <span class="joorney-nav-brand">
                    <span class="joorney-nav-logo"><img src="./images/icon_128.svg" alt=""></span><span>Joorney</span>
                </span>
                <ul class="joorney-nav-links">
                    ${navHTML('hosts', t('options_menu_home'), view.pick === 'hosts')}
                    ${navHTML('list', t('options_menu_features'), view.pick !== 'hosts')}
                </ul>
            </div>
            <div class="site-window-body" data-pick="${view.pick}">${bodyHTML()}</div>
        </div>
    `;
    root.querySelector('.site-window-body').scrollTop = scroll;

    const tablist = root.querySelector('[role="tablist"]');
    if (tablist) {
        setChoice(tablist, view.tab);
        bindChoices(tablist, (tab) => {
            view.tab = tab;
            render();
        });
    }

    if (!focus) return;
    const controls = [...root.querySelectorAll('button, input')];
    // Activated: the button is gone, the switch of its row takes the focus
    const target =
        controls.find((element) => focusKey(element) === focus) ??
        controls.find((element) => focusKey(element) === focus.replace('|activate', '|switch'));
    target?.focus({ preventScroll: true });
}

const ACTIONS = {
    pick: ({ dataset }) => {
        view.pick = dataset.pick;
        render();
    },
    host: ({ dataset }) => {
        view.host = dataset.host;
        render();
    },
    category: ({ dataset }) => {
        view.category = dataset.category;
        render();
    },
    all: ({ dataset }) => {
        const shown = features.filter((feature) => inCategory(feature) && !isDeactivated(feature));
        setHostFeatures(view.host, shown, dataset.on === 'true');
    },
    behaviour: ({ dataset }) => {
        if (!view.behaviours.delete(dataset.setting)) view.behaviours.add(dataset.setting);
        render();
    },
    hostswitch: (button) => {
        const feature = features.find(({ id }) => id === SHOWN_FEATURE);
        setHostFeature(button.dataset.host, feature, button.getAttribute('aria-checked') !== 'true');
    },
    mode: (button) => openMenu(button),
    activate: (button) => openMenu(button, true),
};

function openMenu(trigger, activating = false) {
    const id = trigger.closest('[data-feature-id]')?.dataset.featureId ?? SHOWN_FEATURE;
    openModeMenu({ trigger, feature: features.find((feature) => feature.id === id), settings, activating });
}

function bind(root) {
    root.addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        const action = button.dataset.category ? 'category' : button.dataset.action;
        ACTIONS[action]?.(button);
    });
    root.addEventListener('input', (event) => {
        if (event.target.type !== 'search') return;
        view.search = event.target.value;
        root.querySelector('[data-role="list"]').innerHTML = listHTML();
    });
    bindFeatureCards(root, {
        onSwitch: (id, on) =>
            setHostFeature(
                view.host,
                features.find((feature) => feature.id === id),
                on
            ),
    });
    document.addEventListener(UI_EVENTS.STATE_CHANGE, async () => {
        settings = await readStateSettings(features);
        render();
    });
}
