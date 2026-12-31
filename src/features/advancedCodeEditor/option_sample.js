import { escapeHTML, generateStatusLine } from '../../html_generator.js';
import { Runtime } from '../../utils/browser.js';
import { t } from '../../utils/i18n.js';
import {
    SAMPLE_COMPLETIONS,
    SAMPLE_CURSOR,
    SAMPLE_FIELD,
    SAMPLE_LINES,
    SAMPLE_PALETTE,
    SAMPLE_SEARCH,
} from './sample_code.js';
import { THEME, TOOL } from './tools.js';

/**
 * A picture of an editor in Joorney mode, for the options page: Ace itself is only in Odoo. It has the class names of
 * Ace, for its themes to color it.
 */

// The two themes of Odoo, not downloaded: their colors are in options/css/feature/advanced_code_editor.css
export const ODOO_THEME_STYLES = {
    [THEME.ODOO]: { cssClass: 'ace-tm', isDark: false },
    [THEME.MONOKAI]: { cssClass: 'ace-monokai', isDark: true },
};

const DEFAULT_FONT_SIZE = 12;
const OUTLINED = 'is-outlined';

//#region Code
function tokenHTML(token) {
    if (typeof token === 'string') return escapeHTML(token);
    if (token.link) return `<span class="joorney-ace-link">${escapeHTML(token.link)}</span>`;
    const [type, text] = token;
    const classes = type.split('.').map((name) => `ace_${name}`);
    return `<span class="${classes.join(' ')}">${escapeHTML(text)}</span>`;
}

function lineHTML(tokens, index) {
    const isActive = index + 1 === SAMPLE_CURSOR.line;
    return `
        <div class="joorney-ace-line">
            <span class="ace_gutter"><span class="joorney-ace-number${isActive ? ' ace_gutter-active-line' : ''}">${index + 1}</span></span>
            <span class="joorney-ace-text">${isActive ? '<span class="ace_marker-layer"><span class="ace_active-line"></span></span>' : ''}<span class="joorney-ace-code">${tokens.map(tokenHTML).join('')}${isActive ? '<span class="ace_cursor"></span>' : ''}</span></span>
        </div>`;
}

const editorHTML = ({ cssClass, isDark }, isWrapped) => `
    <div class="ace_editor ${escapeHTML(cssClass)}${isDark ? ' ace_dark' : ''}${isWrapped ? ' is-wrapped' : ''}">
        <div class="ace_gutter joorney-ace-gutter"></div>
        ${SAMPLE_LINES.map(lineHTML).join('')}
    </div>`;
//#endregion

function createLine(settings, scene) {
    const line = generateStatusLine({ name: 'joorney_advanced_code_editor_sample_line' });
    line.classList.add('joorney-editor-mode', 'joorney-status-on');
    const hasPopup = settings.advancedCodeEditorSuggestions || settings.advancedCodeEditorSnippets;
    line.querySelector('img').src = Runtime.getURL('images/icon_128.svg');
    line.querySelector('.joorney-status-toggle > span').textContent = hasPopup
        ? t('advancedCodeEditor_lineOnSuggestions')
        : t('advancedCodeEditor_lineOn');

    const position = line.querySelector('.joorney-status-info');
    if (settings.advancedCodeEditorStatusBar) {
        position.textContent = t(
            'advancedCodeEditor_position',
            String(SAMPLE_CURSOR.line),
            String(SAMPLE_CURSOR.column)
        );
    }
    position.classList.toggle(OUTLINED, scene === TOOL.STATUS_BAR);

    const menu = line.querySelector('.joorney-status-menu-toggle');
    menu.textContent = t('optionsAdvancedCodeEditor_toolsTitle');
    menu.hidden = false;

    const fullScreen = line.querySelector('.joorney-status-action');
    fullScreen.textContent = t('advancedCodeEditor_fullScreen');
    fullScreen.hidden = !settings.advancedCodeEditorFullScreen;
    fullScreen.classList.toggle(OUTLINED, scene === TOOL.FULL_SCREEN);
    return line;
}

//#region What a tool shows over the code
function completionsHTML(settings, scene) {
    const { typed, variables, snippets } = SAMPLE_COMPLETIONS;
    const shownVariables = settings.advancedCodeEditorSuggestions ? variables : [];
    const shownSnippets = settings.advancedCodeEditorSnippets ? snippets : [];
    const items = [
        ...shownVariables.map((name) => ({ name, meta: 'variable' })),
        ...shownSnippets.map((name) => ({ name, meta: 'snippet' })),
    ];
    if (!items.length) return '';
    const selected = scene === TOOL.SNIPPETS && shownSnippets.length ? shownVariables.length : 0;
    const itemHTML = ({ name, meta }, index) =>
        `<div${index === selected ? ' class="is-selected"' : ''}><b>${escapeHTML(typed)}</b>${escapeHTML(name.slice(typed.length))}<i>${meta}</i></div>`;
    return `<div class="joorney-ace-over joorney-ace-completions" data-under="cursor">${items.map(itemHTML).join('')}</div>`;
}

function hoverHTML({ advancedCodeEditorHover: isOn, advancedCodeEditorShortHelp: isShort }) {
    if (!isOn) return '';
    const { title, code, type, rows } = SAMPLE_FIELD;
    const shown = rows.filter(({ isUsual }) => !(isShort && isUsual));
    const rowHTML = ({ name, value }) =>
        `<span class="joorney-hover-type">${escapeHTML(name)}</span><span>${escapeHTML(value)}</span>`;
    return `
        <div class="joorney-ace-over joorney-ace-tooltip" data-under="link">
            <div class="joorney-hover">
                <div class="joorney-hover-title">${escapeHTML(title)}</div>
                <div class="joorney-hover-code">${escapeHTML(code)} <span class="joorney-hover-type">${escapeHTML(type)}</span></div>
                <div class="joorney-hover-rows joorney-hover-code">${shown.map(rowHTML).join('')}</div>
            </div>
        </div>`;
}

function searchHTML({ advancedCodeEditorSearch: isOn }) {
    if (!isOn) return '';
    const { text, buttons, count } = SAMPLE_SEARCH;
    const cells = [...buttons, count].map((label) => `<span>${escapeHTML(label)}</span>`);
    return `<div class="joorney-ace-over joorney-ace-search"><span class="joorney-ace-input">${escapeHTML(text)}</span>${cells.join('')}</div>`;
}

// Ace puts it at the top of the whole page, not of the editor
function paletteHTML({ advancedCodeEditorPalette: isOn }) {
    if (!isOn) return '';
    const { text, commands } = SAMPLE_PALETTE;
    const commandHTML = ([name, shortcut], index) =>
        `<div${index ? '' : ' class="is-selected"'}>${escapeHTML(name)}<i>${escapeHTML(shortcut)}</i></div>`;
    return `<div class="joorney-ace-shade"><div class="joorney-ace-over joorney-ace-palette"><div class="joorney-ace-input">${escapeHTML(text)}</div>${commands.map(commandHTML).join('')}</div></div>`;
}

// The tools without an entry show their place on the line, or on the code
const OVERLAYS = {
    [TOOL.SUGGESTIONS]: completionsHTML,
    [TOOL.SNIPPETS]: completionsHTML,
    [TOOL.HOVER]: hoverHTML,
    [TOOL.SEARCH]: searchHTML,
    [TOOL.PALETTE]: paletteHTML,
};

const ANCHORS = { cursor: '.ace_cursor', link: '.joorney-ace-link' };

// Like Ace: under its word, moved to the left when there is no room
function placeOverlay(element) {
    const overlay = element.querySelector('[data-under]');
    if (!overlay) return;
    const box = element.getBoundingClientRect();
    const anchor = element.querySelector(ANCHORS[overlay.dataset.under]).getBoundingClientRect();
    const left = Math.max(0, Math.min(anchor.left - box.left, box.width - overlay.offsetWidth));
    Object.assign(overlay.style, { left: `${left}px`, top: `${anchor.bottom - box.top + 1}px` });
}
//#endregion

/**
 * @param {HTMLElement} element
 * @param {object} settings the ones of the feature
 * @param {string} scene TOOL to show
 * @param {{cssClass: string, isDark: boolean}} themeStyle
 */
export function drawSample(element, settings, scene, themeStyle) {
    element.style.setProperty(
        '--joorney-ace-font-size',
        `${settings.advancedCodeEditorFontSize || DEFAULT_FONT_SIZE}px`
    );
    element.classList.toggle('is-dark', themeStyle.isDark);
    element.innerHTML = `${editorHTML(themeStyle, settings.advancedCodeEditorWrap)}${OVERLAYS[scene]?.(settings, scene) ?? ''}`;
    element.prepend(createLine(settings, scene));
    element
        .querySelector('.joorney-ace-link')
        .classList.toggle('is-link', scene === TOOL.LINKS && settings.advancedCodeEditorLinks);
    placeOverlay(element);
}
