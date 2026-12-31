import { dispatch, EVENT } from '../events.js';
import { THEME, TOOL } from '../tools.js';
import { takeSharedExtensions } from './ace_extensions.js';
import { enablePalette, enableSearch } from './commands.js';
import { enableCompletion } from './completion.js';
import { applyFontSize, applyTheme, applyWrap } from './display.js';
import { enableFullScreen } from './full_screen.js';
import { enableHover } from './hover.js';
import { enableLinks } from './links.js';
import { enableStatusBar } from './status_bar.js';

/**
 * Runs in the page, next to Odoo's own scripts: no extension API here. The files of lib/ace are only there for the tools that
 * are on.
 */

const hasTool = (id) => (settings) => settings.tools.has(id);

/**
 * Each part starts and stops alone: a change made in the Tools menu must not close the search nor the full screen.
 * `read` gives the part's own settings, falsy when it is off: the part only restarts when they change.
 * `enable` returns how to go back to the standard editor.
 */
const PARTS = [
    {
        read: ({ display }) => display.theme !== THEME.ODOO && display.theme,
        enable: (editor, { display }) => applyTheme(editor, display.theme),
    },
    {
        read: ({ display }) => display.fontSize,
        enable: (editor, { display }) => applyFontSize(editor, display.fontSize),
    },
    { read: ({ display }) => display.wrap, enable: applyWrap },
    {
        // One popup for both
        read: ({ tools }) => [TOOL.SUGGESTIONS, TOOL.SNIPPETS].filter((id) => tools.has(id)).join(),
        enable: enableCompletion,
    },
    { read: hasTool(TOOL.SEARCH), enable: enableSearch },
    { read: hasTool(TOOL.PALETTE), enable: enablePalette },
    { read: hasTool(TOOL.STATUS_BAR), enable: enableStatusBar },
    { read: hasTool(TOOL.LINKS), enable: enableLinks },
    {
        read: ({ tools, display }) => tools.has(TOOL.HOVER) && (display.shortHelp ? 'short' : 'full'),
        enable: (editor, { display }) => enableHover(editor, { isShort: display.shortHelp }),
    },
    { read: hasTool(TOOL.FULL_SCREEN), enable: enableFullScreen },
];

// Editor -> running parts, each with the settings it started with and how to undo it
const runningParts = new WeakMap();

/**
 * @param {{version: string, tools: Set<string>, display: object, labels: object}} [settings] none for the standard editor
 */
function updateEditor(editor, settings) {
    if (!runningParts.has(editor)) {
        runningParts.set(editor, new Map());
        // By Odoo, once the record is closed: some parts are on the page, not in the editor
        editor.on('destroy', () => updateEditor(editor));
    }
    const running = runningParts.get(editor);
    for (const part of PARTS) {
        const value = settings && part.read(settings);
        const current = running.get(part);
        if (current ? current.value === value : !value) continue;
        current?.restore();
        running.delete(part);
        if (!value) continue;
        try {
            running.set(part, { value, restore: part.enable(editor, settings) });
        } catch (error) {
            // One tool missing is better than none
            console.warn('[Joorney]', part.enable.name, error);
        }
    }
}

document.addEventListener(EVENT.LOADED, (event) => takeSharedExtensions(JSON.parse(event.detail).files));

document.addEventListener(EVENT.TOGGLE, (event) => {
    const editor = event.target.env?.editor;
    if (!editor) return;

    const { enabled, hasFocus, version, tools, display, labels } = JSON.parse(event.detail);
    updateEditor(editor, enabled ? { version, display, labels, tools: new Set(tools) } : undefined);
    // The line may be a new one since the start (navigation while the files were loading)
    dispatch(editor.container, EVENT.STATE);
    if (hasFocus) editor.focus();
});
