import { dispatch, EVENT } from '../events.js';

const REQUEST_TIMEOUT = 3000;
let lastRequestID = 0;

/**
 * Ask the content script for data that only it can read or keep in the cache.
 * @param {HTMLElement} element the .ace_editor element
 * @param {{kind: string}} request
 * @returns {Promise<object>} empty when there is no answer
 */
export function requestData(element, request) {
    return new Promise((resolve) => {
        const id = ++lastRequestID;
        const finish = (data) => {
            clearTimeout(timeout);
            element.removeEventListener(EVENT.DATA_RESPONSE, onResponse);
            resolve(data);
        };
        const onResponse = (event) => {
            const { id: responseID, ...data } = JSON.parse(event.detail);
            if (responseID === id) finish(data);
        };
        // Nobody answers once the feature is unloaded or the extension updated
        const timeout = setTimeout(() => finish({}), REQUEST_TIMEOUT);
        element.addEventListener(EVENT.DATA_RESPONSE, onResponse);
        dispatch(element, EVENT.DATA_REQUEST, { id, ...request });
    });
}

//#region Odoo internals: when one is missing, only its suggestions are
function getRegistryEntries(category) {
    try {
        return window.odoo.loader.modules.get('@web/core/registry').registry.category(category).getEntries();
    } catch {
        return [];
    }
}

/**
 * Widgets for a type of field, those of a type of view included ("list.many2one").
 * @returns {{name: string, label: string, isTyped: boolean}[]} not typed when the widget doesn't say what it is for
 */
export function getFieldWidgets(fieldType, viewType) {
    const widgets = new Map();
    for (const [key, { supportedTypes, displayName }] of getRegistryEntries('fields')) {
        const [prefix, name] = key.includes('.') ? key.split('.') : [viewType, key];
        if (prefix !== viewType) continue;
        if (fieldType && supportedTypes && !supportedTypes.includes(fieldType)) continue;
        if (!widgets.has(name)) {
            widgets.set(name, { name, label: String(displayName ?? ''), isTyped: Boolean(supportedTypes) });
        }
    }
    return [...widgets.values()];
}

export const getViewWidgets = () => getRegistryEntries('view_widgets').map(([name]) => name);

const getStudio = () => window.odoo?.__WOWL_DEBUG__?.root?.env?.services?.studio;

/**
 * @returns {{model?: string, viewType?: string}}
 */
export function getStudioView() {
    const { editedAction, editedViewType } = getStudio() ?? {};
    return { model: editedAction?.res_model, viewType: editedViewType ?? undefined };
}
//#endregion

//#region CSS classes
const CLASS = /\.(-?[_a-zA-Z][\w-]*)/g;
const HIDDEN_CLASS = /^(ace_|joorney)/;
const classesPerDocument = new WeakMap();

function collectClasses(rules, classes) {
    for (const rule of rules) {
        for (const [, name] of rule.selectorText?.matchAll(CLASS) ?? []) classes.add(name);
        if (rule.cssRules) collectClasses(rule.cssRules, classes);
    }
}

export function getCSSClasses(doc = document) {
    const cached = classesPerDocument.get(doc);
    if (cached?.count === doc.styleSheets.length) return cached.classes;

    const found = new Set();
    for (const sheet of doc.styleSheets) {
        try {
            collectClasses(sheet.cssRules, found);
        } catch {
            // Rules of another domain can't be read
        }
    }
    const classes = [...found].filter((name) => !HIDDEN_CLASS.test(name)).sort();
    classesPerDocument.set(doc, { count: doc.styleSheets.length, classes });
    return classes;
}
//#endregion
