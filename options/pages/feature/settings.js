import { getShortcutLabels } from '../../../src/features/advancedCodeEditor/shortcuts.js';
import { themeOptionsHTML } from '../../../src/features/advancedCodeEditor/theme_options.js';
import { ACE_VERSION, FONT_SIZES, TOOL, TOOL_GROUPS, TOOLS } from '../../../src/features/advancedCodeEditor/tools.js';
import { escapeHTML } from '../../../src/html_generator.js';
import { t } from '../../../src/utils/i18n.js';
import { iconHTML } from '../../../src/utils/icons.js';
import { switchHTML } from '../../src/ui/feature_card.js';

/**
 * Markup of the "Settings" tab of the feature page, one block per feature with `customization.option`.
 * The ids and the data-* attributes are the ones the src/features/<id>/option_customization.js files read;
 * texts use data-i18n (applyI18n runs on the page container after the injection).
 */

function optHTML({ setting, icon, labelKey, helpKey }) {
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
}

const subtitleHTML = (title, help) => `
    <h2 class="joorney-panel-subtitle">${escapeHTML(title)}</h2>
    <p class="joorney-help is-small">${escapeHTML(help)}</p>
`;

const popupHelpHTML = (text) => `<p class="joorney-help joorney-set-note">${escapeHTML(text)}</p>`;

// Awesome Loading Large and Small share one block, and one option_customization (src/shared)
const SHARED_BLOCK = { awesomeLoadingLarge: 'awesomeLoading', awesomeLoadingSmall: 'awesomeLoading' };

// The loaders and the form are rendered by src/shared/awesomeLoadingShare/option_customization.js
const awesomeLoading = () => `
    <div id="joorney_awe_loading_tiles" class="joorney-loaders" role="radiogroup" aria-label="${escapeHTML(t('optionsAwl_group'))}"></div>
    <div id="joorney_awe_loading_add" class="joorney-loader-add"></div>
    ${popupHelpHTML(t('optionsAwl_help'))}
`;

const awesomeStyle = () => `
    <label class="joorney-label" for="joorney_awe_style_css" data-i18n="optionsAwesomeStyle_css">Your CSS</label>
    <textarea
        id="joorney_awe_style_css"
        class="joorney-input joorney-style-css"
        rows="10"
        placeholder=".modal-dialog:has(.o_error_dialog)  {
    max-width: 75%;
}"
        spellcheck="false"
    ></textarea>
    <div class="joorney-style-bar">
        <button type="button" id="joorney_awe_style_save" class="joorney-btn" data-i18n="options_save">Save</button>
        <span id="joorney_awe_style_state" role="status"></span>
        <small id="joorney_awe_style_size"></small>
    </div>
    <p class="joorney-error" id="joorney_awe_style_error" role="alert" hidden>${iconHTML('error')}<span></span></p>
`;

//#region Unfocus App
// An app of the home menu, its name is the Odoo version it looks like: the tile of the icon changed in 20.0
function superfocusAppHTML(version, tileClass, imageAttributes) {
    return `
        <div class="joorney-unfocus-cell">
            <img ${imageAttributes}>
            <span aria-hidden="true">
                <span class="joorney-unfocus-tile ${tileClass}"><img src="/images/icon_128.png" alt=""></span>
                <span class="joorney-unfocus-name">${iconHTML('star', { filled: true })}${escapeHTML(version)}</span>
            </span>
        </div>
    `;
}

function superfocusImageHTML(side, { titleKey, altKey, resetKey }) {
    const id = `joorney_unfocus_app_${side}_image`;
    return `
        <div class="joorney-unfocus-image">
            <div class="joorney-unfocus-art is-${side}">
                ${superfocusAppHTML('Odoo 20+', '', `alt="${escapeHTML(t(altKey))}" id="${id}"`)}
                ${superfocusAppHTML('Odoo < 20', 'is-before-20', 'alt=""')}
            </div>
            <div class="joorney-unfocus-image-head">
                <label class="joorney-opt-label" for="${id}_input">${escapeHTML(t(titleKey))}</label>
                <small id="${id}_label"></small>
            </div>
            <input type="text" class="joorney-input" placeholder="https://" id="${id}_input" aria-describedby="${id}_label ${id}_error">
            <p class="joorney-error" id="${id}_error" role="alert" hidden></p>
            <button type="button" class="joorney-link-btn" id="${id}_reset" title="${escapeHTML(t(resetKey))}" data-i18n="optionsUnfocus_resetImage" hidden>Use default</button>
            <p id="${id}_restored" role="status" hidden>
                <span data-i18n="optionsUnfocus_restored">Default image restored.</span>
                <button type="button" class="joorney-link-btn" id="${id}_undo" data-i18n="optionsUnfocus_undo">Undo</button>
            </p>
        </div>
    `;
}

// The hosts are rendered by src/features/unfocusApp/option_customization.js
const unfocusApp = () => `
    ${[
        {
            setting: 'unfocusAppReorderEnabled',
            icon: 'swap_vert',
            labelKey: 'optionsUnfocus_reorder',
            helpKey: 'optionsUnfocus_reorderHelp',
        },
        {
            setting: 'unfocusAppShareEnabled',
            icon: 'share',
            labelKey: 'optionsUnfocus_share',
            helpKey: 'optionsUnfocus_shareHelp',
        },
    ]
        .map(optHTML)
        .join('')}
    ${popupHelpHTML(t('optionsFeature_behaviourHelp'))}
    ${subtitleHTML(t('optionsUnfocus_imageTitle'), t('optionsUnfocus_imageHelp'))}
    <div class="joorney-unfocus-images">
        ${superfocusImageHTML('light', {
            titleKey: 'optionsUnfocus_lightTitle',
            altKey: 'optionsPreferences_lightImageAlt',
            resetKey: 'optionsUnfocus_resetLightTitle',
        })}
        ${superfocusImageHTML('dark', {
            titleKey: 'optionsUnfocus_darkTitle',
            altKey: 'optionsPreferences_darkImageAlt',
            resetKey: 'optionsUnfocus_resetDarkTitle',
        })}
    </div>
    ${subtitleHTML(t('optionsUnfocus_hostsTitle'), t('optionsUnfocus_hostsHelp'))}
    <div id="joorney_unfocus_app_hosts"></div>
`;
//#endregion

//#region Theme Switch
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

// The day is drawn by src/features/themeSwitch/option_customization.js
const themeSwitch = () => `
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
//#endregion

// The list and the preview are rendered by src/features/contextOdooMenus/option_customization.js
const contextOdooMenus = () => `
    <div class="joorney-cm">
        <div class="joorney-cm-main">
            <label class="joorney-label" for="joorney_contextOdooMenus_new_path" data-i18n="optionsContextMenus_path">Menu path</label>
            <div class="joorney-cm-add">
                <input type="text" class="joorney-input" id="joorney_contextOdooMenus_new_path" placeholder="Lunch / Configuration / Products" autocomplete="off" spellcheck="false" aria-describedby="joorney_contextOdooMenus_new_hint joorney_contextOdooMenus_new_error">
                <button type="button" id="joorney_contextOdooMenus_new_save" class="joorney-btn" data-i18n="options_add">Add</button>
            </div>
            <p class="joorney-error" id="joorney_contextOdooMenus_new_error" role="alert" hidden></p>
            <p class="joorney-help is-small" id="joorney_contextOdooMenus_new_hint" data-i18n="optionsContextMenus_addHint">The menu names shown in Odoo, separated by /.</p>
            <p class="joorney-help is-small" id="joorney_contextOdooMenus_space" role="status" hidden></p>
            <div id="joorney_contextOdooMenus_box">
                <div class="joorney-cm-head">
                    <h2 id="joorney_contextOdooMenus_count"></h2>
                    <div class="joorney-search">
                        ${iconHTML('search')}
                        <input type="search" class="joorney-input" id="joorney_contextOdooMenus_filter" autocomplete="off" spellcheck="false" placeholder="${escapeHTML(t('optionsContextMenus_filterLabel'))}" aria-label="${escapeHTML(t('optionsContextMenus_filterLabel'))}">
                    </div>
                    <div class="joorney-cm-headacts" id="joorney_contextOdooMenus_head_actions"></div>
                </div>
                <p class="joorney-help is-small" id="joorney_contextOdooMenus_filter_note" data-i18n="optionsContextMenus_filterNote" hidden>Clear the filter to reorder.</p>
                <div id="joorney_contextOdooMenus_list"></div>
            </div>
            <div class="joorney-empty" id="joorney_contextOdooMenus_empty" hidden></div>
        </div>
        <aside class="joorney-cm-view" aria-labelledby="joorney-cm-view-title">
            <h2 class="joorney-panel-title" id="joorney-cm-view-title" data-i18n="optionsContextMenus_previewTitle">Preview of the right-click menu</h2>
            <p class="joorney-help is-small" data-i18n="optionsContextMenus_previewHelp">What a right-click shows on an Odoo page.</p>
            <div class="joorney-cm-cascade" id="joorney_contextOdooMenus_preview" role="img"></div>
        </aside>
    </div>
`;

const pinMessage = () => `
    ${[
        {
            setting: 'pinMessageSelfAuthorEnabled',
            icon: 'chat_bubble',
            labelKey: 'optionsPinMessage_selfAuthor',
            helpKey: 'optionsPinMessage_selfAuthorHelp',
        },
        {
            setting: 'pinMessageDefaultShown',
            icon: 'visibility',
            labelKey: 'optionsPinMessage_defaultShown',
            helpKey: 'optionsPinMessage_defaultShownHelp',
        },
    ]
        .map(optHTML)
        .join('')}
    ${popupHelpHTML(t('optionsFeature_behaviourHelp'))}
`;

//#region Ace of Code
const SHORT_HELP = {
    id: TOOL.HOVER,
    setting: 'advancedCodeEditorShortHelp',
    icon: 'subdirectory_arrow_right',
    labelKey: 'optionsAdvancedCodeEditor_shortHelp',
    helpKey: 'optionsAdvancedCodeEditor_shortHelpHelp',
    isNested: true,
};

// `data-scene`: what the sample shows while the tool is pointed at, see option_customization.js
function toolHTML(tool) {
    const { id: scene, setting, icon, labelKey, helpKey, odooVersion, isNested } = tool;
    const id = `joorney_setting_${setting}`;
    const keys = getShortcutLabels(tool).map((label) => `<kbd>${escapeHTML(label)}</kbd>`);
    const help = [t(helpKey), odooVersion && t('optionsAdvancedCodeEditor_beforeVersionHelp', odooVersion)];
    return `
        <div class="joorney-opt${isNested ? ' is-nested' : ''}" data-scene="${escapeHTML(scene)}">
            ${iconHTML(icon)}
            <div>
                <label class="joorney-opt-label" for="${id}">${escapeHTML(t(labelKey))}</label>${keys.join('')}
                <p class="joorney-opt-help" id="${id}_help">${escapeHTML(help.filter(Boolean).join(' '))}</p>
            </div>
            ${switchHTML({ on: false, label: t(labelKey), attributes: `id="${id}" data-setting="${escapeHTML(setting)}" aria-describedby="${id}_help"` })}
        </div>
    `;
}

function toolGroupHTML({ labelKey, tools }) {
    const rows = tools
        .map((id) => TOOLS.find((tool) => tool.id === id))
        .flatMap((tool) => (tool.id === SHORT_HELP.id ? [tool, SHORT_HELP] : [tool]));
    return `
        <div role="group" aria-label="${escapeHTML(t(labelKey))}">
            <h3>${escapeHTML(t(labelKey))}</h3>
            ${rows.map(toolHTML).join('')}
        </div>
    `;
}

function aceExtensionsHTML() {
    const files = new Set(TOOLS.flatMap((tool) => tool.files));
    const links = Array.from(files, (file) => {
        const name = file.match(/ext-(\w+)\.js$/)[1];
        return `<a href="https://github.com/ajaxorg/ace/blob/v${ACE_VERSION}/src/ext/${name}.js" target="_blank" rel="noopener">${name}</a>`;
    });
    return `<p class="joorney-help joorney-ace-credit">${escapeHTML(t('optionsAdvancedCodeEditor_extensions'))} ${links.join(', ')}</p>`;
}

const advancedCodeEditor = () => `
    <style id="joorney_advanced_code_editor_theme_style"></style>
    <div>
        ${optHTML({
            setting: 'advancedCodeEditorAutoStart',
            icon: 'power_settings_new',
            labelKey: 'optionsAdvancedCodeEditor_autoStart',
            helpKey: 'optionsAdvancedCodeEditor_autoStartHelp',
        })}
    </div>
    ${subtitleHTML(t('optionsAdvancedCodeEditor_toolsTitle'), t('optionsAdvancedCodeEditor_toolsHelp'))}
    <div id="joorney_advanced_code_editor_sample" class="joorney-ace-sample" inert></div>
    <div class="joorney-ace-bar">
        <div>
            <label for="joorney_advanced_code_editor_theme">${escapeHTML(t('optionsAdvancedCodeEditor_theme'))}</label>
            <span class="joorney-ace-info">
                <button type="button" class="joorney-icon-btn is-small" aria-label="${escapeHTML(t('optionsAdvancedCodeEditor_themeHelp'))}">?</button>
                <span id="joorney_advanced_code_editor_theme_help" role="tooltip">${escapeHTML(t('optionsAdvancedCodeEditor_themeHelp'))}</span>
            </span>
            <select id="joorney_advanced_code_editor_theme" class="joorney-input" aria-describedby="joorney_advanced_code_editor_theme_help joorney_advanced_code_editor_theme_error">
                ${themeOptionsHTML()}
            </select>
        </div>
        <div>
            <label for="joorney_advanced_code_editor_font_size">${escapeHTML(t('optionsAdvancedCodeEditor_fontSize'))}</label>
            <select id="joorney_advanced_code_editor_font_size" class="joorney-input">
                <option value="0">${escapeHTML(t('optionsAdvancedCodeEditor_sameAsOdoo'))}</option>
                ${FONT_SIZES.map((size) => `<option value="${size}">${size} px</option>`).join('')}
            </select>
        </div>
        <div>
            <label for="joorney_setting_advancedCodeEditorWrap" title="${escapeHTML(t('optionsAdvancedCodeEditor_wrapHelp'))}">${escapeHTML(t('optionsAdvancedCodeEditor_wrap'))}</label>
            ${switchHTML({ on: false, label: t('optionsAdvancedCodeEditor_wrap'), title: t('optionsAdvancedCodeEditor_wrapHelp'), attributes: 'id="joorney_setting_advancedCodeEditorWrap" data-setting="advancedCodeEditorWrap"' })}
        </div>
    </div>
    <p class="joorney-error" id="joorney_advanced_code_editor_theme_error" role="alert" hidden>${iconHTML('error')}<span>${escapeHTML(t('advancedCodeEditor_themeError'))}</span></p>
    <div class="joorney-ace-tools">${TOOL_GROUPS.map(toolGroupHTML).join('')}</div>
    ${aceExtensionsHTML()}
`;
//#endregion

const BLOCKS = {
    advancedCodeEditor,
    awesomeLoading,
    awesomeStyle,
    unfocusApp,
    themeSwitch,
    contextOdooMenus,
    pinMessage,
};

export function settingsBlockHTML(featureID) {
    const block = SHARED_BLOCK[featureID] ?? featureID;
    if (!BLOCKS[block]) return undefined;
    return `<div data-feature-customization="${escapeHTML(block)}">${BLOCKS[block]()}</div>`;
}
