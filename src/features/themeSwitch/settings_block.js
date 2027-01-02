import { escapeHTML } from '../../html_generator.js';
import { t } from '../../utils/i18n.js';
import { iconHTML } from '../../utils/icons.js';

// The Odoo home menu, on a 160 x 90 drawing
function homeMenuSVG(isDark) {
    const tiles = [0, 1].flatMap((row) =>
        [0, 1, 2, 3].map(
            (column) =>
                `<rect x="${32 + column * 26}" y="${28 + row * 26}" width="16" height="16" rx="3" fill="${isDark ? '#3c4254' : '#dfe3ea'}"/>`
        )
    );
    return `<rect width="160" height="90" fill="${isDark ? '#1b1d26' : '#f8f9fa'}"/><rect width="160" height="11" fill="${isDark ? '#262a36' : '#714b67'}"/>${tiles.join('')}`;
}

const THEME_MODES = [
    {
        mode: 'system',
        labelKey: 'optionsThemeSwitch_modeSystem',
        helpKey: 'optionsThemeSwitch_modeSystemHelp',
        svg: `<clipPath id="joorney-ts-half"><path d="M100 0H160V90H60Z"/></clipPath>${homeMenuSVG(false)}<g clip-path="url(#joorney-ts-half)">${homeMenuSVG(true)}</g>`,
    },
    {
        mode: 'autoLight',
        labelKey: 'optionsThemeSwitch_modeLight',
        helpKey: 'optionsThemeSwitch_modeLightHelp',
        svg: homeMenuSVG(false),
    },
    {
        mode: 'autoDark',
        labelKey: 'optionsThemeSwitch_modeDark',
        helpKey: 'optionsThemeSwitch_modeDarkHelp',
        svg: homeMenuSVG(true),
    },
    {
        mode: 'dynamicLocation',
        labelKey: 'optionsThemeSwitch_modeLocation',
        helpKey: 'optionsThemeSwitch_modeLocationHelp',
        svg: '<rect width="160" height="90" fill="#f8f9fa"/><path d="M12 62A68 68 0 0 1 148 62" fill="none" stroke="#8a93a3" stroke-dasharray="3 5"/><circle cx="36" cy="62" r="13" fill="#ffd591" stroke="#13213c" stroke-width="1.5"/><rect y="62" width="160" height="28" fill="#1b1d26"/><path d="M36 82v-10m-5 5 5-5 5 5M124 72v10m-5-5 5 5 5-5" fill="none" stroke="#fff" stroke-width="2"/>',
    },
    {
        mode: 'dynamicTime',
        labelKey: 'optionsThemeSwitch_modeTime',
        helpKey: 'optionsThemeSwitch_modeTimeHelp',
        svg: '<rect width="160" height="90" fill="#f8f9fa"/><circle cx="80" cy="45" r="32" fill="#fff" stroke="#13213c" stroke-width="1.5"/><path d="M80 45 52.3 29A32 32 0 0 0 96 72.7Z" fill="#1b1d26"/><path d="M80 45V24M80 45l14 9" fill="none" stroke="#13213c" stroke-width="2.5" stroke-linecap="round"/>',
    },
];

const themeModeHTML = ({ mode, labelKey, helpKey, svg }) => `
    <button type="button" role="radio" data-value="${mode}" aria-checked="false" tabindex="-1">
        <svg viewBox="0 0 160 90" aria-hidden="true">${svg}</svg>
        <b>${escapeHTML(t(labelKey))}</b>
        <small>${escapeHTML(t(helpKey))}</small>
    </button>
`;

// The day is drawn by option_customization.js
export const settingsBlockHTML = () => `
    <div class="joorney-tiles joorney-ts-modes" id="joorney_theme_switch_mode" role="radiogroup" aria-label="${escapeHTML(t('optionsThemeSwitch_modeLabel'))}">
        ${THEME_MODES.map(themeModeHTML).join('')}
    </div>
    <div id="joorney-ts-location" hidden>
        <div class="joorney-ts-fields">
            <div class="is-place">
                <label class="joorney-label" for="joorney_theme_switch_place" data-i18n="optionsThemeSwitch_place">Place</label>
                <select id="joorney_theme_switch_place" class="joorney-input"></select>
            </div>
            <div>
                <label class="joorney-label" for="joorney_theme_switch_latitude" data-i18n="optionsThemeSwitch_latitude">Latitude</label>
                <input id="joorney_theme_switch_latitude" class="joorney-input" type="text" inputmode="decimal" autocomplete="off">
            </div>
            <div>
                <label class="joorney-label" for="joorney_theme_switch_longitude" data-i18n="optionsThemeSwitch_longitude">Longitude</label>
                <input id="joorney_theme_switch_longitude" class="joorney-input" type="text" inputmode="decimal" autocomplete="off">
            </div>
            <button type="button" id="joorney_theme_switch_get_location_button" class="joorney-btn is-secondary">
                ${iconHTML('my_location')}<span data-i18n="optionsPreferences_getLocation">Use my location</span>
            </button>
        </div>
        <p class="joorney-help joorney-ts-credit"><span data-i18n="optionsThemeSwitch_credit">Sunrise and sunset by</span> <a href="https://sunrisesunset.io/" target="_blank" rel="noopener">SunriseSunset.io</a></p>
    </div>
    <div class="joorney-ts-fields" id="joorney-ts-time" hidden>
        <div>
            <label class="joorney-label" for="joorney_theme_switch_dark_start" data-i18n="optionsThemeSwitch_darkStart">Dark from</label>
            <input id="joorney_theme_switch_dark_start" class="joorney-input" type="time">
        </div>
        <div>
            <label class="joorney-label" for="joorney_theme_switch_dark_stop" data-i18n="optionsThemeSwitch_darkStop">Dark until</label>
            <input id="joorney_theme_switch_dark_stop" class="joorney-input" type="time">
        </div>
    </div>
    <div id="joorney_theme_switch_day"></div>
`;
