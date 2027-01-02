export const MODE = Object.freeze({
    DOCKED: 'docked',
    HIDDEN: 'hidden',
    FOCUS: 'focus',
});

const MIN_WIDTH = 350;
// Room always left to the form beside a resized chatter. Same values in html_generator.css
const MIN_FORM_WIDTH = 700;

/**
 * @param {string} mode stored mode
 * @param {{hide: boolean}} enabled the switches of the feature
 * @returns {string} without its switch there is no button to leave the mode: back to Odoo's place
 */
export function usableMode(mode, enabled) {
    return mode === MODE.HIDDEN && enabled.hide ? mode : MODE.DOCKED;
}

export function clampWidth(width, available) {
    return Math.round(Math.max(MIN_WIDTH, Math.min(width, available - MIN_FORM_WIDTH)));
}

/**
 * What identifies the record in the address: other parameters change while it stays open.
 * [ODOO] < 17.2 /web#id=1&model=crm.lead, [ODOO] 17.2+ /web?id=1 or /odoo/crm/1
 */
export function recordKey(location) {
    const hash = new URLSearchParams(location.hash.slice(1));
    const search = new URLSearchParams(location.search);
    return [location.pathname, ...['id', 'model'].map((name) => hash.get(name) ?? search.get(name) ?? '')].join('|');
}
