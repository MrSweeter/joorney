import { NAME } from '../events.js';
import { CONTEXT, getCompletionContext } from './context.js';
import { getTextAt, isTarget } from './python_reader.js';
import { getXMLContext, XML_CONTEXT } from './xml_context.js';
import { isExpression, isFieldName } from './xml_names.js';
import { getExpressionPath, getSubViewPath, getViewScope } from './xml_scope.js';

/**
 * Which name of Odoo is at an offset of the code, from what the suggestions know. What it leads to is still to be asked.
 * @typedef {{kind: string, name: string, start: number, end: number, model?: string, path?: string[],
 *      others?: object[]}} Name `start` and `end` are offsets. Without `model`, it is the one of the action or of the view,
 *      `path` are the fields crossed from it. `others`: see getCompletionContext()
 */

const WORD = /\w/;
const DOTTED_WORD = /[\w.]/;
const XML_ID = /^\w+\.\w+$/;

function getWord(text, offset, char) {
    let start = offset;
    let end = offset;
    while (start > 0 && char.test(text[start - 1])) start--;
    while (end < text.length && char.test(text[end])) end++;
    return { name: text.slice(start, end), start, end };
}

//#region Python
const MODEL_KEY = /\benv\s*\[\s*$/;
const REF_CALL = /\bref\(\s*$/;
const MODEL = /^[\w.]+$/;
// Where a name gets its value: what it held before would be wrong. isTarget() finds the others
const VALUE_AFTER = /^\s*:?=(?!=)/;
const VALUE_BEFORE = /\blambda\b[^:]*$|\b(?:class|def)\s+$|\bimport\s+(?:\w+\s*,\s*)*$/;

function readPythonText(code, { text, start, end }) {
    const name = text.slice(1, -1);
    const word = { name, start: start + 1, end: end - 1 };
    const before = code.slice(0, start);
    if (MODEL_KEY.test(before) && MODEL.test(name)) return { ...word, kind: NAME.MODEL };
    return REF_CALL.test(before) && XML_ID.test(name) ? { ...word, kind: NAME.XML_ID } : undefined;
}

/**
 * @param {string} code of a server action
 * @param {number} offset
 * @returns {Name|undefined}
 */
export function readPythonName(code, offset) {
    const text = getTextAt(code, offset);
    if (text) return readPythonText(code, text);

    const word = getWord(code, offset, WORD);
    if (!word.name || /^\d/.test(word.name)) return undefined;
    const before = code.slice(0, word.start);
    const after = code.slice(word.end);
    const isMember = before.trimEnd().endsWith('.');
    if (isMember) {
        const { type, ...value } = getCompletionContext(code.slice(0, word.end), after);
        if (type === CONTEXT.RECORD) return { ...word, kind: NAME.FIELD_OR_METHOD, ...value };
    } else if (VALUE_AFTER.test(after) || VALUE_BEFORE.test(before) || isTarget(code, word.start)) return undefined;

    const { type, ...value } = getCompletionContext(`${code.slice(0, word.end)}.`, after);
    return type === CONTEXT.RECORD ? { ...word, kind: NAME.VARIABLE, ...value } : undefined;
}
//#endregion

//#region Views
function readButtonName(text, offset, { attributes }, place) {
    // "%(module.action)d", before Odoo replaces it with an id
    const word = getWord(text, offset, DOTTED_WORD);
    if (attributes.type !== 'action') return { ...word, kind: NAME.METHOD, ...place };
    if (/^\d+$/.test(word.name)) return { ...word, kind: NAME.ACTION };
    return XML_ID.test(word.name) ? { ...word, kind: NAME.XML_ID } : undefined;
}

/**
 * @param {string} text of a view
 * @param {number} offset
 * @returns {Name|undefined}
 */
export function readXMLName(text, offset) {
    const word = getWord(text, offset, WORD);
    // The path of a field is read up to it
    const context = getXMLContext(text, word.end);
    if (!word.name || context.type !== XML_CONTEXT.VALUE) return undefined;

    const { tag, attribute, parents } = context;
    const path = getSubViewPath(parents);
    const scope = getViewScope(parents);
    if (attribute === 'groups') {
        const group = getWord(text, offset, DOTTED_WORD);
        return XML_ID.test(group.name) ? { ...group, kind: NAME.XML_ID } : undefined;
    }
    if (tag === 'button' && attribute === 'name') return readButtonName(text, offset, context, { path, scope });
    if (isFieldName(tag, attribute)) return { ...word, kind: NAME.FIELD, path, scope };
    if (!isExpression(attribute)) return undefined;
    const fieldPath = getExpressionPath(context, path);
    return fieldPath && { ...word, kind: NAME.FIELD, path: fieldPath, scope };
}
//#endregion
