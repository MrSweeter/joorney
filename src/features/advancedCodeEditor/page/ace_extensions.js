// Behind shortcuts that every Ace editor has (Ctrl+F, F1), and shared by the whole page once loaded
const SHARED = new Map([
    ['ace/ext/prompt', 'lib/ace/ext-prompt.js'],
    ['ace/ext/searchbox', 'lib/ace/ext-searchbox.js'],
]);

const extensions = new Map();

/**
 * An extension of lib/ace, kept from the editors that are not in Joorney mode.
 * Never through Ace's own loader (config.loadModule): it would first ask Odoo for a file it doesn't have, and never
 * answers again once that failed (Ctrl+F before the Joorney mode).
 */
export function getExtension(name) {
    if (!extensions.has(name)) {
        extensions.set(name, window.ace.require(name));
        if (SHARED.has(name)) delete window.ace.define.modules[name];
    }
    return extensions.get(name);
}

/**
 * @param {string[]} files just loaded: the ones Odoo ships itself stay in the page
 */
export function takeSharedExtensions(files) {
    for (const [name, file] of SHARED) {
        if (files.includes(file)) getExtension(name);
    }
}
