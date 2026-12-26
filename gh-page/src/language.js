// The website has no extension storage: its own choice is kept here, else the browser's language applies.
// Nothing of the extension is imported: the chrome stub needs it before src/utils/browser.js loads
const LANGUAGE_KEY = 'joorney_site_language';

// 'lang' in the URL: the popup's iframe follows the page, even when the browser blocks localStorage
let chosen = new URLSearchParams(location.search).get('lang') ?? readChoice();

function readChoice() {
    try {
        return localStorage.getItem(LANGUAGE_KEY);
    } catch {
        return null;
    }
}

export function getSiteLanguage() {
    return chosen ?? navigator.language;
}

export function chooseSiteLanguage(lang) {
    chosen = lang;
    try {
        localStorage.setItem(LANGUAGE_KEY, lang);
    } catch {
        // Storage blocked: the choice lasts until the page is left
    }
}
