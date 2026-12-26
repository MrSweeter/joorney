import { featureCardHTML } from '../../options/src/ui/feature_card.js';
import { escapeHTML } from '../../src/html_generator.js';
import { categoryName, featureDescription, featureName, t } from '../../src/utils/i18n.js';
import { iconHTML } from '../../src/utils/icons.js';
import { CATEGORIES, featureURL, onByDefaultHTML, RUNBOT_CATEGORY, versionLimitHTML } from './features.js';

const ALL = 'all';
const filter = { query: '', category: ALL };

// 'theme' finds 'Thème'
function plain(text) {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '');
}

export function categoryLabel(category) {
    return category === RUNBOT_CATEGORY ? 'Runbot' : categoryName(category);
}

export function siteCardHTML(feature) {
    return featureCardHTML(feature, {
        href: featureURL(feature.id),
        category: false,
        details: false,
        info: false,
        chips: `${onByDefaultHTML(feature)}${versionLimitHTML(feature)}`,
    });
}

// The card of the options unfolds with the keyboard, the site's one is a link: one stop is enough
export function bindSiteCards(container) {
    for (const card of container.querySelectorAll('.joorney-fcard')) card.removeAttribute('tabindex');
}

export function renderFeatureList(features) {
    const search = document.getElementById('site-search');
    search.oninput = () => {
        filter.query = search.value;
        renderCards(features);
    };
    document.getElementById('site-categories').onclick = (event) => {
        const pill = event.target.closest('[data-category]');
        if (!pill) return;
        filter.category = pill.dataset.category;
        renderPills();
        renderCards(features);
        document.querySelector(`#site-categories [data-category="${filter.category}"]`).focus();
    };
    renderPills();
    renderCards(features);
    renderPhoneList(features);
}

function renderPills() {
    document.getElementById('site-categories').innerHTML = [ALL, ...CATEGORIES]
        .map((category) => {
            const label = category === ALL ? t('site_all') : categoryLabel(category);
            return `<button type="button" class="joorney-pill" data-category="${category}" aria-pressed="${category === filter.category}">${escapeHTML(label)}</button>`;
        })
        .join('');
}

function renderCards(features) {
    const root = document.getElementById('site-features');
    const query = plain(filter.query.trim());
    const found = features.filter(
        (feature) =>
            (filter.category === ALL || feature.category === filter.category) &&
            plain(`${featureName(feature)} ${featureDescription(feature)}`).includes(query)
    );
    if (!found.length) {
        root.innerHTML = `
            <div class="joorney-empty site-none">
                <p>${escapeHTML(t('site_features_none'))}</p>
                <button type="button" class="joorney-link-btn">${escapeHTML(t('site_features_showAll'))}</button>
            </div>
        `;
        root.querySelector('button').onclick = () => {
            Object.assign(filter, { query: '', category: ALL });
            document.getElementById('site-search').value = '';
            renderPills();
            renderCards(features);
            document.getElementById('site-search').focus();
        };
        return;
    }
    root.innerHTML = CATEGORIES.map((category) => {
        const list = found.filter((feature) => feature.category === category);
        if (!list.length) return '';
        const note = category === RUNBOT_CATEGORY ? `<span>${escapeHTML(t('site_features_runbot'))}</span>` : '';
        return `
            <h3 class="site-group">${escapeHTML(categoryLabel(category))}${note}</h3>
            <div class="site-cards">${list.map(siteCardHTML).join('')}</div>
        `;
    }).join('');
    bindSiteCards(root);
}

function renderPhoneList(features) {
    const root = document.getElementById('site-features-phone');
    const open = new Set([...root.querySelectorAll('details[open]')].map((fold) => fold.dataset.category));
    root.innerHTML = CATEGORIES.map((category) => {
        const list = features.filter((feature) => feature.category === category);
        const items = list.map(
            (feature) => `
                <li>
                    <a href="${escapeHTML(featureURL(feature.id))}">
                        <span class="joorney-icon-box">${iconHTML(feature.icon, { filled: true })}</span>
                        <span><strong>${escapeHTML(featureName(feature))}</strong><span>${escapeHTML(featureDescription(feature))}</span></span>
                    </a>
                </li>
            `
        );
        return `
            <details class="site-fold" data-category="${category}"${open.has(category) ? ' open' : ''}>
                <summary><span>${escapeHTML(categoryLabel(category))}</span><small>${list.length}</small>${iconHTML('expand_more')}</summary>
                <ul>${items.join('')}</ul>
            </details>
        `;
    }).join('');
}
