import { getRunbotOpenUrl } from '../../src/shared/limited/runbot_content.js';
import { OmniBox, Runtime, StorageSync, Tabs } from '../../src/utils/browser.js';
import { SUPPORTED_VERSION } from '../../src/utils/constant.js';
import { featureName, resolveLanguage, translate } from '../../src/utils/i18n.js';

// Must be called synchronously at service worker startup, MV3 only dispatches the waking event to those listeners
export function initOmni() {
    OmniBox.onInputStarted.removeListener(onStarted);
    OmniBox.onInputStarted.addListener(onStarted);
    OmniBox.onInputChanged.removeListener(onChange);
    OmniBox.onInputChanged.addListener(onChange);
    OmniBox.onInputEntered.removeListener(onEntered);
    OmniBox.onInputEntered.addListener(onEntered);
}

async function isOmniboxEnabled() {
    const { autoOpenRunbotEnabled } = await StorageSync.get({ autoOpenRunbotEnabled: false });
    return autoOpenRunbotEnabled;
}

const STATIC_LINK = {
    CHROMEWEBSTORE: {
        suggestionStart: ['chrome', 'store'],
        keyword: 'chromewebstore',
        descriptionKey: 'omnibox_openChromeWebStore',
        url: `https://chromewebstore.google.com/detail/${Runtime.id}`,
    },
    GITHUB: {
        suggestionStart: ['git'],
        keyword: 'githubrepository',
        descriptionKey: 'omnibox_openGithubRepository',
        url: 'https://github.com/MrSweeter/joorney',
    },
    WEBSITE: {
        suggestionStart: ['web'],
        keyword: 'websitepage',
        descriptionKey: 'omnibox_openGithubPage',
        url: 'https://mrsweeter.github.io/joorney/?style=odoo',
    },
};

// Omnibox descriptions are XML
function escapeXML(value) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// Omnibox isn't bound to an Odoo page: 'odoo' language mode falls back to the system language
async function onStarted() {
    const lang = await resolveLanguage();
    if (!(await isOmniboxEnabled())) {
        const feature = escapeXML(featureName({ id: 'autoOpenRunbot' }, lang));
        await OmniBox.setDefaultSuggestion({ description: translate(lang, 'omnibox_disabled', feature) });
    } else {
        // XML description: %s is the user input, <match>/<dim> are omnibox markup
        await OmniBox.setDefaultSuggestion({ description: translate(lang, 'omnibox_openInput') });
    }
}

async function onChange(text, suggest) {
    if (!(await isOmniboxEnabled())) return;
    const suggestions = getSuggestions(text, await resolveLanguage());
    suggest(suggestions);
}

// Chrome tells how the user validated: Enter is 'currentTab', Alt+Enter 'newForegroundTab'
async function onEntered(text, disposition) {
    if (!(await isOmniboxEnabled())) return;
    const url = getURLFromKeyword(text);
    if (url) {
        openURL(url, disposition);
    }
}

function openURL(url, disposition) {
    if (disposition === 'currentTab') {
        Tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs.length > 0) {
                Tabs.update(tabs[0].id, { url });
            }
        });
    } else {
        Tabs.create({ url, active: disposition !== 'newBackgroundTab' });
    }
}

function getSuggestions(keyword, lang) {
    for (const link of Object.values(STATIC_LINK)) {
        if (link.suggestionStart?.some((start) => keyword.startsWith(start))) {
            return [{ content: link.keyword, description: translate(lang, link.descriptionKey) }];
        }
    }

    const prefix = 'rb';
    if (!keyword.startsWith(prefix)) return [];

    const suggestions = SUPPORTED_VERSION.map((v) => ({ value: v, keyword: `${prefix}:${v}` }))
        .filter((v) => v.keyword.startsWith(keyword))
        .map((version) => ({
            content: version.keyword,
            description: translate(lang, 'omnibox_openRunbotVersion', version.value),
        }));
    suggestions.push({
        content: 'rb:master',
        description: translate(lang, 'omnibox_openRunbotVersion', 'master'),
    });
    return suggestions;
}

function getURLFromKeyword(keyword) {
    const link = Object.values(STATIC_LINK).find((link) => link.keyword === keyword);
    if (link) return link.url;

    const pattern = /^rb:(.+)$/;
    const match = keyword.match(pattern);

    if (match) {
        const version = match[1];
        return getRunbotOpenUrl(version);
    }

    return null;
}
