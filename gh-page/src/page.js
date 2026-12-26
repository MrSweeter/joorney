import { getLanguage } from '../../src/utils/i18n.js';
import { translatePage } from './i18n.js';
import { chooseSiteLanguage } from './language.js';

// Set by the content script of the extension (content/index.js updateLandingPage), when it runs on the page
const EXTENSION_MARK = '.joorney-landing-extension-state';

/**
 * What the two pages share: the language, its EN/FR switch, and the greeting to a visitor who has the extension.
 * @param {number} featureCount
 * @param {() => void} render draws what the page builds from the features, again after a language change
 */
export async function startPage(featureCount, render) {
    async function show() {
        await translatePage(featureCount);
        for (const button of document.querySelectorAll('[data-lang]')) {
            button.setAttribute('aria-pressed', `${button.dataset.lang === getLanguage()}`);
        }
        render();
    }

    for (const button of document.querySelectorAll('[data-lang]')) {
        button.onclick = () => {
            chooseSiteLanguage(button.dataset.lang);
            show();
        };
    }
    watchExtension();
    await show();
}

// The extension only colours its marks: the site draws the rest from it, so the extension never has to follow the site
function watchExtension() {
    const mark = document.querySelector(EXTENSION_MARK);
    if (!mark) return;
    const greet = () => document.body.classList.toggle('has-extension', Boolean(mark.style.color));
    new MutationObserver(greet).observe(mark, { attributes: true, attributeFilter: ['style'] });
    greet();
}
