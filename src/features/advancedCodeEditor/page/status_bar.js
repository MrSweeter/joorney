import { dispatch, EVENT } from '../events.js';

// Not Ace's statusbar extension: it counts the lines from 0 and can't be removed
export function enableStatusBar(editor) {
    let frame;
    const update = () => {
        frame = undefined;
        const { row, column } = editor.getCursorPosition();
        const position = {
            line: row + 1,
            column: column + 1,
            selected: editor.getSelectedText().length,
            cursors: editor.selection.rangeCount || 1,
        };
        dispatch(editor.container, EVENT.STATE, { position });
    };
    // The selection changes several times per key
    const schedule = () => {
        frame ??= requestAnimationFrame(update);
    };
    schedule();
    editor.on('changeSelection', schedule);
    editor.on('changeSession', schedule);
    return () => {
        cancelAnimationFrame(frame);
        editor.off('changeSelection', schedule);
        editor.off('changeSession', schedule);
    };
}
