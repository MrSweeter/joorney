import { getExtension } from './ace_extensions.js';

/**
 * @param {object[]} commands added, or replacing Ace's command of the same name
 * @param {string[]} [removed] names of the commands to hide
 * @returns {() => void} back to the previous commands
 */
export function addCommands(editor, commands, removed = []) {
    const names = commands.map(({ name }) => name);
    const originals = [...names, ...removed].map((name) => editor.commands.commands[name]).filter(Boolean);
    for (const { name } of originals) editor.commands.removeCommand(name);
    editor.commands.addCommands(commands);
    return () => {
        for (const name of names) editor.commands.removeCommand(name);
        editor.commands.addCommands(originals);
    };
}

// Same shortcut and name as Ace's
const withExec = (editor, execs) =>
    Object.entries(execs).flatMap(([name, exec]) => {
        const original = editor.commands.commands[name];
        return original ? [{ ...original, exec }] : [];
    });

export function enableSearch(editor) {
    const { Search } = getExtension('ace/ext/searchbox');
    const restore = addCommands(
        editor,
        withExec(editor, { find: () => Search(editor), replace: () => Search(editor, true) })
    );
    return () => {
        editor.searchBox?.hide();
        restore();
    };
}

export function enablePalette(editor) {
    const { prompt } = getExtension('ace/ext/prompt');
    return addCommands(
        editor,
        withExec(editor, {
            openCommandPalette: () => prompt(editor, { $type: 'commands' }),
            gotoline: () => prompt(editor, { $type: 'gotoLine' }),
        }),
        // They need files that Odoo doesn't have
        ['modeSelect', 'showSettingsMenu']
    );
}
