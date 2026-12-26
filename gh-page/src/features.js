import { defaultEnabledFeatures, loadFeaturesConfiguration } from '../../configuration.js';
import { CATEGORY_ORDER, formatSupportedVersions } from '../../options/src/ui/feature_card.js';
import { escapeHTML } from '../../src/html_generator.js';
import { includeVersion } from '../../src/utils/authorize.js';
import { t } from '../../src/utils/i18n.js';
import { sanitizeVersion } from '../../src/utils/version.js';
import { availableOdooVersions } from '../../store/odoo.json';

export const RUNBOT_CATEGORY = 'runbot';
export const CATEGORIES = [...CATEGORY_ORDER, RUNBOT_CATEGORY];

export const ODOO_VERSIONS = availableOdooVersions.map(sanitizeVersion);
const OLDEST_VERSION = ODOO_VERSIONS[0];

// A feature may support an Odoo that Joorney no longer does: the site never promises it ('16+' is shown as '17.0+')
function fromOldestVersion(range) {
    const [, from, rest] = `${range}`.match(/^([\d.]+)(.*)$/);
    return Number.parseFloat(from) < Number.parseFloat(OLDEST_VERSION) ? `${OLDEST_VERSION}${rest}` : range;
}

export async function loadSiteFeatures() {
    const features = await loadFeaturesConfiguration();
    return features
        .map((feature) => ({ ...feature, supported_version: feature.supported_version?.map(fromOldestVersion) }))
        .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
}

export function isOnByDefault(feature) {
    return defaultEnabledFeatures.includes(feature.id);
}

export function worksOn(feature, version) {
    return includeVersion(feature.supported_version ?? [], version, true);
}

export function versionsLabel(feature) {
    return t('optionsUi_versionChip', formatSupportedVersions(feature).join(', '));
}

export function featureURL(id) {
    return `./feature.html#${encodeURIComponent(id)}`;
}

export function onByDefaultHTML(feature) {
    if (!isOnByDefault(feature)) return '';
    return `<span class="joorney-state-badge is-active">${escapeHTML(t('optionsUi_state_everywhere'))}</span>`;
}

// Only when it tells something: most features work on every version of the site
export function versionLimitHTML(feature) {
    if (feature.limited || ODOO_VERSIONS.every((version) => worksOn(feature, version))) return '';
    return `<span class="joorney-chip is-version">${escapeHTML(versionsLabel(feature))}</span>`;
}
