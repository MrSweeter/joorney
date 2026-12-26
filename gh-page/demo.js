// First: the modules of the extension read 'chrome' when they load
import './src/chrome_stub.js';
import { updateToolbarState } from '../background/src/toolbar_state.js';
import { defaultEnabledFeatures, loadFeaturesConfiguration } from '../configuration.js';
import { MESSAGE_ACTION } from '../src/utils/messaging.js';
import { chromeStub } from './src/chrome_stub.js';
import { DEMO_SETTINGS_KEY, getSituation } from './src/situations.js';

/**
 * Loaded before the real popup (docs/popup/index.html), in the frame of the home page: gives it a browser tab, some
 * settings, and tells the page what the browser would show around it (toolbar icon, popup size, closing).
 */

const situation = getSituation(new URLSearchParams(location.search).get('situation'));
const tab = { id: 1, url: `${situation.origin}/odoo` };
const versionInfo = situation.version ? { isOdoo: true, version: situation.version } : { isOdoo: false };

function tellPage(message) {
    window.parent.postMessage({ source: 'joorney-demo', ...message }, location.origin);
}

//#region Settings
// What a user of the site's example could have: the defaults of an install, and a few features on their own Odoo
const DEMO_SETTINGS = {
    ...Object.fromEntries(
        defaultEnabledFeatures.flatMap((id) => [
            [`${id}Enabled`, true],
            [`${id}WhitelistMode`, false],
        ])
    ),
    assignMeTaskEnabled: true,
    assignMeTaskWhitelistMode: true,
    followUnfollowEnabled: true,
    followUnfollowWhitelistMode: true,
    unfocusAppEnabled: true,
    unfocusAppWhitelistMode: true,
    adminDebugLoginRunbotEnabled: true,
    impersonateLoginRunbotEnabled: true,
    originsFilterOrigins: { 'https://mycompany.odoo.com': { assignMeTask: true, unfocusApp: true } },
};

// popup/index.js opens with every category closed, and remembers the open ones: a first visit sees some cards
const OPEN_CATEGORIES_KEY = 'joorney_popup_open_categories';
try {
    if (!localStorage.getItem(OPEN_CATEGORIES_KEY)) localStorage.setItem(OPEN_CATEGORIES_KEY, '["productivity"]');
} catch {
    // Storage blocked: the visitor opens them
}

function readSettings() {
    try {
        return JSON.parse(sessionStorage.getItem(DEMO_SETTINGS_KEY)) ?? DEMO_SETTINGS;
    } catch {
        return DEMO_SETTINGS;
    }
}

const { sync, local } = chromeStub.storage;
sync.set(readSettings());
sync.onChanged.addListener(async () => {
    try {
        sessionStorage.setItem(DEMO_SETTINGS_KEY, JSON.stringify(await sync.get()));
    } catch {
        // Storage blocked: the switches start over with each situation
    }
});
local.set({ offs: situation.disabled ? [situation.origin] : [] });
//#endregion

//#region Browser
// The page plays what follows a click by itself: the popup must not look closed meanwhile
let leaving = false;
window.close = () => {
    if (!leaving) tellPage({ type: 'close' });
};

async function openOptions() {
    leaving = true;
    tellPage({ type: 'options' });
}

// The popup links to pages of the options ('?page=...'), the site has its own place for some of them. Real addresses
// on the links, not only an answer to the click: they can be read, copied and opened in a new tab
function siteURL(optionsRoute) {
    const params = new URLSearchParams(optionsRoute);
    switch (params.get('page')) {
        case 'page-version':
            return new URL('#versions', window.parent.location.href).href;
        case 'page-feature':
            return new URL(`../feature.html#${encodeURIComponent(params.get('feature'))}`, location.href).href;
        default:
            return new URL('#options', window.parent.location.href).href;
    }
}

new MutationObserver(() => {
    for (const link of document.querySelectorAll('a[href^="?"]')) {
        link.href = siteURL(link.getAttribute('href'));
        link.target = '_parent';
    }
}).observe(document, { childList: true, subtree: true });

// The power button: the browser would reload the site, the page moves to the other situation
local.onChanged.addListener(({ offs }) => {
    if (!offs) return;
    leaving = true;
    tellPage({ type: 'power', disabled: offs.newValue.includes(situation.origin) });
});

Object.assign(chromeStub.runtime, {
    getURL: (path) => new URL(`../${path.replace(/^\//, '')}`, location.href).href,
    openOptionsPage: openOptions,
    sendMessage: async ({ action }) =>
        action === MESSAGE_ACTION.TO_BACKGROUND.GET_FEATURES_LIST
            ? { features: await loadFeaturesConfiguration() }
            : undefined,
});
Object.assign(chromeStub.tabs, {
    query: async () => [tab],
    create: openOptions,
    sendMessage: async (_tabId, { action }) =>
        action === MESSAGE_ACTION.TO_CONTENT.REQUEST_ODOO_INFO ? versionInfo : undefined,
});

// Set by the extension's own code, as on a real tab
const toolbar = { icon: '', badge: '', title: '' };
Object.assign(chromeStub.action, {
    setIcon: async ({ path }) => {
        toolbar.icon = path;
    },
    setBadgeText: async ({ text }) => {
        toolbar.badge = text ?? '';
    },
    setTitle: async ({ title }) => {
        toolbar.title = title;
    },
});
updateToolbarState(tab, versionInfo).then(() => tellPage({ type: 'toolbar', ...toolbar }));
//#endregion

window.addEventListener('DOMContentLoaded', () => {
    const observer = new ResizeObserver(() => tellPage({ type: 'size', height: document.body.offsetHeight }));
    observer.observe(document.body);
});
