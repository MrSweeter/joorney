import { escapeHTML, stringToHTML } from '../../html_generator.js';
import { StorageSync } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import configuration from './configuration.js';
import { getShortcutLabels } from './shortcuts.js';
import { themeOptionsHTML } from './theme_options.js';
import { FONT_SIZES } from './tools.js';

const MARGIN = 4;

const getHelp = (tool) => [t(tool.helpKey), getShortcutLabels(tool).join(', ')].filter(Boolean).join('\n');

const switchHTML = ({ setting, labelKey, helpKey, shortcuts }) => `
    <label title="${escapeHTML(getHelp({ helpKey, shortcuts }))}">
        <span>${escapeHTML(t(labelKey))}</span>
        <input type="checkbox" role="switch" data-setting="${escapeHTML(setting)}" />
    </label>`;

const selectHTML = ({ setting, labelKey, helpKey, optionsHTML }) => `
    <label${helpKey ? ` title="${escapeHTML(t(helpKey))}"` : ''}>
        <span>${escapeHTML(t(labelKey))}</span>
        <select data-setting="${escapeHTML(setting)}">
            ${optionsHTML}
        </select>
    </label>`;

const menuHTML = (tools) => `
    <div class="joorney-status-menu" popover="auto" tabindex="-1" role="dialog" aria-label="${escapeHTML(t('optionsAdvancedCodeEditor_toolsTitle'))}">
        ${tools.map(switchHTML).join('')}
        <hr />
        ${switchHTML({
            setting: 'advancedCodeEditorWrap',
            labelKey: 'optionsAdvancedCodeEditor_wrap',
            helpKey: 'optionsAdvancedCodeEditor_wrapHelp',
        })}
        ${switchHTML({
            setting: 'advancedCodeEditorShortHelp',
            labelKey: 'optionsAdvancedCodeEditor_shortHelp',
            helpKey: 'optionsAdvancedCodeEditor_shortHelpHelp',
        })}
        ${selectHTML({
            setting: 'advancedCodeEditorTheme',
            labelKey: 'optionsAdvancedCodeEditor_theme',
            helpKey: 'optionsAdvancedCodeEditor_themeHelp',
            optionsHTML: themeOptionsHTML(),
        })}
        ${selectHTML({
            setting: 'advancedCodeEditorFontSize',
            labelKey: 'optionsAdvancedCodeEditor_fontSize',
            optionsHTML: `
                <option value="0">${escapeHTML(t('optionsAdvancedCodeEditor_sameAsOdoo'))}</option>
                ${FONT_SIZES.map((size) => `<option value="${size}">${size} px</option>`).join('')}`,
        })}
    </div>`;

function readControl(control) {
    if (control.type === 'checkbox') return control.checked;
    return typeof configuration.defaultSettings[control.dataset.setting] === 'number'
        ? Number(control.value)
        : control.value;
}

/**
 * Menu of the line above an editor: the switches of the options page, one click away from the code.
 * @param {HTMLButtonElement} button opens and closes it
 * @param {object} options
 * @param {object[]} options.tools the ones to show
 * @param {(setting: object) => Promise<void>} options.onChange saves and applies {key: value}
 * @param {() => void} options.onEscape
 */
export function createToolsMenu(button, { tools, onChange, onEscape }) {
    const menu = stringToHTML(menuHTML(tools));
    const controls = [...menu.querySelectorAll('[data-setting]')];
    let opened;
    // The browser handles the click outside, and the second click on the button
    button.popoverTargetElement = menu;

    const fill = async () => {
        const settings = await StorageSync.get(configuration.defaultSettings);
        for (const control of controls) {
            const value = settings[control.dataset.setting];
            if (control.type === 'checkbox') control.checked = value;
            else control.value = String(value);
        }
    };

    // Removed with its editor (record closed, dialog left), an open menu says nothing: Esc must go back to Odoo
    const isOpen = () => {
        if (menu.matches(':popover-open')) return true;
        opened?.abort();
        return false;
    };

    const place = () => {
        if (!isOpen()) return;
        const { top, bottom, right } = button.getBoundingClientRect();
        const { clientWidth, clientHeight } = document.documentElement;
        const below = clientHeight - bottom;
        const isBelow = below >= menu.scrollHeight + MARGIN || below >= top;
        Object.assign(menu.style, {
            right: `${Math.max(MARGIN, Math.min(clientWidth - right, clientWidth - menu.offsetWidth - MARGIN))}px`,
            top: isBelow ? `${bottom}px` : 'auto',
            bottom: isBelow ? 'auto' : `${clientHeight - top}px`,
            maxHeight: `${(isBelow ? below : top) - MARGIN}px`,
        });
    };

    const onKeydown = (event) => {
        if (event.key !== 'Escape' || !isOpen()) return;
        // Odoo would close the dialog around the editor, and Ace its full screen
        event.preventDefault();
        event.stopPropagation();
        menu.hidePopover();
        onEscape();
    };

    menu.addEventListener('toggle', ({ newState }) => {
        opened?.abort();
        if (newState !== 'open') return;
        opened = new AbortController();
        const { signal } = opened;
        // On the window: the focus may be back in the editor
        window.addEventListener('keydown', onKeydown, { capture: true, signal });
        window.addEventListener('scroll', place, { capture: true, passive: true, signal });
        window.addEventListener('resize', place, { signal });
        place();
        menu.focus({ preventScroll: true });
        fill();
    });

    // The line keeps the focus in the editor on a mouse press, which would block the lists
    for (const name of ['mousedown', 'click', 'input']) menu.addEventListener(name, (event) => event.stopPropagation());
    menu.addEventListener('change', async (event) => {
        event.stopPropagation();
        const control = event.target;
        await onChange({ [control.dataset.setting]: readControl(control) });
        if (!isOpen()) return;
        // What is really saved, after an error
        await fill();
        // The line moves with the full screen, which also gives the focus to the editor
        place();
        if (!menu.contains(document.activeElement)) control.focus({ preventScroll: true });
    });
    return menu;
}
