import { bindFeatureCards, featureCardHTML, stateHelp, stateLabel } from '../../options/src/ui/feature_card.js';
import { FEATURE_STATE } from '../../options/src/ui/state.js';
import { escapeHTML } from '../../src/html_generator.js';
import { categoryName, featureDescription, featureName, t } from '../../src/utils/i18n.js';
import { iconHTML } from '../../src/utils/icons.js';
import { isOnByDefault } from './features.js';

/**
 * Options section: three views of the options page, drawn with its own styles. Nothing is stored: what the visitor
 * moves or switches stays in 'view' until the page is left.
 */

const PICKS = [
    { id: 'hosts', icon: 'home', labelKey: 'site_options_hosts', helpKey: 'site_options_hostsHelp' },
    { id: 'board', icon: 'view_kanban', labelKey: 'site_options_board', helpKey: 'site_options_boardHelp' },
    { id: 'page', icon: 'tune', labelKey: 'site_options_page', helpKey: 'site_options_pageHelp' },
];
const STATES = [FEATURE_STATE.EVERYWHERE, FEATURE_STATE.LISTED, FEATURE_STATE.DEACTIVATED];
const ALL = 'all';

const HOSTS = [
    { name: 'mycompany.odoo.com', extra: ['assignMeTask', 'unfocusApp', 'pinMessage'] },
    { name: 'mycompany-staging.odoo.com', extra: ['awesomeStyle'], without: ['starringPriorityEffect'] },
    { name: 'crm.example.com', extra: ['assignMeTask', 'unfocusApp'], without: ['showMyBadge', 'contextOdooMenus'] },
];
const LISTED = ['assignMeTask', 'unfocusApp', 'ambient'];
// The feature of the third view, with its two behaviour switches
const SHOWN_FEATURE = 'unfocusApp';
const BEHAVIOURS = [
    { id: 'reorder', icon: 'swap_vert', labelKey: 'optionsUnfocus_reorder' },
    { id: 'share', icon: 'share', labelKey: 'optionsUnfocus_share' },
];

const view = {
    pick: 'board',
    host: 0,
    category: ALL,
    hosts: [],
    states: new Map(),
    shownState: FEATURE_STATE.LISTED,
    behaviours: new Set(['reorder']),
    dragged: undefined,
};

function prepare(features) {
    if (view.hosts.length) return;
    view.hosts = HOSTS.map(({ extra = [], without = [] }) => {
        const defaults = features.filter((feature) => isOnByDefault(feature) && !without.includes(feature.id));
        return new Set([...defaults.map((feature) => feature.id), ...extra]);
    });
    for (const feature of features) {
        const otherwise = LISTED.includes(feature.id) ? FEATURE_STATE.LISTED : FEATURE_STATE.DEACTIVATED;
        view.states.set(feature.id, isOnByDefault(feature) ? FEATURE_STATE.EVERYWHERE : otherwise);
    }
}

export function renderOptions(allFeatures) {
    const features = allFeatures.filter((feature) => !feature.limited);
    prepare(features);
    const root = document.getElementById('site-options');
    root.innerHTML = `
        <ul class="site-picks">${PICKS.map(pickHTML).join('')}</ul>
        <div class="site-window">
            <div class="joorney-nav">
                <span class="joorney-nav-brand">
                    <span class="joorney-nav-logo"><img src="./images/icon_128.svg" alt=""></span><span>Joorney</span>
                </span>
                <ul class="joorney-nav-links">
                    ${tabHTML('hosts', t('site_options_home'), view.pick === 'hosts')}
                    ${tabHTML('board', t('site_nav_features'), view.pick !== 'hosts')}
                </ul>
            </div>
            <div class="site-window-body">${VIEWS[view.pick](features)}</div>
        </div>
    `;

    const refresh = () => {
        const focus = document.activeElement?.closest('[data-focus]')?.dataset.focus;
        const scroll = root.querySelector('.site-window-body').scrollTop;
        const pick = view.pick;
        renderOptions(allFeatures);
        if (pick === view.pick) root.querySelector('.site-window-body').scrollTop = scroll;
        if (focus) root.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
    };
    root.onclick = (event) => {
        const button = event.target.closest('[data-set]');
        if (!button) return;
        const { set, value } = button.dataset;
        if (set === 'behaviour') toggle(view.behaviours, value);
        else view[set] = set === 'host' ? Number(value) : value;
        refresh();
    };
    bindFeatureCards(root.querySelector('.site-window-body'), {
        expandable: false,
        onSwitch: (id) => {
            toggle(view.hosts[view.host], id);
            root.querySelector('[data-role="host-count"]').textContent = hostCount(features, view.host);
            root.querySelector('.is-selected .joorney-home-hostcount').textContent = activeCount(view.host);
        },
    });
    bindDragAndDrop(root, refresh);
}

function toggle(set, value) {
    if (!set.delete(value)) set.add(value);
}

function pickHTML({ id, icon, labelKey, helpKey }) {
    return `
        <li>
            <button type="button" data-set="pick" data-value="${id}" data-focus="pick:${id}" aria-pressed="${view.pick === id}">
                <span class="joorney-icon-box">${iconHTML(icon, { filled: true })}</span>
                <span><strong>${escapeHTML(t(labelKey))}</strong><span>${escapeHTML(t(helpKey))}</span></span>
            </button>
        </li>
    `;
}

function tabHTML(pick, label, active) {
    return `<li class="joorney-nav-item"><button type="button" class="joorney-nav-link${active ? ' active' : ''}" data-set="pick" data-value="${pick}" data-focus="tab:${pick}">${escapeHTML(label)}</button></li>`;
}

function activeCount(host) {
    return t('optionsHome_hostsActive', `${view.hosts[host].size}`);
}

function hostCount(features, host) {
    return t('optionsHome_sectionCount', `${view.hosts[host].size}`, `${features.length}`);
}

const VIEWS = {
    hosts: (features) => {
        const hosts = HOSTS.map(
            ({ name }, index) => `
                <li class="joorney-home-host${index === view.host ? ' is-selected' : ''}">
                    <button type="button" class="joorney-home-hostbtn" data-set="host" data-value="${index}" data-focus="host:${index}" aria-pressed="${index === view.host}">
                        <span class="joorney-home-hostline"><span class="joorney-home-hostname">${name}</span></span>
                        <span class="joorney-home-hostcount">${escapeHTML(activeCount(index))}</span>
                    </button>
                </li>
            `
        );
        const categories = [ALL, ...new Set(features.map((feature) => feature.category))];
        const pills = categories.map((category) => {
            const label = category === ALL ? t('site_all') : categoryName(category);
            return `<button type="button" class="joorney-pill" data-set="category" data-value="${category}" data-focus="category:${category}" aria-pressed="${category === view.category}">${escapeHTML(label)}</button>`;
        });
        const cards = features
            .filter((feature) => view.category === ALL || feature.category === view.category)
            .map((feature) =>
                featureCardHTML(feature, {
                    switchOn: view.hosts[view.host].has(feature.id),
                    href: '',
                    category: false,
                    details: false,
                    info: false,
                })
            );
        return `
            <div class="joorney-home-layout">
                <aside class="joorney-panel joorney-home-side">
                    <h3 class="joorney-home-panelhead">${escapeHTML(t('site_options_hostList'))}</h3>
                    <ul class="joorney-home-hostlist">${hosts.join('')}</ul>
                </aside>
                <div class="joorney-home-main">
                    <h3 class="joorney-home-title">${HOSTS[view.host].name}</h3>
                    <p class="joorney-home-sub" data-role="host-count">${escapeHTML(hostCount(features, view.host))}</p>
                    <div class="joorney-pills">${pills.join('')}</div>
                    <div class="site-window-cards">${cards.join('')}</div>
                </div>
            </div>
        `;
    },

    board: (features) => {
        const zones = STATES.map((state) => {
            const list = features.filter((feature) => view.states.get(feature.id) === state);
            const cards = list.map((feature) =>
                featureCardHTML(feature, {
                    href: '',
                    grip: true,
                    muted: state === FEATURE_STATE.DEACTIVATED,
                    details: false,
                    info: false,
                })
            );
            const empty = `<p class="joorney-fb-empty">${escapeHTML(t('optionsFeatures_empty'))}</p>`;
            return `
                <section class="joorney-fb-zone is-${state}" data-zone="${state}" aria-label="${escapeHTML(stateLabel(state))}">
                    <div class="joorney-fb-zonehead">
                        <div class="joorney-fb-zonetop">
                            <h3 class="joorney-fb-zonetitle">${escapeHTML(stateLabel(state))}</h3>
                            <span class="joorney-fb-zonecount">${list.length}</span>
                        </div>
                        <p class="joorney-fb-zonehelp">${escapeHTML(stateHelp(state))}</p>
                    </div>
                    <div class="joorney-fb-drop">${cards.join('') || empty}</div>
                </section>
            `;
        });
        return `<div class="joorney-fb-zones">${zones.join('')}</div>`;
    },

    page: (features) => {
        const feature = features.find(({ id }) => id === SHOWN_FEATURE);
        const states = STATES.map(
            (state) => `
                <button type="button" class="joorney-feature-opt${state === view.shownState ? ' is-selected' : ''}" data-set="shownState" data-value="${state}" data-focus="state:${state}" aria-pressed="${state === view.shownState}">
                    <b>${escapeHTML(stateLabel(state))}</b><span>${escapeHTML(stateHelp(state))}</span>
                </button>
            `
        );
        const behaviours = BEHAVIOURS.map(({ id, icon, labelKey }) => {
            const label = escapeHTML(t(labelKey));
            return `
                <div class="joorney-behaviour-row">
                    <span class="joorney-icon-box joorney-behaviour-icon">${iconHTML(icon)}</span>
                    <div class="joorney-behaviour-text"><span class="joorney-behaviour-label">${label}</span></div>
                    <button type="button" role="switch" class="joorney-switch" data-set="behaviour" data-value="${id}" data-focus="behaviour:${id}" aria-checked="${view.behaviours.has(id)}" aria-label="${label}"></button>
                </div>
            `;
        });
        return `
            <div class="joorney-feature">
                <div class="joorney-feature-top">
                    <span class="joorney-feature-icon">${iconHTML(feature.icon, { filled: true })}</span>
                    <div class="joorney-feature-title">
                        <h3 class="joorney-page-title">${escapeHTML(featureName(feature))}</h3>
                        <p class="joorney-help">${escapeHTML(featureDescription(feature))}</p>
                    </div>
                </div>
                <section class="joorney-panel">
                    <h4 class="joorney-feature-subtitle">${escapeHTML(t('optionsFeature_whereTitle'))}</h4>
                    <div class="joorney-feature-opts">${states.join('')}</div>
                </section>
                <section class="joorney-panel">
                    <h4 class="joorney-feature-subtitle">${escapeHTML(t('optionsFeature_behaviourTitle'))}</h4>
                    <div class="joorney-behaviour">${behaviours.join('')}</div>
                </section>
            </div>
        `;
    },
};

function bindDragAndDrop(root, refresh) {
    const drops = [...root.querySelectorAll('.joorney-fb-drop')];
    const mark = (target) => {
        for (const drop of drops) drop.classList.toggle('is-over', drop === target);
    };
    root.ondragstart = (event) => {
        const card = event.target.closest?.('[data-feature-id]');
        if (!card) return;
        view.dragged = card.dataset.featureId;
        event.dataTransfer.effectAllowed = 'move';
        // Firefox starts no drag without data
        event.dataTransfer.setData('text/plain', view.dragged);
        card.classList.add('is-dragging');
    };
    root.ondragover = (event) => {
        const zone = event.target.closest('[data-zone]');
        mark(view.dragged && zone?.querySelector('.joorney-fb-drop'));
        if (view.dragged && zone) event.preventDefault();
    };
    root.ondrop = (event) => {
        const zone = event.target.closest('[data-zone]');
        if (!view.dragged || !zone) return;
        event.preventDefault();
        view.states.set(view.dragged, zone.dataset.zone);
        view.dragged = undefined;
        refresh();
    };
    root.ondragend = (event) => {
        view.dragged = undefined;
        mark(undefined);
        event.target.closest?.('.is-dragging')?.classList.remove('is-dragging');
    };
}
