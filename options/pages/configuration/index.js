import { getDisabledWebsites, setWebsiteDisabled } from '../../../src/api/local.js';
import { StorageSync } from '../../../src/utils/browser.js';
import { getLanguage, LANGUAGE_MODE, LANGUAGES, t } from '../../../src/utils/i18n.js';
import { setAdvancedHostView } from '../../src/host_view.js';
import { bindChoices, choicesHTML } from '../../src/ui/choices.js';

export async function loadPage(_features, currentSettings) {
    loadLanguage(currentSettings);
    loadAdvancedHostView(currentSettings);
    loadDisabledSites();
}

//#region Advanced host view
function loadAdvancedHostView(currentSettings) {
    const toggle = document.getElementById('joorney_advanced_host_view');
    toggle.setAttribute('aria-checked', currentSettings.optionsAdvancedHostView ? 'true' : 'false');
    toggle.onclick = async () => {
        const next = toggle.getAttribute('aria-checked') !== 'true';
        toggle.setAttribute('aria-checked', next ? 'true' : 'false');
        await setAdvancedHostView(next);
    };
}
//#endregion

//#region Language
function loadLanguage(currentSettings) {
    const mode = currentSettings.languageMode;
    const modes = [
        {
            value: LANGUAGE_MODE.SYSTEM,
            label: t('language_mode_system'),
            help: t('language_mode_system_help'),
        },
        { value: LANGUAGE_MODE.ODOO, label: t('language_mode_odoo'), help: t('language_mode_odoo_help') },
        { value: LANGUAGE_MODE.STATIC, label: t('language_mode_static'), help: t('language_mode_static_help') },
    ];
    const container = document.getElementById('joorney_language_modes');
    container.innerHTML = choicesHTML(t('language_title'), modes, mode);

    const staticSelect = document.getElementById('joorney_language_static');
    // Language names stay in their own language
    staticSelect.replaceChildren(
        ...Object.entries(LANGUAGES).map(
            ([code, { label }]) => new Option(label, code, false, code === currentSettings.languageStatic)
        )
    );
    document.getElementById('joorney_language_static_field').hidden = mode !== LANGUAGE_MODE.STATIC;

    // Resolved by the options page initI18n(): in 'odoo' mode, the last Odoo language seen
    const current = getLanguage();
    document.getElementById('joorney_language_note').textContent = [
        t('language_current', LANGUAGES[current]?.label ?? current),
        mode === LANGUAGE_MODE.ODOO ? t('language_mode_odoo_outside') : '',
        t('language_hint_reload'),
    ]
        .filter(Boolean)
        .join(' ');

    // Reload to render the whole options page (menu, checklist, dynamic rows) in the new language
    const refresh = () => {
        const url = new URL(window.location.href);
        url.searchParams.set('page', PAGE.id);
        window.location.replace(url);
    };

    bindChoices(container.firstElementChild, async (languageMode) => {
        await StorageSync.set({ languageMode });
        refresh();
    });
    staticSelect.onchange = async () => {
        await StorageSync.set({ languageStatic: staticSelect.value });
        refresh();
    };
}
//#endregion

//#region Sites where Joorney is disabled
// Written by the popup power button (popup/index.js), the toolbar icon of their open tabs follows the list
async function loadDisabledSites() {
    const list = document.getElementById('joorney_disabledsites_list');
    const origins = [...(await getDisabledWebsites())].sort();
    document.getElementById('joorney_disabledsites_empty').hidden = origins.length > 0;
    list.hidden = origins.length === 0;
    list.replaceChildren(
        ...origins.map((origin, index) => {
            const row = document.createElement('li');
            row.className = 'joorney-line';
            // Plain http stays visible: it is the unusual one
            const name = Object.assign(document.createElement('span'), {
                className: 'joorney-line-text',
                textContent: origin.replace(/^https:\/\//, ''),
            });
            const enable = Object.assign(document.createElement('button'), {
                type: 'button',
                className: 'joorney-link-btn',
                textContent: t('optionsSettings_disabledSites_enable'),
            });
            enable.setAttribute('aria-label', t('optionsSettings_disabledSites_remove', origin));
            enable.onclick = async () => {
                await setWebsiteDisabled(origin, false);
                await loadDisabledSites();
                const next = list.children[Math.min(index, list.children.length - 1)]?.querySelector('button');
                (next ?? document.getElementById('joorney_disabledsites_empty')).focus();
            };
            row.replaceChildren(name, enable);
            return row;
        })
    );
}
//#endregion

// Options menu entry, see options/menu.js
export const PAGE = {
    id: 'page-configuration',
    tour: undefined,
    labelKey: 'options_menu_settings',
    path: './pages/configuration/index.html',
    loader: loadPage,
};
