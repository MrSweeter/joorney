import { dispatch, EVENT, NAME } from '../events.js';
import { getExtension } from './ace_extensions.js';
import { resolveName } from './names.js';

const HOVER_CLASS = 'joorney-link-hover';

// Odoo has no record for a method, nor for the value of a field
const isLink = (name) =>
    Boolean(name) && name.kind !== NAME.METHOD && (name.kind !== NAME.VARIABLE || Boolean(name.model));

export function enableLinks(editor) {
    getExtension('ace/ext/linking');
    const { container, $mouseHandler: mouseHandler } = editor;
    const { Range } = window.ace.require('ace/range');
    let link;
    let unmark;
    let hovered;
    let isAddingCursor = false;

    const clear = () => {
        hovered = undefined;
        link = undefined;
        unmark?.();
        unmark = undefined;
    };
    const mark = ({ range }) => {
        const { session } = editor;
        const marker = session.addMarker(Range.fromPoints(range.start, range.end), 'joorney-link', 'text');
        container.classList.add(HOVER_CLASS);
        return () => {
            session.removeMarker(marker);
            container.classList.remove(HOVER_CLASS);
        };
    };

    const onHover = async ({ position }) => {
        const resolving = resolveName(editor, position);
        hovered = resolving;
        const name = await resolving;
        // The mouse went elsewhere, or Ctrl was released, before the answer
        if (hovered !== resolving || name === link) return;
        clear();
        if (!isLink(name)) return;
        hovered = resolving;
        link = name;
        unmark = mark(name);
    };
    const onClick = async ({ position }) => {
        // Or the end of a selection made with Ctrl
        if (isAddingCursor || !editor.selection.isEmpty()) return;
        const name = await resolveName(editor, position);
        if (isLink(name)) dispatch(container, EVENT.OPEN, { kind: name.kind, name: name.name, model: name.model });
    };
    const readAlt = ({ domEvent }) => {
        isAddingCursor = domEvent.altKey;
    };
    // Ace only sees it at the next move of the mouse
    const onKeyup = ({ key }) => {
        if (key === 'Control' || key === 'Meta') clear();
    };

    // Ctrl+click adds a cursor: made by Ace for this case, it then takes Ctrl+Alt+click
    const original = mouseHandler.$enableJumpToDef;
    mouseHandler.$enableJumpToDef = true;
    // First: the event of a link doesn't say it
    editor.on('click', readAlt);
    editor.setOption('enableLinking', true);
    editor.on('linkHover', onHover);
    editor.on('linkHoverOut', clear);
    editor.on('linkClick', onClick);
    window.addEventListener('keyup', onKeyup, true);
    window.addEventListener('blur', clear);
    return () => {
        clear();
        mouseHandler.$enableJumpToDef = original;
        editor.off('click', readAlt);
        editor.setOption('enableLinking', false);
        editor.off('linkHover', onHover);
        editor.off('linkHoverOut', clear);
        editor.off('linkClick', onClick);
        window.removeEventListener('keyup', onKeyup, true);
        window.removeEventListener('blur', clear);
    };
}
