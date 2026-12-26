import { getSiteLanguage } from './language.js';

/**
 * In-memory 'chrome' for the website: src/utils/browser.js reads the browser APIs when it loads, so this module must
 * be imported before any module of the extension. The site then runs the extension's own code (features list, texts,
 * cards, popup) instead of a copy of it.
 * The popup's page (gh-page/demo.js) replaces some of these functions to play a situation.
 */

function createEvent() {
    const listeners = new Set();
    return {
        addListener: (listener) => listeners.add(listener),
        removeListener: (listener) => listeners.delete(listener),
        hasListener: (listener) => listeners.has(listener),
        dispatch: (...args) => {
            for (const listener of listeners) listener(...args);
        },
    };
}

// Same contract as chrome.storage: get() takes a key, a list of keys, or an object of default values
function createStorageArea() {
    const values = new Map();
    const onChanged = createEvent();

    function update(entries) {
        const changes = {};
        for (const [key, newValue] of entries) {
            const oldValue = values.get(key);
            if (newValue === undefined) values.delete(key);
            else values.set(key, structuredClone(newValue));
            changes[key] = { oldValue, newValue };
        }
        if (Object.keys(changes).length) onChanged.dispatch(changes);
    }

    return {
        onChanged,
        get: async (request = null) => {
            const defaults = request && typeof request === 'object' && !Array.isArray(request) ? request : {};
            const keys = request === null ? [...values.keys()] : [request].flat().flatMap(toKeys);
            const result = {};
            for (const key of keys) {
                if (values.has(key)) result[key] = values.get(key);
                else if (key in defaults) result[key] = defaults[key];
            }
            return structuredClone(result);
        },
        set: async (items) => update(Object.entries(items)),
        remove: async (keys) => update([keys].flat().map((key) => [key, undefined])),
        clear: async () => update([...values.keys()].map((key) => [key, undefined])),
        getBytesInUse: async () => 0,
    };
}

function toKeys(request) {
    return typeof request === 'object' ? Object.keys(request) : [request];
}

const nothing = async () => undefined;

export const chromeStub = {
    storage: {
        sync: createStorageArea(),
        local: createStorageArea(),
        session: createStorageArea(),
        onChanged: createEvent(),
    },
    runtime: {
        id: 'joorney-website',
        // The pages of the site have the same folders as the extension (images/, options/css/, popup/)
        getURL: (path) => new URL(path.replace(/^\//, ''), location.href).href,
        sendMessage: nothing,
        openOptionsPage: nothing,
        onMessage: createEvent(),
    },
    tabs: { query: async () => [], sendMessage: nothing, create: nothing, reload: nothing },
    action: {
        setIcon: nothing,
        setTitle: nothing,
        setBadgeText: nothing,
        setBadgeBackgroundColor: nothing,
        setBadgeTextColor: nothing,
    },
    management: { getSelf: async () => ({ installType: 'normal' }) },
    i18n: { getUILanguage: getSiteLanguage, getMessage: (key) => (key === 'ext_name' ? 'Joorney' : '') },
    contextMenus: {},
    cookies: {},
    omnibox: {},
    webNavigation: {},
    webRequest: {},
    windows: {},
};

// Chrome defines its own 'chrome' on every web page, without the extension APIs
globalThis.chrome = chromeStub;
