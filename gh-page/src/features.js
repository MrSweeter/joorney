import { defaultEnabledFeatures, loadFeaturesConfiguration } from '../../configuration.js';
import { CATEGORY_ORDER, versionsLabel } from '../../options/src/ui/feature_card.js';
import { includeVersion } from '../../src/utils/authorize.js';
import { setSupportedVersion } from '../../src/utils/constant.js';
import { featureName, t } from '../../src/utils/i18n.js';
import { sanitizeVersion } from '../../src/utils/version.js';
import { availableOdooVersions } from '../../store/odoo.json';

export const RUNBOT_CATEGORY = 'runbot';
export const CATEGORIES = [...CATEGORY_ORDER, RUNBOT_CATEGORY];

export const ODOO_VERSIONS = availableOdooVersions.map(sanitizeVersion);
// The versions a feature shows are cut to the supported ones, as in the extension
setSupportedVersion(ODOO_VERSIONS);

export async function loadSiteFeatures() {
    const features = await loadFeaturesConfiguration();
    return features.toSorted((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
}

export function isOnByDefault(feature) {
    return defaultEnabledFeatures.includes(feature.id);
}

export function worksOn(feature, version) {
    return includeVersion(feature.supported_version ?? [], version, true);
}

// The '[Runbot]' prefix is redundant on the site: a heading or the line under the name already says it
export function shownName(feature) {
    return featureName(feature).replace(/^\[Runbot\]\s*/, '');
}

export function featureURL(id) {
    return `./feature.html#${encodeURIComponent(id)}`;
}

// One fact per line. The versions only when they tell something: most features work on every version of the site
export function siteNote(feature) {
    const limit = !feature.limited && !ODOO_VERSIONS.every((version) => worksOn(feature, version));
    return [isOnByDefault(feature) && t('site_onFromStart'), limit && versionsLabel(feature)]
        .filter(Boolean)
        .join('\n');
}
