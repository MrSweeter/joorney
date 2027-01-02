import { dispatch, EVENT } from '../events.js';
import { addCommands } from './commands.js';

const FULL_SCREEN_CLASS = 'joorney-full-screen';

/**
 * @param {{labels: {toggleFullScreen: string, leaveFullScreen: string}}} settings names of the commands in the palette
 */
export function enableFullScreen(editor, { labels }) {
    const { container } = editor;
    let leave;

    const enter = () => {
        // The height follows the code when Odoo gives a maximum number of lines
        const maxLines = editor.getOption('maxLines');
        editor.setOption('maxLines', undefined);
        container.classList.add(FULL_SCREEN_CLASS);
        // Only now: otherwise Esc is for Odoo. The popup and the search have their own, which come first
        const restoreCommands = addCommands(editor, [
            {
                name: 'leaveFullScreen',
                description: labels.leaveFullScreen,
                bindKey: { win: 'Esc', mac: 'Esc' },
                exec: toggle,
                readOnly: true,
            },
        ]);
        return () => {
            restoreCommands();
            container.classList.remove(FULL_SCREEN_CLASS);
            editor.setOption('maxLines', maxLines);
        };
    };
    const toggle = () => {
        if (leave) {
            leave();
            leave = undefined;
        } else {
            leave = enter();
        }
        editor.resize(true);
        dispatch(container, EVENT.STATE, { isFullScreen: Boolean(leave) });
        editor.focus();
    };

    const restoreCommands = addCommands(editor, [
        { name: 'toggleFullScreen', description: labels.toggleFullScreen, exec: toggle, readOnly: true },
    ]);
    container.addEventListener(EVENT.TOGGLE_FULL_SCREEN, toggle);
    return () => {
        if (leave) toggle();
        container.removeEventListener(EVENT.TOGGLE_FULL_SCREEN, toggle);
        restoreCommands();
    };
}
