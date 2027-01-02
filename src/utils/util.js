import { Console, StorageSync } from './browser.js';

export function isNumeric(value) {
    return Boolean(value?.match(/^\d+$/));
}

export function sanitizeURL(url) {
    return sanitizedHrefToUrl(url);
}

function sanitizedHrefToUrl(hrefArg) {
    const href = typeof hrefArg === 'object' ? hrefArg.href : hrefArg;
    const url = new URL(href.replace(/#/g, href.includes('?') ? '&' : '?'));
    return url;
}

export function ValueIsNaN(value) {
    return isNaN(value) || Number.isNaN(value);
}

export async function sleep(timeMS) {
    return await new Promise((r) => setTimeout(r, timeMS));
}

export function waitForElement(selector, timeMS = 5000, root = document) {
    const existing = root.querySelector(selector);
    if (existing) return Promise.resolve(existing);

    return new Promise((resolve) => {
        const done = (element) => {
            observer.disconnect();
            clearTimeout(timer);
            resolve(element);
        };
        const observer = new MutationObserver(() => {
            const element = root.querySelector(selector);
            if (element) done(element);
        });
        const timer = setTimeout(() => done(null), timeMS);
        observer.observe(root === document ? document.documentElement : root, { childList: true, subtree: true });
    });
}

export function waitForNoElement(selector, timeMS = 5000, root = document) {
    if (!root.querySelector(selector)) return Promise.resolve(true);

    return new Promise((resolve) => {
        const done = (isGone) => {
            observer.disconnect();
            clearTimeout(timer);
            resolve(isGone);
        };
        const observer = new MutationObserver(() => {
            if (!root.querySelector(selector)) done(true);
        });
        const timer = setTimeout(() => done(false), timeMS);
        observer.observe(root === document ? document.documentElement : root, { childList: true, subtree: true });
    });
}

let isClickingInMenu = false;

/**
 * Do what a user would: open a menu of Odoo and click an item, without showing the menu. Odoo does the work, with its
 * own rights and dialogs. The menu stays open, and visible, when it does not have the item.
 *
 * @param {object} options
 * @param {string} options.menu selector of the menu, in the page only while it is open
 * @param {() => HTMLElement | null} options.getToggler the button that opens it, read at the last moment: Odoo can draw
 *     it again
 * @param {(menu: HTMLElement) => HTMLElement | null} options.findItem
 * @returns {Promise<boolean>} true once the item is clicked
 */
export async function clickInMenu({ menu, getToggler, findItem }) {
    // A second click would close the menu opened by the first one
    if (isClickingInMenu) return false;
    isClickingInMenu = true;
    const style = document.createElement('style');
    // Not "display": Odoo measures the menu to place it
    style.textContent = `${menu} { visibility: hidden !important; }`;
    const fail = (reason) => {
        Console.warn(`Nothing clicked in the menu ${menu}: ${reason}`);
        return false;
    };
    try {
        const { showSimulatedClicks } = await StorageSync.get({ showSimulatedClicks: false });
        if (!showSimulatedClicks) document.head.append(style);
        // The click of the user closes the menu that was open, Odoo removes it a bit later
        await waitForNoElement(menu, 1000);
        const toggler = getToggler();
        if (!toggler) return fail('no button opens it');
        toggler.click();
        const opened = await waitForElement(menu, 3000);
        if (!opened) return fail('it did not open');
        if (showSimulatedClicks) await sleep(1000);
        const item = findItem(opened);
        if (!item) return fail('it does not have the item');
        item.click();
        await waitForNoElement(menu, 1000);
        return true;
    } finally {
        style.remove();
        isClickingInMenu = false;
    }
}

export function yyyymmdd_hhmmssToDate(datetimeStr) {
    const [dateStr, timeStr] = datetimeStr.split(' ');
    return new Date(`${dateStr}T${timeStr}Z`).toISOString();
}

// locale: BCP 47 tag (e.g. getLocaleTag() from i18n.js), defaults to the browser locale
export function toLocaleDateStringFormatted(date, locale = []) {
    return date.toLocaleDateString(locale, { year: '2-digit', month: '2-digit', day: '2-digit' });
}

export function toLocaleTimeStringFormatted(date, locale = []) {
    return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

export function toLocaleDateTimeStringFormatted(date, locale = []) {
    return `${toLocaleDateStringFormatted(date, locale)} ${toLocaleTimeStringFormatted(date, locale)}`;
}

export function toOdooBackendDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

export function toOdooBackendDateGMT0(date) {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    const hours = String(date.getUTCHours()).padStart(2, '0');
    const minutes = String(date.getUTCMinutes()).padStart(2, '0');
    const seconds = String(date.getUTCSeconds()).padStart(2, '0');

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

export function hasUnknownKey(sourceObj, targetObj) {
    for (const key in sourceObj) {
        if (!(key in targetObj)) {
            return true;
        }
    }
    return false;
}
