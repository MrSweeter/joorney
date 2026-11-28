import { PopupCustomizableFeature } from '../../generic/popup.js';
import { escapeHTML } from '../../html_generator.js';
import { StorageSync } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import configuration from './configuration.js';
import { findPlace, getPlace, placeOptionsHTML } from './places.js';

const MODES = [
    { value: 'system', labelKey: 'themeSwitch_mode_system' },
    { value: 'autoDark', labelKey: 'themeSwitch_mode_dark' },
    { value: 'autoLight', labelKey: 'themeSwitch_mode_light' },
    { value: 'dynamicLocation', labelKey: 'themeSwitch_mode_location' },
    { value: 'dynamicTime', labelKey: 'themeSwitch_mode_time' },
];

export default class ThemeSwitchPopupFeature extends PopupCustomizableFeature {
    constructor() {
        super(configuration);
    }

    blockHTML() {
        const options = MODES.map((m) => `<option value="${m.value}">${escapeHTML(t(m.labelKey))}</option>`).join('');
        return `
            <div class="joorney-ts-popup">
                <div class="joorney-popup-field">
                    <label class="joorney-popup-setting-label" for="joorney_theme_switch_mode_switcher">${escapeHTML(t('optionsThemeSwitch_modeLabel'))}</label>
                    <select id="joorney_theme_switch_mode_switcher" class="joorney-input">${options}</select>
                </div>
                <div class="joorney-popup-field" data-role="place" hidden>
                    <label class="joorney-popup-setting-label" for="joorney_theme_switch_place_switcher">${escapeHTML(t('optionsThemeSwitch_place'))}</label>
                    <select id="joorney_theme_switch_place_switcher" class="joorney-input"></select>
                </div>
            </div>
        `;
    }

    async render(_active) {
        const select = this.container.querySelector('#joorney_theme_switch_mode_switcher');
        const placeRow = this.container.querySelector('[data-role="place"]');
        const placeSelect = this.container.querySelector('#joorney_theme_switch_place_switcher');
        const { themeSwitchMode, themeSwitchLocationLatitude, themeSwitchLocationLongitude, themeSwitchLocationName } =
            await StorageSync.get({
                themeSwitchMode: this.defaultSettings.themeSwitchMode,
                themeSwitchLocationLatitude: this.defaultSettings.themeSwitchLocationLatitude,
                themeSwitchLocationLongitude: this.defaultSettings.themeSwitchLocationLongitude,
                themeSwitchLocationName: this.defaultSettings.themeSwitchLocationName,
            });

        select.value = themeSwitchMode;
        placeRow.hidden = themeSwitchMode !== 'dynamicLocation';
        select.onchange = () => {
            placeRow.hidden = select.value !== 'dynamicLocation';
            this.saveSettings({ themeSwitchMode: select.value });
        };

        const customLabel = (latitude, longitude) =>
            t('optionsThemeSwitch_placeCustomCoords', `${latitude}`, `${longitude}`);
        const office = findPlace(themeSwitchLocationLatitude, themeSwitchLocationLongitude);
        // A searched place (options page) is not an office: its name stands for the custom coordinates
        placeSelect.innerHTML = placeOptionsHTML(
            (!office && themeSwitchLocationName) ||
                customLabel(themeSwitchLocationLatitude, themeSwitchLocationLongitude)
        );
        placeSelect.value = office?.name ?? '';
        placeSelect.onchange = () => {
            const place = getPlace(placeSelect.value);
            if (!place) return;
            placeSelect.options[0].textContent = customLabel(place.latitude, place.longitude);
            this.saveSettings({
                themeSwitchLocationLatitude: place.latitude,
                themeSwitchLocationLongitude: place.longitude,
                themeSwitchLocationName: place.name,
            });
        };
    }
}
