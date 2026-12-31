import { escapeHTML } from '../../html_generator.js';
import { t } from '../../utils/i18n.js';
import { THEMES } from './themes.js';
import { THEME } from './tools.js';

// The dark theme of Odoo's own editors
const getLabel = ({ id, label }) => (id === THEME.MONOKAI ? t('optionsAdvancedCodeEditor_themeOdooDark') : label);

const groupHTML = (label, isDark) => `
    <optgroup label="${escapeHTML(label)}">
        ${THEMES.filter((theme) => theme.isDark === isDark)
            .map((theme) => `<option value="${theme.id}">${escapeHTML(getLabel(theme))}</option>`)
            .join('')}
    </optgroup>`;

/**
 * Options of the Theme list, in the options page and in the Tools menu.
 */
export const themeOptionsHTML = () => `
    <option value="${THEME.ODOO}">${escapeHTML(t('optionsAdvancedCodeEditor_sameAsOdoo'))}</option>
    ${groupHTML(t('optionsAdvancedCodeEditor_themesLight'), false)}
    ${groupHTML(t('optionsAdvancedCodeEditor_themesDark'), true)}`;
