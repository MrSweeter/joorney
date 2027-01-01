// First: the modules of the extension read 'chrome' when they load
import './src/chrome_stub.js';
import { t } from '../src/utils/i18n.js';
import { renderFeatureList } from './src/feature_list.js';
import { loadSiteFeatures } from './src/features.js';
import { renderOptions } from './src/options_window.js';
import { followScroll, renderHeroFeatures, renderOrbits } from './src/orbits.js';
import { startPage } from './src/page.js';
import { renderPopupDemo, startPopupDemo } from './src/popup_demo.js';
import { renderVersionsTable } from './src/versions_table.js';

// Same condition as the phone layout of index.css: its sections are hidden there, the popup must not load for nothing
const PHONE = '(max-width: 900px) and (hover: none) and (pointer: coarse)';

async function start() {
    const phone = window.matchMedia(PHONE);
    const features = await loadSiteFeatures();
    startPopupDemo();
    bindSendButton();
    await startPage(features.length, () => {
        renderHeroFeatures(features);
        renderOrbits(features);
        if (!phone.matches) renderPopupDemo();
        renderOptions(features);
        renderFeatureList(features);
        renderVersionsTable(features);
    });
    // A tablet can be turned to its wide side: the popup section appears
    phone.onchange = () => {
        if (!phone.matches) renderPopupDemo();
    };
    followScroll();
    showLinkedSection();
}

// The lists are built after the browser went to '#versions': their height moved it
function showLinkedSection() {
    if (location.hash.length < 2) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
}

// The store cannot install an extension on a phone. The link is a mail, for a browser that can neither share nor copy
function bindSendButton() {
    const button = document.getElementById('site-send');
    const url = document.querySelector('.site-install').href;
    button.onclick = async (event) => {
        if (navigator.share) {
            event.preventDefault();
            // Rejected when the visitor closes the share menu
            await navigator.share({ title: 'Joorney', url }).catch(() => undefined);
        } else if (navigator.clipboard) {
            event.preventDefault();
            await navigator.clipboard.writeText(url);
            button.textContent = t('site_sent');
        }
    };
}

start();
