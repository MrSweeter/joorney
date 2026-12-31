import { isViewEditor } from '../editors.js';
import { SCORE_ODOO } from './completions.js';
import { CONTEXT } from './context.js';
import { getContextAt, isInText, isServerActionCode, isValueExpression } from './python_editor.js';
import { getPythonSnippets, getXMLSnippets, toPreview } from './snippets.js';
import { isXML } from './xml_completer.js';
import { getXMLContext, XML_CONTEXT } from './xml_context.js';

// Below the names of Odoo, above the HTML tags
const SCORE_SNIPPET = SCORE_ODOO - 0.5;

const toSnippetCompletions = (snippets, range) =>
    snippets.map(({ name, content }) => ({
        caption: name,
        snippet: content,
        meta: 'snippet',
        score: SCORE_SNIPPET,
        docText: toPreview(content),
        range,
    }));

function getPythonCompletions(editor, session, position) {
    if (!isServerActionCode(editor) || isInText(session, position)) return [];
    if (getContextAt(session, position).type !== CONTEXT.NAME) return [];
    const lineBefore = session.getLine(position.row).slice(0, position.column);
    return toSnippetCompletions(getPythonSnippets(lineBefore, isValueExpression(editor)));
}

function getXMLCompletions(editor, session, position) {
    if (!isViewEditor(editor.container)) return [];
    const context = getXMLContext(session.getValue(), session.doc.positionToIndex(position));
    if (context.type !== XML_CONTEXT.TAG) return [];
    // From the "<" already typed: the snippet has its own
    const start = { row: position.row, column: position.column - context.prefix.length - 1 };
    return toSnippetCompletions(getXMLSnippets(context.parents), { start, end: position });
}

/**
 * Ace's own completer isn't used: it asks the server for a file of generic snippets that Odoo doesn't have.
 */
export function createSnippetCompleter(editor) {
    return {
        id: 'joorneySnippetCompleter',
        get triggerCharacters() {
            return isXML(editor.session) ? ['<'] : [];
        },
        getCompletions(_editor, session, position, _prefix, callback) {
            const getCompletions = isXML(session) ? getXMLCompletions : getPythonCompletions;
            callback(null, getCompletions(editor, session, position));
        },
    };
}
