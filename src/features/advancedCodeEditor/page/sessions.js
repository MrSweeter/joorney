/**
 * The website editor gives another session to the same editor for each file: what depends on the document is applied to
 * each of them.
 * @param {(session: object) => (() => void)|undefined} apply returns how to undo it
 * @returns {() => void} undo it for every session
 */
export function applyToSessions(editor, apply) {
    const restores = new Map();
    const applyToCurrent = () => {
        if (editor.session && !restores.has(editor.session)) restores.set(editor.session, apply(editor.session));
    };
    applyToCurrent();
    editor.on('changeSession', applyToCurrent);
    return () => {
        editor.off('changeSession', applyToCurrent);
        for (const restore of restores.values()) restore?.();
    };
}
