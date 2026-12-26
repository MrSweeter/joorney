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

export function roundCoordinate(value, decimals) {
    const factor = 10 ** decimals;
    return Math.round(value * factor) / factor;
}
