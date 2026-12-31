import { dispatch, EVENT } from '../events.js';
import { TOOL } from '../tools.js';
import { enableCompletion } from './completion.js';

/**
 * Runs in the page, next to Odoo's own scripts: no extension API here. The files of lib/ace are only there for the tools that
 * are on.
 */

/**
 * Each part starts and stops alone.
 * `read` gives the part's own settings, falsy when it is off: the part only restarts when they change.
 * `enable` returns how to go back to the standard editor.
 */
const PARTS = [{ read: ({ tools }) => tools.has(TOOL.SUGGESTIONS), enable: enableCompletion }];

// Editor -> running parts, each with the settings it started with and how to undo it
const runningParts = new WeakMap();

/**
 * @param {{version: string, tools: Set<string>}} [settings] none for the standard editor
 */
function updateEditor(editor, settings) {
    const running = runningParts.get(editor) ?? new Map();
    runningParts.set(editor, running);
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

document.addEventListener(EVENT.TOGGLE, (event) => {
    const editor = event.target.env?.editor;
    if (!editor) return;

    const { enabled, version, tools } = JSON.parse(event.detail);
    updateEditor(editor, enabled ? { version, tools: new Set(tools) } : undefined);
    // The line may be a new one since the start (navigation while the files were loading)
    dispatch(editor.container, EVENT.STATE);
    editor.focus();
});
