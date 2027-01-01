import { baseSettings } from '../../../configuration.js';
import { escapeHTML, stringToHTML } from '../../../src/html_generator.js';
import { includeVersion } from '../../../src/utils/authorize.js';
import { StorageSync } from '../../../src/utils/browser.js';
import { SUPPORTED_DEV_VERSION, SUPPORTED_VERSION } from '../../../src/utils/constant.js';
import { featureName, t } from '../../../src/utils/i18n.js';
import { iconHTML } from '../../../src/utils/icons.js';
import { featurePageURL } from '../../src/ui/feature_card.js';
import { enqueue } from '../../src/ui/state.js';

export async function loadPage(features, currentSettings) {
    const matrixFeatures = features.filter((f) => !f.limited);
    renderMatrix(matrixFeatures);
    paintMatrix(matrixFeatures, currentSettings.supportedVersions);

    const table = document.querySelector('.joorney-versions-matrix');
    bindColumnHover(table);
    for (const toggle of table.querySelectorAll('[role="switch"]')) {
        bindVersionSwitch(toggle, 'supportedVersions', (versions) => paintMatrix(matrixFeatures, versions));
    }

    loadDevVersions(currentSettings.supportedDevVersions);
}

// Development versions only exist in developer mode (the list is empty otherwise)
function loadDevVersions(selected) {
    document.getElementById('joorney-odoo-dev-group').hidden = SUPPORTED_DEV_VERSION.length === 0;
    const container = document.getElementById('joorney-odoo-dev-versions');
    container.replaceChildren();
    for (const version of SUPPORTED_DEV_VERSION) {
        const row = stringToHTML(`
            <div class="joorney-opt" title="${escapeHTML(versionTitle(version))}">
                ${iconHTML('code_blocks')}
                <span class="joorney-opt-label">${escapeHTML(versionLabel(version))}</span>
                ${versionSwitchHTML(version)}
            </div>
        `);
        const toggle = row.querySelector('[role="switch"]');
        toggle.setAttribute('aria-checked', selected.includes(version));
        bindVersionSwitch(toggle, 'supportedDevVersions');
        container.appendChild(row);
    }
}

function versionSwitchHTML(version) {
    return `<button type="button" role="switch" class="joorney-switch" id="joorney_${sanitizeVersionID(version)}_version" data-version="${escapeHTML(version)}" aria-checked="false" aria-label="${escapeHTML(`Odoo ${versionLabel(version)}`)}"></button>`;
}

function bindVersionSwitch(toggle, storage, onChange) {
    const version = toggle.dataset.version;
    toggle.onclick = async () => {
        const checked = toggle.getAttribute('aria-checked') !== 'true';
        toggle.setAttribute('aria-checked', checked);
        // Queued: two quick switches would both read the same list and the second write would drop the first
        await enqueue(async () => {
            // Read fresh: another tab or page may have changed the list since load
            const settings = await StorageSync.get(baseSettings);
            let list = new Set(settings[storage]);
            checked ? list.add(version) : list.delete(version);
            list = Array.from(list);
            await StorageSync.set({ [storage]: list });
            onChange?.(list);
        });
    };
}

// Rendered once: a switch keeps the focus, paintMatrix only updates what the selection changes
function renderMatrix(features) {
    const head = document.getElementById('joorney-feature-versions-head');
    head.replaceChildren(
        stringToHTML(`
            <tr>
                <th class="joorney-versions-feature" scope="col">${escapeHTML(t('optionsVersions_switchColumn'))}</th>
                ${SUPPORTED_VERSION.map(
                    (v) =>
                        `<th scope="col" data-col="${escapeHTML(v)}" title="${escapeHTML(versionTitle(v))}" class="${stableClass(v)}"><span>${escapeHTML(v)}</span>${versionSwitchHTML(v)}</th>`
                ).join('')}
            </tr>
        `)
    );

    const body = document.getElementById('joorney-feature-versions-body');
    body.replaceChildren();
    for (const feature of features) {
        const cells = SUPPORTED_VERSION.map((v) => {
            const supported = includeVersion(feature.supported_version, v, true);
            return `<td class="${supported ? '' : 'joorney-versions-unsupported'} ${stableClass(v)}" data-col="${escapeHTML(v)}">${iconHTML(supported ? 'check' : 'remove')}<span class="joorney-visually-hidden"></span></td>`;
        });
        body.appendChild(
            stringToHTML(`
                <tr>
                    <th class="joorney-versions-feature" scope="row">
                        <div class="joorney-versions-fcell">
                            <span class="joorney-versions-ficon">${iconHTML(feature.icon, { filled: true })}</span>
                            <a href="${escapeHTML(featurePageURL(feature.id))}">${escapeHTML(featureName(feature))}</a>
                        </div>
                    </th>
                    ${cells.join('')}
                </tr>
            `)
        );
    }
}

function paintMatrix(features, supportedVersions) {
    const table = document.querySelector('.joorney-versions-matrix');
    for (const version of SUPPORTED_VERSION) {
        const selected = includeVersion(supportedVersions, version);
        const column = `[data-col="${CSS.escape(version)}"]`;
        for (const cell of table.querySelectorAll(column)) cell.classList.toggle('is-off', !selected);
        table.querySelector(`thead ${column} [role="switch"]`).setAttribute('aria-checked', selected);

        for (const [index, cell] of table.querySelectorAll(`tbody ${column}`).entries()) {
            const supported = includeVersion(features[index].supported_version, version, true);
            let text = t('optionsVersions_unsupported');
            if (supported) text = selected ? t('optionsVersions_supported') : t('optionsVersions_supportedOff');
            cell.querySelector('.joorney-visually-hidden').textContent = text;
        }
    }
}

// Column highlight: the row one is plain CSS (:hover), a column spans many rows (same as the home matrix).
// Bound once on the table: a version change re-renders its head and body, not the table itself.
function bindColumnHover(table) {
    let hoverCol;
    const onOver = (event) => {
        const col = event.target.closest('[data-col]')?.dataset.col;
        if (col === hoverCol) return;
        hoverCol = col;
        for (const e of table.querySelectorAll('.is-hc')) e.classList.remove('is-hc');
        if (col) for (const e of table.querySelectorAll(`[data-col="${CSS.escape(col)}"]`)) e.classList.add('is-hc');
    };
    table.addEventListener('mouseover', onOver);
    table.addEventListener('mouseleave', () => onOver({ target: table }));
}

// Stored versions carry no "saas-" prefix: only x.0 versions are stable, the others are intermediate (saas)
function isIntermediate(version) {
    return !version.endsWith('.0');
}

function stableClass(version) {
    return isIntermediate(version) ? '' : 'is-stable';
}

function versionTitle(version) {
    return t('optionsVersions_versionTitle', versionLabel(version));
}

function versionLabel(version) {
    return isIntermediate(version) ? `saas-${version}` : version;
}

// Used in id attributes: the versions come from the remote store/odoo.json, keep only id-safe characters
function sanitizeVersionID(version) {
    return `${version}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

// Options menu entry, see options/menu.js
export const PAGE = {
    id: 'page-version',
    tour: 'tour_versions',
    labelKey: 'options_menu_versions',
    path: './pages/version/index.html',
    loader: loadPage,
};
