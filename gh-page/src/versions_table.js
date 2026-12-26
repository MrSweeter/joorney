import { escapeHTML } from '../../src/html_generator.js';
import { featureName, t } from '../../src/utils/i18n.js';
import { iconHTML } from '../../src/utils/icons.js';
import { featureURL, ODOO_VERSIONS, worksOn } from './features.js';

const stableClass = (version) => (version.endsWith('.0') ? ' is-stable' : '');

function cellHTML(feature, version) {
    const works = worksOn(feature, version);
    const text = works ? t('site_versions_yes') : t('site_versions_no');
    return `<td class="${works ? 'is-supported' : 'joorney-versions-unsupported'}${stableClass(version)}">${works ? iconHTML('check') : '<span aria-hidden="true">-</span>'}<span class="joorney-visually-hidden">${escapeHTML(text)}</span></td>`;
}

// The Runbot features do not depend on an Odoo version
export function renderVersionsTable(features) {
    const head = ODOO_VERSIONS.map(
        (version) =>
            `<th scope="col" class="${stableClass(version).trim()}"><div class="joorney-versions-label"><span>${version}</span></div></th>`
    );
    const rows = features
        .filter((feature) => !feature.limited)
        .map(
            (feature) => `
                <tr>
                    <th scope="row" class="joorney-versions-feature">
                        <div class="joorney-versions-fcell">
                            <span class="joorney-versions-ficon">${iconHTML(feature.icon, { filled: true })}</span>
                            <a href="${escapeHTML(featureURL(feature.id))}">${escapeHTML(featureName(feature))}</a>
                        </div>
                    </th>
                    ${ODOO_VERSIONS.map((version) => cellHTML(feature, version)).join('')}
                </tr>
            `
        );
    document.getElementById('site-versions').innerHTML = `
        <thead><tr><th scope="col" class="joorney-versions-feature">${escapeHTML(t('site_versions_feature'))}</th>${head.join('')}</tr></thead>
        <tbody>${rows.join('')}</tbody>
    `;
}
