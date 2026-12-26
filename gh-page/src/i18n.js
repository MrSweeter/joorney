import { applyI18n, initI18n, LANGUAGES, t } from '../../src/utils/i18n.js';
import en from '../locales/en.json';
import fr from '../locales/fr.json';

/**
 * The site's own sentences ('site_' keys) join the catalogs of the extension, so t() and data-i18n read both.
 * They stay out of _locales: the extension would ship them.
 */
for (const [lang, catalog] of Object.entries({ en, fr })) {
    for (const [key, { message }] of Object.entries(catalog)) {
        LANGUAGES[lang].messages.set(key.toLowerCase(), { message, placeholders: {} });
    }
}

// 'data-i18n' texts with a value in them: data-i18n-count takes the number of features, data-i18n-year the current year
export async function translatePage(featureCount) {
    await initI18n();
    applyI18n();
    const values = { 'data-i18n-count': featureCount, 'data-i18n-year': new Date().getFullYear() };
    for (const [attribute, value] of Object.entries(values)) {
        for (const element of document.querySelectorAll(`[${attribute}]`)) {
            element.textContent = t(element.getAttribute(attribute), `${value}`);
        }
    }
}
