import { escapeHTML } from '../../../src/html_generator.js';
import { regexSchemePrefix } from '../../../src/utils/authorize.js';
import { Runtime } from '../../../src/utils/browser.js';
import { categoryName, featureName, t } from '../../../src/utils/i18n.js';
import { iconHTML } from '../../../src/utils/icons.js';
import { MESSAGE_ACTION } from '../../../src/utils/messaging.js';
import { isAdvancedHostView, setAdvancedHostView } from '../../src/host_view.js';
import {
    anchorRegexOrigin,
    isRegexOrigin,
    isUnanchoredRegexOrigin,
    OriginError,
    regexAnchorHintHTML,
} from '../../src/origins.js';
import { dispatchActionDone, UI_EVENTS } from '../../src/ui/events.js';
import {
    bindFeatureCards,
    CATEGORY_ORDER,
    categoryTabsHTML,
    featureCardHTML,
    featurePageURL,
    hostStatus,
    stateLabel,
    switchHTML,
} from '../../src/ui/feature_card.js';
import { openInfoModal } from '../../src/ui/info_modal.js';
import { openModeMenu } from '../../src/ui/mode_menu.js';
import {
    addHost,
    FEATURE_STATE,
    getFeatureMode,
    getFeatureState,
    getListingHosts,
    isActiveOnHost,
    listHosts,
    readStateSettings,
    removeHost,
    renameHost,
    setFeatureActive,
    setHostFeature,
    setHostFeatures,
} from '../../src/ui/state.js';

/**
 * Home: the features per host. Simple view: one host at a time. Advanced view ('optionsAdvancedHostView'): the
 * hosts x features matrix. Every write goes through options/src/ui/state.js and the page re-renders on its
 * STATE_CHANGE event.
 */

const ALL = 'all';
// Selection key of the pinned built-in row. Not an origin and not stored: never pass it to state.js host functions
const RUNBOT_HOST = '__joorney_runbot__';
export async function loadPage(features, currentSettings) {
    const root = document.getElementById('joorney-home');
    const normal = features.filter((f) => !f.limited);
    const limited = features.filter((f) => f.limited);
    const byID = (id) => features.find((f) => f.id === id);
    // A feature without a category must not add an empty pill
    const categories = [...new Set([...CATEGORY_ORDER, ...normal.map((f) => f.category)])].filter(
        (c) => c && normal.some((f) => f.category === c)
    );

    const view = {
        settings: await readStateSettings(features, currentSettings),
        advanced: await isAdvancedHostView(),
        selected: undefined,
        filter: ALL,
        pendingRemove: undefined,
        newHost: '',
        error: '',
    };
    const hasRunbot = limited.length > 0;
    const runbotOrigins = [...new Set(limited.flatMap((f) => f.limitedOrigins ?? []))];
    const firstSelection = () => listHosts(view.settings)[0] ?? (hasRunbot ? RUNBOT_HOST : undefined);
    view.selected = firstSelection();

    //#region Rendering
    const hostsOf = () => listHosts(view.settings);
    const on = (feature, host) => isActiveOnHost(view.settings, feature, host);
    // A listed host is an exception to the default of the mode, a regex entry matching it counts
    const excepted = (feature, host) => getListingHosts(view.settings, host, feature.id).length > 0;
    const countOn = (host) => normal.filter((f) => on(f, host)).length;
    const runbotActive = (feature) => Boolean(view.settings[`${feature.id}Enabled`]);
    const runbotCount = () => limited.filter(runbotActive).length;
    const isRunbotSelected = () => hasRunbot && view.selected === RUNBOT_HOST;

    function addFormHTML(prefix) {
        const id = `joorney-home-new-${prefix}`;
        return `
            <div class="joorney-home-add">
                <label class="joorney-label" for="${id}">${escapeHTML(t('optionsHome_addHost'))}</label>
                <div class="joorney-home-addrow">
                    <input id="${id}" class="joorney-input" type="text" autocomplete="off" data-focus="add-${prefix}" data-role="new-host"
                        placeholder="${escapeHTML(t('optionsHome_addPlaceholder'))}" value="${escapeHTML(view.newHost)}">
                    <button type="button" class="joorney-btn" data-action="add" data-focus="add-btn-${prefix}">${escapeHTML(t('optionsHome_add'))}</button>
                </div>
                ${regexAnchorHintHTML(view.newHost, escapeHTML(t('options_warning_regexAnchors')), escapeHTML(t('options_anchorRegex')))}
                ${view.error ? `<p class="joorney-error is-small joorney-home-error" role="alert">${escapeHTML(view.error)}</p>` : ''}
            </div>
        `;
    }

    // 'http://' stays: it is not what one expects of a host
    const shortHost = (host) => host.replace(regexSchemePrefix, '').replace(/^https:\/\//, '');
    // Redundant inside the Runbot group, the other places need it
    const runbotName = (feature) => featureName(feature).replace(/^\[Runbot\]\s*/, '');

    function confirmHTML(host) {
        const question = escapeHTML(t('optionsHome_removeConfirm', shortHost(host)));
        return `
            <div class="joorney-home-confirm" role="group" aria-label="${question}">
                <span>${question}</span>
                <button type="button" class="joorney-btn is-small" data-action="remove-yes" data-host="${escapeHTML(host)}" data-focus="remove-yes">${escapeHTML(t('optionsHome_removeYes'))}</button>
                <button type="button" class="joorney-btn is-secondary is-small" data-action="remove-cancel" data-host="${escapeHTML(host)}" data-focus="remove-cancel">${escapeHTML(t('optionsHome_removeCancel'))}</button>
            </div>
        `;
    }

    function unanchoredChipHTML(host) {
        if (!isUnanchoredRegexOrigin(host)) return '';
        return `<span class="joorney-chip is-warning" title="${escapeHTML(t('options_unanchoredTitle'))}">${iconHTML('warning')}${escapeHTML(t('options_unanchoredChip'))}</span>`;
    }

    function hostButtonsHTML(host) {
        const h = escapeHTML(host);
        const remove = escapeHTML(t('optionsHome_removeHost', shortHost(host)));
        let anchor = '';
        // Saved regex host without ^...$: one click rewrites it anchored, keeping its features
        if (isUnanchoredRegexOrigin(host)) {
            const label = escapeHTML(t('options_anchorHost', host));
            anchor = `<button type="button" class="joorney-icon-btn" data-action="anchor-host" data-host="${h}" data-focus="anchor:${h}" aria-label="${label}" title="${label}">${iconHTML('build')}</button>`;
        }
        return `${anchor}<button type="button" class="joorney-icon-btn" data-action="remove-ask" data-host="${h}" data-focus="remove:${h}" aria-label="${remove}" title="${remove}">${iconHTML('close')}</button>`;
    }

    function hostNameHTML(host) {
        return `<span class="joorney-home-hostname${isRegexOrigin(host) ? ' joorney-mono' : ''}">${escapeHTML(shortHost(host))}</span>`;
    }

    function runbotRowHTML() {
        const selected = isRunbotSelected();
        return `
            <li class="joorney-home-host${selected ? ' is-selected' : ''}">
                <button type="button" class="joorney-home-hostbtn" data-action="select-runbot" data-focus="host:runbot" aria-pressed="${selected}" title="${escapeHTML(runbotOrigins.join(', '))}">
                    <span class="joorney-home-hostname">${escapeHTML(t('optionsHome_runbotName'))}</span>
                    <span class="joorney-home-hostcount">${escapeHTML(t('optionsHome_builtInActive', `${runbotCount()}`))}</span>
                </button>
            </li>
        `;
    }

    function hostListHTML() {
        const rows = hostsOf()
            .map((host) => {
                const selected = host === view.selected;
                const h = escapeHTML(host);
                if (view.pendingRemove === host) {
                    return `<li class="joorney-home-host is-confirm${selected ? ' is-selected' : ''}">${confirmHTML(host)}</li>`;
                }
                const active = `${countOn(host)}`;
                const count = isRegexOrigin(host)
                    ? t('optionsHome_patternActive', active)
                    : t('optionsHome_hostsActive', active);
                return `
                    <li class="joorney-home-host${selected ? ' is-selected' : ''}">
                        <button type="button" class="joorney-home-hostbtn" data-action="select-host" data-host="${h}" data-focus="host:${h}" aria-pressed="${selected}" title="${h}">
                            ${hostNameHTML(host)}
                            <span class="joorney-home-hostcount">${escapeHTML(count)}</span>
                            ${unanchoredChipHTML(host)}
                        </button>
                        ${hostButtonsHTML(host)}
                    </li>
                `;
            })
            .join('');
        return `<ul class="joorney-home-hostlist">${hasRunbot ? runbotRowHTML() : ''}${rows}</ul>`;
    }

    function runbotStatus(feature) {
        return runbotActive(feature) ? t('optionsHome_status_runbotOn') : t('optionsHome_status_deactivated');
    }

    // Only for a feature that does not run on every runbot address
    function runbotNote(feature) {
        const origins = feature.limitedOrigins ?? [];
        if (!origins.length) return t('optionsHome_runsNowhere');
        const hosts = origins.filter((o) => !isRegexOrigin(o)).map(shortHost);
        if (!hosts.length) return t('optionsHome_onlyRunbotBuilds');
        return hosts.length === origins.length ? t('optionsHome_onlyOn', hosts.join(', ')) : '';
    }

    function hostRowHTML(feature, host) {
        const deactivated = getFeatureState(view.settings, feature) === FEATURE_STATE.DEACTIVATED;
        const active = on(feature, host);
        // The switch alone carries the explanation: tooltip for the pointer, accessible name for screen readers
        const status = hostStatus(view.settings, feature, host);
        let note = '';
        if (!deactivated && excepted(feature, host)) {
            note = active ? t('optionsHome_noteOnHere') : t('optionsHome_noteOffHere');
        }
        return featureCardHTML(feature, {
            switchOn: deactivated ? undefined : active,
            switchLabel: `${featureName(feature)}: ${status}`,
            switchTitle: status,
            switchDisabled: !host,
            // Deactivated: no host to switch it on for, Activate takes the switch's place
            action: deactivated
                ? `<button type="button" class="joorney-link-btn" data-action="activate" data-feature="${escapeHTML(feature.id)}" aria-haspopup="menu" aria-expanded="false">${escapeHTML(t('optionsHome_activate'))}</button>`
                : '',
            note,
            muted: deactivated,
            classes: 'joorney-home-item',
        });
    }

    // Both buttons act on the features of the shown categories
    function headHTML(title, count, titleAttributes = '') {
        return `
            <div class="joorney-home-head">
                <div class="joorney-home-heading">
                    <h2 ${titleAttributes || 'class="joorney-home-title"'}>${escapeHTML(title)}</h2>
                    <p class="joorney-home-sub">${escapeHTML(count)}</p>
                </div>
                <div class="joorney-home-headbtns">
                    <button type="button" class="joorney-btn is-secondary" data-action="all-on" data-focus="all-on">${escapeHTML(t('optionsHome_allOn'))}</button>
                    <button type="button" class="joorney-btn is-secondary" data-action="all-off" data-focus="all-off">${escapeHTML(t('optionsHome_allOff'))}</button>
                </div>
            </div>
        `;
    }

    function runbotMainHTML() {
        const rows = limited
            .map((feature) => {
                const enabled = runbotActive(feature);
                const name = runbotName(feature);
                return featureCardHTML(feature, {
                    name,
                    switchOn: enabled,
                    switchLabel: `${name}: ${runbotStatus(feature)}`,
                    switchTitle: runbotStatus(feature),
                    note: runbotNote(feature),
                    muted: !enabled,
                    classes: 'joorney-home-item is-runbot',
                });
            })
            .join('');
        const hosts = runbotOrigins.filter((o) => !isRegexOrigin(o)).map(shortHost);
        const patterns = runbotOrigins
            .filter(isRegexOrigin)
            .map((o) => {
                const pattern = o.slice(regexSchemePrefix.length).replace(/^\^(https:\/\/)?|\$$/g, '');
                return ` <code class="joorney-mono" title="${escapeHTML(o)}">${escapeHTML(pattern)}</code>`;
            })
            .join('');
        return `
            ${headHTML(t('optionsHome_runbotName'), t('optionsHome_sectionCount', `${runbotCount()}`, `${limited.length}`))}
            ${rows}
            <p class="joorney-help joorney-home-rbnote">${escapeHTML(t('optionsHome_runbotHelp', hosts.join(', ')))}${patterns}</p>
        `;
    }

    function tabsHTML() {
        const tabs = categories.map((c) => ({ value: c, label: categoryName(c) }));
        return categoryTabsHTML([{ value: ALL, label: t('optionsHome_categoryAll') }, ...tabs], view.filter);
    }

    function visibleNormal() {
        return normal.filter((f) => view.filter === ALL || f.category === view.filter);
    }

    function groupHTML(title, note, rows) {
        return `
            <section class="joorney-group" aria-label="${escapeHTML(title)}">
                <h3 class="joorney-group-title">${escapeHTML(title)} <span>${escapeHTML(note)}</span></h3>
                ${rows}
            </section>
        `;
    }

    function selectedMainHTML() {
        const host = view.selected;
        const isDeactivated = (f) => getFeatureState(view.settings, f) === FEATURE_STATE.DEACTIVATED;
        const alive = normal.filter((f) => !isDeactivated(f));
        const countIn = (list) => list.filter((f) => host && on(f, host)).length;
        const groups = categories
            .map((category) => {
                const list = visibleNormal().filter((f) => f.category === category && !isDeactivated(f));
                if (!list.length) return '';
                const count = t('optionsHome_sectionCount', `${countIn(list)}`, `${list.length}`);
                return groupHTML(categoryName(category), count, list.map((f) => hostRowHTML(f, host)).join(''));
            })
            .join('');
        const off = visibleNormal().filter(isDeactivated);
        const offGroup = off.length
            ? groupHTML(
                  t('optionsHome_deactivatedTitle'),
                  t('optionsHome_deactivatedNote'),
                  off.map((f) => hostRowHTML(f, host)).join('')
              )
            : '';
        const title = `class="joorney-home-title${isRegexOrigin(host) ? ' joorney-mono' : ''}" title="${escapeHTML(host)}"`;
        return `
            ${headHTML(shortHost(host), t('optionsHome_sectionCount', `${countIn(alive)}`, `${alive.length}`), title)}
            ${tabsHTML()}
            ${groups}${offGroup}
        `;
    }

    function emptyPanelHTML() {
        return `
            <div class="joorney-panel is-first joorney-home-empty">
                <h2 class="joorney-panel-title">${escapeHTML(t('optionsHome_emptyTitle'))}</h2>
                <p class="joorney-help">${escapeHTML(t('optionsHome_emptyText'))}</p>
                ${addFormHTML('empty')}
            </div>
        `;
    }

    function simpleHTML() {
        const noHost = !hostsOf().length;
        if (noHost && !hasRunbot) return `${pageHeaderHTML()}${emptyPanelHTML()}`;
        let main;
        if (isRunbotSelected()) main = (noHost ? emptyPanelHTML() : '') + runbotMainHTML();
        else main = selectedMainHTML();
        return `
            <div class="joorney-home-layout">
                <aside class="joorney-home-side" aria-label="${escapeHTML(t('optionsHome_hosts'))}">
                    <div class="joorney-home-sidehead">
                        <h1>${escapeHTML(t('optionsHome_title'))}</h1>
                        ${viewSwitchHTML()}
                    </div>
                    ${hostListHTML()}
                    ${noHost ? '' : addFormHTML('side')}
                </aside>
                <div class="joorney-home-main">
                    ${main}
                </div>
            </div>
        `;
    }

    // Apart from the grid below it: the grid only has real hosts
    function runbotBlockHTML() {
        if (!hasRunbot) return '';
        const rows = limited
            .map((feature) => {
                const name = runbotName(feature);
                const id = escapeHTML(feature.id);
                return `
                    <li title="${escapeHTML((feature.limitedOrigins ?? []).join(', '))}">
                        ${iconHTML(feature.icon, { filled: true })}
                        <a class="joorney-mx-fname" href="${escapeHTML(featurePageURL(feature.id))}" data-focus="name:${id}">${escapeHTML(name)}</a>
                        ${switchHTML({
                            on: runbotActive(feature),
                            label: `${name}: ${runbotStatus(feature)}`,
                            title: runbotStatus(feature),
                            attributes: `data-action="runbot-switch" data-feature="${id}" data-focus="runbot:${id}"`,
                        })}
                    </li>
                `;
            })
            .join('');
        return `
            <section class="joorney-home-rbsection" data-role="runbot-block" aria-labelledby="joorney-home-rbtitle">
                <h2 id="joorney-home-rbtitle" class="joorney-panel-title">${escapeHTML(t('optionsHome_runbotName'))}</h2>
                <p class="joorney-help">${escapeHTML(t('optionsHome_runbotOnly'))}</p>
                <ul class="joorney-home-rblist">${rows}</ul>
            </section>
        `;
    }

    function colHeadHTML(feature) {
        const state = getFeatureState(view.settings, feature);
        const name = featureName(feature);
        const id = escapeHTML(feature.id);
        return `
            <th scope="col" class="${state === FEATURE_STATE.DEACTIVATED ? 'is-off' : ''}" data-col="${id}">
                ${iconHTML(feature.icon, { filled: true })}
                <a class="joorney-mx-fname" href="${escapeHTML(featurePageURL(feature.id))}" title="${escapeHTML(name)}" data-focus="name:${id}">${escapeHTML(name)}</a>
                <button type="button" class="joorney-mx-mode" data-action="mode-menu" data-feature="${id}" data-focus="mode-menu:${id}"
                    aria-haspopup="menu" aria-expanded="false"
                    aria-label="${escapeHTML(t('optionsHome_modeButton', name, stateLabel(state)))}">${escapeHTML(stateLabel(state))}</button>
            </th>
        `;
    }

    function cellHTML(feature, host) {
        const id = escapeHTML(feature.id);
        if (getFeatureState(view.settings, feature) === FEATURE_STATE.DEACTIVATED) {
            const label = escapeHTML(stateLabel(FEATURE_STATE.DEACTIVATED));
            return `<td class="is-off" data-col="${id}" title="${label}"><span aria-hidden="true">-</span><span class="joorney-visually-hidden">${label}</span></td>`;
        }
        const active = on(feature, host);
        const exception = excepted(feature, host);
        const label = t('optionsHome_cellLabel', featureName(feature), shortHost(host));
        const everywhere = getFeatureMode(view.settings, feature) !== FEATURE_STATE.LISTED;
        let hint = everywhere ? t('optionsHome_followsEverywhere') : t('optionsHome_followsListed');
        if (exception) hint = everywhere ? t('optionsHome_exceptionOff') : t('optionsHome_exceptionOn');
        const h = escapeHTML(host);
        return `
            <td data-col="${id}">
                <button type="button" class="joorney-mx-dotbtn${exception ? ' is-ex' : ''}" data-action="mx-cell" data-host="${h}" data-feature="${id}" data-focus="cell:${h}|${id}"
                    aria-pressed="${active}" aria-label="${escapeHTML(label)}" title="${escapeHTML(hint)}"${exception ? ` aria-description="${escapeHTML(hint)}"` : ''}></button>
            </td>
        `;
    }

    function matrixHTML() {
        const hosts = hostsOf();
        const shown = categories.flatMap((c) => visibleNormal().filter((f) => f.category === c));
        const rows = hosts
            .map((host) => {
                const h = escapeHTML(host);
                const head =
                    view.pendingRemove === host
                        ? confirmHTML(host)
                        : `
                            <div class="joorney-mx-hostcell">
                                <div class="joorney-mx-hostname">
                                    <button type="button" class="joorney-mx-host${isRegexOrigin(host) ? ' joorney-mono' : ''}" data-action="open-host" data-host="${h}" data-focus="open:${h}" title="${h}">${escapeHTML(shortHost(host))}</button>
                                    ${unanchoredChipHTML(host)}
                                </div>
                                ${hostButtonsHTML(host)}
                            </div>
                        `;
                return `<tr><th scope="row">${head}</th>${shown.map((f) => cellHTML(f, host)).join('')}</tr>`;
            })
            .join('');

        return `
            ${runbotBlockHTML()}
            ${pageHeaderHTML()}
            ${tabsHTML()}
            <div class="joorney-mx-box" tabindex="0" role="group" aria-label="${escapeHTML(t('optionsHome_matrixLabel'))}">
                <table class="joorney-mx" aria-label="${escapeHTML(t('optionsHome_matrixLabel'))}">
                    <thead>
                        <tr>
                            <th scope="col">${escapeHTML(t('optionsHome_hostCount', `${hosts.length}`, `${shown.length}`))}</th>
                            ${shown.map(colHeadHTML).join('')}
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
            <div class="joorney-mx-legend" aria-hidden="true">
                <span><i class="joorney-mx-sample is-on"></i>${escapeHTML(t('optionsHome_legendOn'))}</span>
                <span><i class="joorney-mx-sample"></i>${escapeHTML(t('optionsHome_legendOff'))}</span>
                <span><i class="joorney-mx-sample is-on is-ex"></i>${escapeHTML(t('optionsHome_legendException'))}</span>
            </div>
            ${addFormHTML('matrix')}
            <p class="joorney-help joorney-home-addhint">${escapeHTML(t('optionsHome_addHint'))}</p>
        `;
    }

    function viewSwitchHTML() {
        return `<button type="button" class="joorney-link-btn" data-action="toggle-view" data-focus="toggle-view">${escapeHTML(view.advanced ? t('optionsHome_viewSimple') : t('optionsHome_viewAdvanced'))}</button>`;
    }

    function pageHeaderHTML() {
        return `
            <div class="joorney-home-header">
                <div>
                    <h1 class="joorney-page-title">${escapeHTML(t('optionsHome_title'))}</h1>
                    ${view.advanced ? `<p class="joorney-page-subtitle">${escapeHTML(t('optionsHome_subtitleAdvanced'))}</p>` : ''}
                </div>
                ${viewSwitchHTML()}
            </div>
        `;
    }

    // Selector finding the same control again once its node is replaced
    function focusSelector(element) {
        const card = element.closest('.joorney-fcard');
        if (card) {
            let part = `[data-action="${element.dataset.action}"]`;
            if (!element.dataset.action) {
                part = element.matches('.joorney-fcard-name') ? '.joorney-fcard-name' : '.joorney-icon-btn';
            }
            return `.joorney-fcard[data-feature-id="${CSS.escape(card.dataset.featureId)}"] ${part}`;
        }
        if (element.dataset.category) return `[data-category="${CSS.escape(element.dataset.category)}"]`;
        return element.dataset.focus ? `[data-focus="${CSS.escape(element.dataset.focus)}"]` : undefined;
    }

    function render() {
        // Re-rendering replaces the nodes: keep the focus, the typed host and the matrix scroll position
        const active = document.activeElement;
        const focus = root.contains(active) ? focusSelector(active) : undefined;
        const caret = focus && active.selectionStart !== undefined ? active.selectionStart : undefined;
        const box = root.querySelector('.joorney-mx-box');
        const scroll = box ? { left: box.scrollLeft, top: box.scrollTop } : undefined;

        root.classList.toggle('is-wide', view.advanced);
        // The advanced view has its page header under the Runbot block: the title is about the hosts, Runbot is not one
        root.innerHTML = view.advanced ? matrixHTML() : simpleHTML();

        const newBox = root.querySelector('.joorney-mx-box');
        if (scroll && newBox) {
            newBox.scrollLeft = scroll.left;
            newBox.scrollTop = scroll.top;
        }
        if (focus) {
            const target =
                root.querySelector(focus) ??
                // Activated: the button is gone, its row's switch takes the focus
                root.querySelector(focus.replace('[data-action="activate"]', '[data-action="switch"]'));
            target?.focus({ preventScroll: true });
            if (caret !== undefined && target?.setSelectionRange) target.setSelectionRange(caret, caret);
        }
    }

    async function refresh() {
        view.settings = await readStateSettings(features, currentSettings);
        const hosts = hostsOf();
        if (!hosts.includes(view.selected) && !isRunbotSelected()) view.selected = firstSelection();
        if (view.pendingRemove && !hosts.includes(view.pendingRemove)) view.pendingRemove = undefined;
        if (root.isConnected) render();
    }
    //#endregion

    //#region Actions
    async function submitHost(input) {
        view.newHost = input.value;
        try {
            const key = await addHost(view.newHost);
            view.selected = key;
            view.newHost = '';
            view.error = '';
            // Before the refresh replaces the field: the Home tour step waits on it
            dispatchActionDone(input, 'add-host');
        } catch (ex) {
            if (!(ex instanceof OriginError)) throw ex;
            view.error = t(ex.messageKey);
        }
        await refresh();
    }

    const hostInput = (button) => button.closest('.joorney-home-add').querySelector('input');
    const activeFeatures = (list) => list.filter((f) => view.settings[`${f.id}Enabled`]);
    // The Runbot row acts on the global state of the limited features, the hosts on their lists
    const setHostOrRunbot = (host, value, list) => {
        if (host === RUNBOT_HOST) return setFeatureActive(limited, value);
        return host ? setHostFeatures(host, activeFeatures(list), value) : undefined;
    };

    const ACTIONS = {
        'toggle-view': async () => {
            view.advanced = !view.advanced;
            view.pendingRemove = undefined;
            await setAdvancedHostView(view.advanced);
            render();
        },
        'select-runbot': () => {
            view.selected = RUNBOT_HOST;
            render();
        },
        'select-host': (el) => {
            view.selected = el.dataset.host;
            render();
        },
        // The stored view preference stays: this is a look at one host
        'open-host': (el) => {
            view.selected = el.dataset.host;
            view.advanced = false;
            view.pendingRemove = undefined;
            render();
            root.querySelector(`[data-focus="host:${CSS.escape(el.dataset.host)}"]`)?.focus();
        },
        'remove-ask': (el) => {
            view.pendingRemove = el.dataset.host;
            render();
            root.querySelector('[data-focus="remove-cancel"]')?.focus();
        },
        'remove-cancel': (el) => {
            view.pendingRemove = undefined;
            render();
            root.querySelector(`[data-focus="remove:${CSS.escape(el.dataset.host)}"]`)?.focus();
        },
        'remove-yes': async (el) => {
            view.pendingRemove = undefined;
            await removeHost(el.dataset.host);
            await refresh();
        },
        add: (el) => submitHost(hostInput(el)),
        'anchor-regex': (el) => {
            const input = hostInput(el);
            input.value = anchorRegexOrigin(input.value);
            view.newHost = input.value;
            el.closest('[data-role="regex-hint"]').hidden = true;
            input.focus();
        },
        'anchor-host': async (el) => {
            try {
                const key = await renameHost(el.dataset.host, anchorRegexOrigin(el.dataset.host));
                if (key && view.selected === el.dataset.host) view.selected = key;
                view.error = '';
            } catch (ex) {
                if (!(ex instanceof OriginError)) throw ex;
                view.error = t(ex.messageKey);
            }
            await refresh();
        },
        category: (el) => {
            view.filter = el.dataset.category;
            render();
        },
        'all-on': () => setHostOrRunbot(view.selected, true, visibleNormal()),
        'all-off': () => setHostOrRunbot(view.selected, false, visibleNormal()),
        // The chosen default decides whether it runs on the selected host
        activate: (el) =>
            openModeMenu({ trigger: el, feature: byID(el.dataset.feature), settings: view.settings, activating: true }),
        'runbot-switch': (el) => setFeatureActive(byID(el.dataset.feature), el.getAttribute('aria-checked') !== 'true'),
        'mx-cell': (el) => {
            const feature = byID(el.dataset.feature);
            return setHostFeature(el.dataset.host, feature, !on(feature, el.dataset.host));
        },
        'mode-menu': (el) => openModeMenu({ trigger: el, feature: byID(el.dataset.feature), settings: view.settings }),
    };

    const onClick = (event) => {
        const el = event.target.closest('[data-action]');
        // Card actions (switch, info) belong to bindFeatureCards, Activate stands in for the switch
        if (!el || (el.closest('.joorney-fcard') && el.dataset.action !== 'activate') || !ACTIONS[el.dataset.action]) {
            return;
        }
        ACTIONS[el.dataset.action](el);
    };
    const onKeyDown = (event) => {
        if (event.key === 'Enter' && event.target.dataset?.role === 'new-host') {
            event.preventDefault();
            submitHost(event.target);
        }
    };
    const onInput = (event) => {
        if (event.target.dataset?.role !== 'new-host') return;
        view.newHost = event.target.value;
        const hint = event.target.closest('.joorney-home-add')?.querySelector('[data-role="regex-hint"]');
        if (hint) hint.hidden = !isUnanchoredRegexOrigin(view.newHost);
        if (view.error) {
            view.error = '';
            for (const message of root.querySelectorAll('.joorney-home-error')) message.remove();
        }
    };

    // Column highlight: the row one is plain CSS (:hover), a column spans many rows
    let hoverCol;
    const onOver = (event) => {
        const col = event.target.closest('[data-col]')?.dataset.col;
        if (col === hoverCol) return;
        hoverCol = col;
        for (const e of root.querySelectorAll('.is-hc')) e.classList.remove('is-hc');
        if (col) for (const e of root.querySelectorAll(`[data-col="${CSS.escape(col)}"]`)) e.classList.add('is-hc');
    };
    const onLeave = () => onOver({ target: root });

    const showInfo = (id) => openInfoModal(byID(id), view.settings);
    //#endregion

    // Another page was loaded meanwhile (readStateSettings, isAdvancedHostView)
    if (!root.isConnected) return;
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKeyDown);
    root.addEventListener('input', onInput);
    root.addEventListener('mouseover', onOver);
    root.addEventListener('mouseleave', onLeave);
    bindFeatureCards(root, {
        onInfo: showInfo,
        onSwitch: (id, value) => {
            const feature = byID(id);
            return feature.limited ? setFeatureActive(feature, value) : setHostFeature(view.selected, feature, value);
        },
    });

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
    id: 'page-home',
    tour: 'tour_hostControls',
    labelKey: 'options_menu_home',
    path: './pages/home/index.html',
    loader: loadPage,
    default: true,
};
