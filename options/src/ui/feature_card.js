import { escapeHTML } from '../../../src/html_generator.js';
import { SUPPORTED_VERSION } from '../../../src/utils/constant.js';
import { categoryName, featureDescription, featureName, t } from '../../../src/utils/i18n.js';
import { iconHTML } from '../../../src/utils/icons.js';
import { FEATURE_STATE, getFeatureState, getListingHosts, isListed } from './state.js';

/**
 * Row of a feature (icon, name, description, optional note, then its controls) and the shared labels of the feature
 * states.
 */

export const FEATURE_PAGE_ID = 'page-feature';

// Category order of every page listing features (Home, Features); categories not listed follow in their own order
export const CATEGORY_ORDER = ['productivity', 'technical', 'ui'];
const CARD_SELECTOR = '.joorney-fcard[data-feature-id]';

const STATE_LABELS = {
    [FEATURE_STATE.EVERYWHERE]: {
        labelKey: 'optionsUi_state_everywhere',
        helpKey: 'optionsUi_state_everywhereHelp',
    },
    [FEATURE_STATE.LISTED]: {
        labelKey: 'optionsUi_state_listed',
        helpKey: 'optionsUi_state_listedHelp',
    },
    [FEATURE_STATE.DEACTIVATED]: {
        labelKey: 'optionsUi_state_deactivated',
        helpKey: 'optionsUi_state_deactivatedHelp',
    },
};

//#region Labels
export function featurePageURL(id) {
    return `?page=${FEATURE_PAGE_ID}&feature=${encodeURIComponent(id)}`;
}

export function stateLabel(state, { limited = false } = {}) {
    if (limited && state !== FEATURE_STATE.DEACTIVATED) return t('optionsUi_state_limited');
    const key = STATE_LABELS[state]?.labelKey;
    return key ? t(key) : state;
}

export function stateHelp(state) {
    const key = STATE_LABELS[state]?.helpKey;
    return key ? t(key) : '';
}

// Why a feature is on or off on a host: the switch tooltip and accessible name, on Home and in the toolbar popup
export function hostStatus(settings, feature, host) {
    const state = getFeatureState(settings, feature);
    if (state === FEATURE_STATE.DEACTIVATED) return t('optionsHome_status_deactivated');
    // A regex entry matching the host counts as listing it, even if the host's own entry does not
    const listing = getListingHosts(settings, host, feature.id).length > 0;
    const byPattern = listing && !isListed(settings, host, feature.id);
    if (state === FEATURE_STATE.EVERYWHERE) {
        if (byPattern) return t('optionsHome_status_patternOff');
        return listing ? t('optionsHome_status_everywhereOff') : t('optionsHome_status_everywhereOn');
    }
    if (byPattern) return t('optionsHome_status_patternOn');
    return listing ? t('optionsHome_status_listedOn') : t('optionsHome_status_listedOff');
}

function formatVersion(version) {
    return /^\d+$/.test(version) ? `${version}.0` : version;
}

// The oldest and the last versions shown are ones Joorney supports: '16+' reads '17.0 and later' once 16.0 is dropped
export function formatSupportedVersions(feature) {
    const versions = feature.supported_version ?? [];
    const oldest = SUPPORTED_VERSION[0];
    const fromOldest = (version) => (Number.parseFloat(version) < Number.parseFloat(oldest) ? oldest : version);
    return versions.map((raw) => {
        const version = `${raw}`.trim();
        if (version.endsWith('+')) return t('optionsUi_versionFrom', fromOldest(formatVersion(version.slice(0, -1))));
        if (version.endsWith('-')) return t('optionsUi_versionBefore', formatVersion(version.slice(0, -1)));
        if (version.includes(':')) {
            const [from, end] = version.split(':').map(formatVersion);
            // The end is excluded
            const last = SUPPORTED_VERSION.findLast((v) => Number.parseFloat(v) < Number.parseFloat(end));
            if (!last) return t('optionsUi_versionBefore', end);
            return t('optionsUi_versionRange', fromOldest(from), last);
        }
        return formatVersion(version);
    });
}

export function versionsLabel(feature) {
    if (!feature.supported_version?.length) return t('optionsUi_versionAll');
    return t('optionsUi_versionChip', formatSupportedVersions(feature).join(', '));
}

// 'Productivity. Odoo 17.0 and later.', the states a feature can be in read the same way after it
export function featureFacts(feature) {
    const facts = [];
    if (feature.category) facts.push(categoryName(feature.category));
    facts.push(versionsLabel(feature));
    return facts.map((fact) => `${fact}.`).join(' ');
}
//#endregion

//#region Row
export function hasFeatureSettings(feature) {
    return Boolean(feature.customization?.option) || feature.id === 'ambient';
}

export function switchHTML({ on, label, title = '', disabled = false, attributes = '' }) {
    return `<button type="button" role="switch" class="joorney-switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${escapeHTML(label)}"${title ? ` title="${escapeHTML(title)}"` : ''}${disabled ? ' disabled' : ''}${attributes ? ` ${attributes}` : ''}></button>`;
}

// Text button showing the default of a feature, it opens the mode menu (mode_menu.js)
export function modeButtonHTML(feature, state) {
    const label = t('optionsHome_modeButton', featureName(feature), stateLabel(state));
    return `<button type="button" class="joorney-mode-btn is-${state}" data-action="mode" aria-haspopup="menu" aria-expanded="false" aria-label="${escapeHTML(label)}">${escapeHTML(stateLabel(state))}${iconHTML('expand_more')}</button>`;
}

export function categoryTabsHTML(categories, current) {
    const tabs = categories.map(
        ({ value, label }) =>
            `<button type="button" data-action="category" data-category="${escapeHTML(value)}" aria-pressed="${value === current}">${escapeHTML(label)}</button>`
    );
    return `<div class="joorney-tabs" role="group" aria-label="${escapeHTML(t('optionsHome_categories'))}">${tabs.join('')}</div>`;
}

/**
 * @param {object} feature
 * @param {object} [opts]
 * @param {boolean} [opts.switchOn] draws a switch, with switchLabel, switchTitle and switchDisabled
 * @param {string} [opts.action] markup in place of the switch
 * @param {string} [opts.aside] markup before the switch
 * @param {string} [opts.note] one line under the description
 * @param {string} [opts.name] in place of the feature's own
 * @param {boolean} [opts.muted]
 * @param {boolean} [opts.info] link to its settings, or button opening the info window
 * @param {string} [opts.href] of the name, '' for a plain name
 * @param {string} [opts.classes]
 */
export function featureCardHTML(feature, opts = {}) {
    const {
        switchOn,
        switchLabel,
        switchTitle = '',
        switchDisabled = false,
        action = '',
        aside = '',
        note = '',
        muted = false,
        info = true,
        href = featurePageURL(feature.id),
        classes = '',
        name = featureName(feature),
    } = opts;
    const id = escapeHTML(feature.id);
    const nameID = `joorney-fcard-name-${id}`;
    const cardClasses = ['joorney-fcard', muted ? 'is-muted' : '', classes].filter(Boolean).join(' ');

    const nameHTML = href
        ? `<a id="${nameID}" class="joorney-fcard-name" href="${escapeHTML(href)}">${escapeHTML(name)}</a>`
        : `<span id="${nameID}" class="joorney-fcard-name">${escapeHTML(name)}</span>`;

    const switchPart =
        typeof switchOn === 'boolean'
            ? switchHTML({
                  on: switchOn,
                  label: switchLabel ?? t('optionsUi_switchOnHere', name),
                  title: switchTitle,
                  disabled: switchDisabled,
                  attributes: 'data-action="switch"',
              })
            : action;
    let infoPart = '';
    if (info && hasFeatureSettings(feature)) {
        const label = escapeHTML(t('optionsUi_featureSettings', name));
        infoPart = `<a class="joorney-icon-btn is-small" href="${escapeHTML(featurePageURL(feature.id))}" aria-label="${label}" title="${label}">${iconHTML('settings')}</a>`;
    } else if (info) {
        const label = escapeHTML(t('optionsUi_aboutFeature', name));
        infoPart = `<button type="button" class="joorney-icon-btn is-small" data-action="info" aria-label="${label}" title="${label}">${iconHTML('info')}</button>`;
    }

    return `
        <div class="${cardClasses}" data-feature-id="${id}" role="group" aria-labelledby="${nameID}">
            <span class="joorney-fcard-icon">${iconHTML(feature.icon, { filled: true })}</span>
            <div class="joorney-fcard-body">
                ${nameHTML}
                <p class="joorney-fcard-desc">${escapeHTML(featureDescription(feature))}</p>
                ${note ? `<p class="joorney-fcard-note">${escapeHTML(note)}</p>` : ''}
            </div>
            <div class="joorney-fcard-side">${infoPart}${aside}${switchPart}</div>
        </div>
    `.trim();
}

export function getFeatureCard(container, id) {
    return container.querySelector(`.joorney-fcard[data-feature-id="${CSS.escape(id)}"]`);
}

export function setCardSwitch(card, on) {
    card.querySelector('[data-action="switch"]')?.setAttribute('aria-checked', on ? 'true' : 'false');
}

export function bindFeatureCards(container, { onInfo, onSwitch } = {}) {
    const cardOf = (event) => {
        const card = event.target.closest(CARD_SELECTOR);
        return card && container.contains(card) ? card : null;
    };

    const onClick = async (event) => {
        const card = cardOf(event);
        if (!card) return;
        const action = event.target.closest('[data-action]')?.dataset.action;
        if (action === 'info') {
            event.preventDefault();
            onInfo?.(card.dataset.featureId, card, event);
            return;
        }
        if (action === 'switch') {
            event.preventDefault();
            const button = event.target.closest('[data-action="switch"]');
            const next = button.getAttribute('aria-checked') !== 'true';
            button.setAttribute('aria-checked', next ? 'true' : 'false');
            try {
                const result = await onSwitch?.(card.dataset.featureId, next, card, event);
                if (result === false) button.setAttribute('aria-checked', next ? 'false' : 'true');
            } catch (ex) {
                button.setAttribute('aria-checked', next ? 'false' : 'true');
                throw ex;
            }
        }
    };

    container.addEventListener('click', onClick);
    return () => container.removeEventListener('click', onClick);
}
//#endregion
