import { switchHTML } from '../../options/src/ui/feature_card.js';
import { escapeHTML } from '../html_generator.js';
import { StorageSync } from '../utils/browser.js';
import { applyI18n, t } from '../utils/i18n.js';
import { iconHTML } from '../utils/icons.js';

// Rows of setting switches, wired by OptionCustomizationFeature.setupSettingSwitches. Same rows as the ones of the
// toolbar popup (src/generic/popup.js)
export function settingSwitchesHTML(rows) {
    return rows
        .map(({ setting, icon, labelKey, helpKey }) => {
            const id = `joorney_setting_${setting}`;
            return `
                <div class="joorney-opt">
                    ${iconHTML(icon)}
                    <div>
                        <label class="joorney-opt-label" for="${id}">${escapeHTML(t(labelKey))}</label>
                        <p class="joorney-opt-help" id="${id}_help">${escapeHTML(t(helpKey))}</p>
                    </div>
                    ${switchHTML({ on: false, label: t(labelKey), attributes: `id="${id}" data-setting="${escapeHTML(setting)}" aria-describedby="${id}_help"` })}
                </div>
            `;
        })
        .join('');
}

export const subtitleHTML = (title, help) => `
    <h2 class="joorney-panel-subtitle">${escapeHTML(title)}</h2>
    <p class="joorney-help is-small">${escapeHTML(help)}</p>
`;

export const noteHTML = (text) => `<p class="joorney-help joorney-set-note">${escapeHTML(text)}</p>`;

/**
 * Settings tab of a feature on its options page (configuration.customization.option).
 * - blockHTML(): the settings markup, as in PopupCustomizableFeature, texts can also use data-i18n.
 *   '<button role="switch" data-setting="<key>">' switches are wired here
 * - load(container): fills what blockHTML cannot, after super.load(container)
 * - unload(): the page is left
 */
export default class OptionCustomizationFeature {
    constructor(configuration) {
        this.configuration = configuration;
        this.defaultSettings = configuration.defaultSettings;
        if (!configuration.customization.option) throw new Error(`Invalid state for feature: ${this.configuration.id}`);
    }

    async load(container) {
        this.container = container;
        // Without a block: say so rather than show an empty tab
        container.innerHTML =
            this.blockHTML() || `<p class="joorney-empty">${escapeHTML(t('optionsFeature_settingsMissing'))}</p>`;
        applyI18n(container);
        await this.setupSettingSwitches(container);
    }

    blockHTML() {
        return '';
    }

    async setupSettingSwitches(container) {
        const switches = Array.from(container.querySelectorAll('[role="switch"][data-setting]'));
        if (!switches.length) return;
        const values = await StorageSync.get(
            Object.fromEntries(switches.map((el) => [el.dataset.setting, this.defaultSettings[el.dataset.setting]]))
        );
        for (const el of switches) {
            const key = el.dataset.setting;
            el.setAttribute('aria-checked', String(Boolean(values[key])));
            el.onclick = async () => {
                const value = el.getAttribute('aria-checked') !== 'true';
                el.setAttribute('aria-checked', String(value));
                await StorageSync.set({ [key]: value });
                await this.onSettingSwitch(key, value);
            };
        }

        // The toolbar popup (or another options tab) stores the same keys: follow it, so a click flips what is shown
        // and what depends on it (onSettingSwitch)
        const follow = async (changes) => {
            // The page was left without unload(): nothing to update anymore
            if (!container.isConnected) {
                this.unload();
                return;
            }
            for (const el of switches) {
                const key = el.dataset.setting;
                const change = changes[key];
                if (!change) continue;
                const value = Boolean(change.newValue ?? this.defaultSettings[key]);
                if (el.getAttribute('aria-checked') === String(value)) continue;
                el.setAttribute('aria-checked', String(value));
                await this.onSettingSwitch(key, value);
            }
        };
        this.unload();
        this.followSettings = follow;
        StorageSync.onChanged?.addListener(follow);
    }

    unload() {
        if (this.followSettings) StorageSync.onChanged?.removeListener(this.followSettings);
        this.followSettings = null;
    }

    async onSettingSwitch(_key, _value) {}
}
