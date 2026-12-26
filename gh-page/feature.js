// First: the modules of the extension read 'chrome' when they load
import './src/chrome_stub.js';
import { featureChipsHTML, hasFeatureSettings } from '../options/src/ui/feature_card.js';
import { escapeHTML } from '../src/html_generator.js';
import { featureDescription, featureDetails, featureName, t } from '../src/utils/i18n.js';
import { iconHTML } from '../src/utils/icons.js';
import { bindSiteCards, siteCardHTML } from './src/feature_list.js';
import {
    featureURL,
    loadSiteFeatures,
    ODOO_VERSIONS,
    onByDefaultHTML,
    versionsLabel,
    worksOn,
} from './src/features.js';
import { startPage } from './src/page.js';

// Links of older release notes
const RENAMED = { awesomeLoading: 'awesomeLoadingSmall' };
const REMOVED = ['saveKnowledge', 'awesomeLoadingLarge'];

const SETTINGS_HELP = {
    ambient: { helpKey: 'optionsFeature_settingsHelpAmbient' },
    awesomeLoadingSmall: { helpKey: 'optionsFeature_settingsHelpAwesomeLoading' },
    contextOdooMenus: { helpKey: 'optionsFeature_settingsHelpContextOdooMenus' },
    pinMessage: { helpKey: 'optionsFeature_settingsHelpPinMessage' },
    themeSwitch: { helpKey: 'optionsFeature_settingsHelpThemeSwitch' },
    unfocusApp: { helpKey: 'optionsFeature_settingsHelpUnfocusApp' },
};
const RELATED_COUNT = 3;

let features = [];

async function start() {
    features = await loadSiteFeatures();
    await startPage(features.length, render);
    window.addEventListener('hashchange', () => {
        render();
        window.scrollTo({ top: 0, behavior: 'instant' });
    });
    document.addEventListener('keydown', (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        // The arrows move inside a video
        if (event.target instanceof HTMLMediaElement) return;
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        const index = features.findIndex((feature) => feature.id === askedID());
        if (step && index >= 0) location.hash = neighbour(index, step).id;
    });
}

function askedID() {
    const id = decodeURIComponent(location.hash.slice(1));
    return RENAMED[id] ?? (id || features[0].id);
}

function neighbour(index, step) {
    return features[(index + step + features.length) % features.length];
}

function render() {
    const id = askedID();
    const index = features.findIndex((feature) => feature.id === id);
    const isRemoved = index < 0 && REMOVED.includes(id);
    const feature = features[isRemoved ? -1 : Math.max(0, index)];
    const name = isRemoved ? t(`feature_${id}_name`) : featureName(feature);

    document.title = `${name} - Joorney`;
    document.getElementById('site-feature-crumb').textContent = name;
    document.querySelector('.site-feature-orbit').hidden = isRemoved;
    const root = document.getElementById('site-feature');
    if (isRemoved) {
        root.innerHTML = removedHTML(name);
        return;
    }
    const at = features.indexOf(feature);
    const [previous, next] = [neighbour(at, -1), neighbour(at, 1)];
    document.getElementById('site-feature-around').innerHTML = `
        ${neighbourHTML(previous, t('site_feature_previous'), -1)}
        <span class="site-feature-icon">${iconHTML(feature.icon, { filled: true })}</span>
        ${neighbourHTML(next, t('site_feature_next'), 1)}
    `;
    root.innerHTML = featureHTML(feature, previous, next);
    bindSiteCards(root);
}

function removedHTML(name) {
    return `
        <div class="site-gone">
            <h1 class="site-title">${escapeHTML(name)}</h1>
            <p class="site-feature-description">${escapeHTML(t('site_feature_gone'))}</p>
            <a class="joorney-btn" href="./#features">${escapeHTML(t('site_seeFeaturesPhone'))}</a>
        </div>
    `;
}

function neighbourHTML(feature, label, side) {
    return `
        <a class="site-neighbour" href="${escapeHTML(featureURL(feature.id))}" style="--side: ${side}">
            <span class="site-moon">${iconHTML(feature.icon, { filled: true })}</span>
            <small>${escapeHTML(label)}</small>
            <strong>${escapeHTML(featureName(feature))}</strong>
        </a>
    `;
}

function stepHTML(feature, label) {
    return `<a href="${escapeHTML(featureURL(feature.id))}">${iconHTML(feature.icon, { filled: true })}<span><small>${escapeHTML(label)}</small><strong>${escapeHTML(featureName(feature))}</strong></span></a>`;
}

function featureHTML(feature, previous, next) {
    const name = escapeHTML(featureName(feature));
    const video = feature.video
        ? `<video class="site-video" controls preload="metadata" src="${escapeHTML(feature.video)}" aria-label="${escapeHTML(t('optionsUi_infoVideo', featureName(feature)))}"></video>`
        : '';
    const related = features
        .filter((other) => other.category === feature.category && other.id !== feature.id)
        .slice(0, RELATED_COUNT);
    return `
        <header class="site-feature-head">
            <h1 class="site-title">${name}</h1>
            <p class="site-feature-description">${escapeHTML(featureDescription(feature))}</p>
            <div class="joorney-chips">${featureChipsHTML(feature)}${onByDefaultHTML(feature)}</div>
        </header>
        <div class="site-wrap site-feature-body">
            <section>
                <h2 class="site-subtitle">${escapeHTML(t('site_feature_what'))}</h2>
                <p class="site-feature-text">${escapeHTML(featureDetails(feature))}</p>
                ${video}
            </section>
            <div class="site-feature-side">
                ${versionsHTML(feature)}
                ${settingsHTML(feature)}
            </div>
        </div>
        <nav class="site-steps" aria-label="${escapeHTML(t('site_nav_features'))}">
            ${stepHTML(previous, t('site_feature_previous'))}
            ${stepHTML(next, t('site_feature_next'))}
        </nav>
        <section class="site-wrap site-related">
            <h2 class="site-subtitle">${escapeHTML(t('site_feature_same'))}</h2>
            <div class="site-cards">${related.map(siteCardHTML).join('')}</div>
        </section>
    `;
}

function versionsHTML(feature) {
    const title = `<h2 class="site-subtitle">${escapeHTML(t('site_feature_where'))}</h2>`;
    if (feature.limited) {
        return `<section>${title}<p class="site-feature-versions">${escapeHTML(t('site_features_runbot'))}</p></section>`;
    }
    const strip = ODOO_VERSIONS.map((version) => {
        const isStable = version.endsWith('.0');
        const classes = [worksOn(feature, version) && 'is-supported', isStable && 'is-stable']
            .filter(Boolean)
            .join(' ');
        return `<li class="${classes}" title="Odoo ${version}">${isStable ? `<span>${version}</span>` : ''}</li>`;
    });
    // The sentence above says it, the strip only draws it
    return `<section>${title}<p class="site-feature-versions">${escapeHTML(versionsLabel(feature))}</p><ol class="site-strip" aria-hidden="true">${strip.join('')}</ol></section>`;
}

function settingsHTML(feature) {
    if (!hasFeatureSettings(feature)) return '';
    const help = t(SETTINGS_HELP[feature.id]?.helpKey ?? 'optionsFeature_settingsHelp');
    const popup = feature.customization.popup
        ? `<p class="site-feature-popup">${iconHTML('web_asset')}${escapeHTML(t('optionsFeature_alsoPopup'))}</p>`
        : '';
    return `<section class="site-settings"><h2 class="site-subtitle">${escapeHTML(t('optionsFeature_settings'))}</h2><p class="site-feature-note">${escapeHTML(help)}</p>${popup}</section>`;
}

start();
