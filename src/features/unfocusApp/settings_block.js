import { noteHTML, settingSwitchesHTML, subtitleHTML } from '../../generic/option_customization.js';
import { escapeHTML } from '../../html_generator.js';
import { t } from '../../utils/i18n.js';
import { iconHTML } from '../../utils/icons.js';
import { SETTING_ROWS } from './setting_rows.js';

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

// The hosts are rendered by option_customization.js
export const settingsBlockHTML = () => `
    ${settingSwitchesHTML(SETTING_ROWS)}
    ${noteHTML(t('optionsFeature_behaviourHelp'))}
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
