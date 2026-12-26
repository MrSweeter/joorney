import { escapeHTML } from '../../src/html_generator.js';
import { getLanguage, t } from '../../src/utils/i18n.js';
import { DEMO_SETTINGS_KEY, getSituation, SITUATIONS } from './situations.js';

/**
 * Popup section: the real popup of the extension in a frame (popup/index.html, prepared by gh-page/demo.js), and
 * around it what the browser would show: the tab, its address and the toolbar icon.
 */

// The browser gives a popup 600px at most, then it scrolls
const POPUP_MAX_HEIGHT = 600;

let situation = SITUATIONS[0];
let beforeDisabled = SITUATIONS[0];
let toolbar = { icon: situation.icon, badge: '', title: '' };
const page = { wanted: '', shown: '', loading: false };

function toolbarIconHTML({ icon, badge = '' }) {
    return `<span class="site-toolbar-icon"><img src="./images/${escapeHTML(icon)}" alt="">${badge ? `<b aria-hidden="true">${escapeHTML(badge)}</b>` : ''}</span>`;
}

export function startPopupDemo() {
    try {
        sessionStorage.removeItem(DEMO_SETTINGS_KEY);
    } catch {
        // Storage blocked: nothing was kept
    }
    document.getElementById('site-situations').onclick = (event) => {
        const button = event.target.closest('[data-situation]');
        if (button) play(getSituation(button.dataset.situation));
    };
    document.getElementById('site-toolbar-icon').onclick = () => showPopup(getFrame().hidden);
    window.addEventListener('message', onPopupMessage);
    getFrame().onload = () => {
        page.loading = false;
        loadPage();
    };
}

export function renderPopupDemo() {
    document.getElementById('site-situations').innerHTML = SITUATIONS.map(
        (item) => `
            <li>
                <button type="button" data-situation="${item.id}" aria-pressed="false">
                    ${toolbarIconHTML(item)}
                    <span><strong>${escapeHTML(t(item.labelKey))}</strong><span>${escapeHTML(t(item.helpKey))}</span></span>
                </button>
            </li>
        `
    ).join('');
    play(situation);
}

function getFrame() {
    return document.getElementById('site-popup-frame');
}

function play(next) {
    if (!next.disabled) beforeDisabled = next;
    situation = next;
    for (const button of document.querySelectorAll('[data-situation]')) {
        button.setAttribute('aria-pressed', `${button.dataset.situation === next.id}`);
    }

    const isOdoo = Boolean(next.version);
    document.getElementById('site-browser-title').textContent = isOdoo ? 'Odoo' : t('site_popup_example');
    document.getElementById('site-browser-url').textContent =
        `${next.origin.replace('https://', '')}${isOdoo ? '/odoo' : ''}`;
    document.getElementById('site-browser-odoo').hidden = !isOdoo;
    document.getElementById('site-browser-plain').hidden = isOdoo;
    toolbar = { icon: next.icon, badge: next.badge, title: '' };
    renderToolbarIcon();

    const url = new URL('./popup/index.html', location.href);
    url.search = new URLSearchParams({ situation: next.id, lang: getLanguage() });
    page.wanted = url.href;
    loadPage();
    showPopup(true);
}

// One load at a time: leaving a page that still loads can cancel the scripts the next one shares with it, which then
// stays empty. A choice made meanwhile waits in 'wanted'
function loadPage() {
    if (page.loading || page.shown === page.wanted) return;
    const frame = getFrame();
    // replace(): each situation would else be one more step for the browser's back button
    if (page.shown) frame.contentWindow.location.replace(page.wanted);
    else frame.src = page.wanted;
    page.shown = page.wanted;
    page.loading = true;
}

function showPopup(shown) {
    getFrame().hidden = !shown;
    document.getElementById('site-toolbar-icon').setAttribute('aria-expanded', `${shown}`);
}

function renderToolbarIcon() {
    const button = document.getElementById('site-toolbar-icon');
    button.innerHTML = toolbarIconHTML(toolbar);
    button.title = toolbar.title;
    button.setAttribute('aria-label', [t('site_popup_icon'), toolbar.title].filter(Boolean).join('. '));
}

function onPopupMessage({ data, origin, source }) {
    const frame = getFrame();
    if (origin !== location.origin || source !== frame.contentWindow || data?.source !== 'joorney-demo') return;
    switch (data.type) {
        case 'toolbar':
            toolbar = { icon: data.icon.split('/').at(-1), badge: data.badge, title: data.title };
            renderToolbarIcon();
            break;
        case 'size':
            // Hidden, the popup has no height
            if (data.height) frame.style.height = `${Math.min(POPUP_MAX_HEIGHT, data.height)}px`;
            break;
        case 'close':
            showPopup(false);
            break;
        case 'power':
            play(data.disabled ? getSituation('disabled') : beforeDisabled);
            break;
        case 'options':
            document.getElementById('options').scrollIntoView();
            break;
    }
}
