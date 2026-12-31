const extensions = new Map();

/**
 * An extension of lib/ace.
 * Never through Ace's own loader (config.loadModule): it would first ask Odoo for a file it doesn't have, and never
 * answers again once that failed.
 */
export function getExtension(name) {
    if (!extensions.has(name)) extensions.set(name, window.ace.require(name));
    return extensions.get(name);
}
