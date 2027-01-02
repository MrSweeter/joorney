import { applyToSessions } from './sessions.js';

/**
 * @param {{theme: string, themeStyle?: {cssClass: string, cssText: string, isDark: boolean}}} display `themeStyle` for a
 *      theme that Odoo doesn't have
 */
export function applyTheme(editor, { theme, themeStyle }) {
    const original = editor.getTheme();
    const name = `ace/theme/${theme}`;
    // As a module of Ace: its popups ask for the theme of the editor by its name
    if (themeStyle) {
        window.ace.define(name, ['require', 'exports', 'module'], (_require, exports) => {
            Object.assign(exports, themeStyle);
        });
    }
    editor.setTheme(name);
    return () => editor.setTheme(original);
}

export function applyFontSize(editor, fontSize) {
    const original = editor.getFontSize();
    editor.setFontSize(fontSize);
    return () => editor.setFontSize(original);
}

export function applyWrap(editor) {
    return applyToSessions(editor, (session) => {
        const original = session.getOption('wrap');
        session.setOption('wrap', true);
        return () => session.setOption('wrap', original);
    });
}
