import { applyToSessions } from './sessions.js';

export function applyTheme(editor, theme) {
    const original = editor.getTheme();
    editor.setTheme(`ace/theme/${theme}`);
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
