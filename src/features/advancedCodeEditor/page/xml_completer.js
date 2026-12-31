import { isStudioView, isViewForm } from '../editors.js';
import { DATA } from '../events.js';
import {
    SCORE_ODOO,
    toCompletions,
    toFieldCompletions,
    toMethodCompletions,
    toRankedCompletions,
} from './completions.js';
import { getCSSClasses, getFieldWidgets, getStudioView, getViewWidgets, requestData } from './page_data.js';
import { getXMLContext, XML_CONTEXT } from './xml_context.js';
import {
    getAllViewAttributes,
    getViewAttributes,
    getViewTags,
    getViewValues,
    isExpression,
    isFieldName,
    POSITION,
    VIEW_ROOTS,
} from './xml_names.js';
import { getExpressionPath, getSubViewPath, getViewScope } from './xml_scope.js';

const TRIGGERS = ['<', '/', ' ', '"', "'", '.', ',', '!'];
const SCORE_LOW = SCORE_ODOO - 1;
// Named to be called by a button. More than what Ace takes off for a distant match
const BUTTON_METHOD = /^(action|button)_/;
const SCORE_BUTTON_METHOD = 1000;
// Last word of a value: classes are separated by spaces, groups by commas
const LAST_CLASS = /\S*$/;
const LAST_GROUP = /[^,!\s]*$/;
const LAST_WORD = /\w*$/;
// The only part of what is typed that Ace filters on: "group_user" for "base.group_user"
const ACE_WORD = /[\w$\-\u00A2-\u2000\u2070-\uFFFF]*$/;
// "t-att-" and "t-attf-": the name of the attribute they set is still to be typed
const isUnfinishedName = (name) => name.endsWith('-');

export const isXML = (session) => /^ace\/mode\/(xml|qweb)$/.test(session.getMode().$id);

/**
 * @returns {{model?: string, viewType?: string}|undefined} undefined when the document isn't a view. Without them, the
 *      content script finds them from the form
 */
export function getEditedView(element) {
    if (isStudioView(element)) return getStudioView();
    return isViewForm(element) ? {} : undefined;
}

//#region Insertion
function insertAttributeValue(editor, { value }) {
    if (isUnfinishedName(value)) return;
    const { row, column } = editor.getCursorPosition();
    if (editor.session.getLine(row)[column] === '=') return;
    editor.session.insert({ row, column }, '=""');
    editor.selection.moveTo(row, column + 2);
}

function insertTagEnd(editor) {
    const { row, column } = editor.getCursorPosition();
    if (editor.session.getLine(row)[column] !== '>') editor.session.insert({ row, column }, '>');
}
//#endregion

//#region Views
async function getFields(element, view, path) {
    const { fields } = await requestData(element, { kind: DATA.FIELDS, ...view, path });
    return fields ?? {};
}

async function getWidgets(element, view, path, { tag, attributes, parents }) {
    if (tag === 'widget') return toCompletions(getViewWidgets(), 'widget');
    const fields = await getFields(element, view, path);
    const viewType = parents.findLast((parent) => VIEW_ROOTS.has(parent.tag))?.tag;
    const type = fields[attributes.name]?.type;
    return getFieldWidgets(type, viewType).map(({ name, label, isTyped }) => {
        const isForType = type && isTyped;
        const [completion] = toCompletions([name], isForType ? type : 'widget', isForType ? SCORE_ODOO : SCORE_LOW);
        return { ...completion, docText: label };
    });
}

async function getViewValueCompletions(element, editedView, context, version) {
    const { tag, attribute, parents } = context;
    const view = { ...editedView, scope: getViewScope(parents) };
    const path = getSubViewPath(parents);
    if (attribute === 'class') return { word: LAST_CLASS, completions: toCompletions(getCSSClasses(), 'class') };
    if (attribute === 'groups') {
        const { names = [] } = await requestData(element, { kind: DATA.GROUPS });
        return { word: LAST_GROUP, completions: toCompletions(names, 'group') };
    }
    if (attribute === 'widget' || (tag === 'widget' && attribute === 'name')) {
        return { completions: await getWidgets(element, view, path, context) };
    }
    if (tag === 'button' && attribute === 'name') {
        // The name of an action is its id
        if (context.attributes.type === 'action') return { completions: [] };
        const { methods = {} } = await requestData(element, { kind: DATA.METHODS, ...view, path });
        const completions = toMethodCompletions(methods).map((completion) => ({
            ...completion,
            score: completion.score + (BUTTON_METHOD.test(completion.value) ? SCORE_BUTTON_METHOD : 0),
        }));
        return { completions };
    }
    if (tag === 'attribute' && attribute === 'name') {
        return { completions: toCompletions(getAllViewAttributes(version), 'attribute') };
    }
    if (isExpression(attribute)) {
        const fieldPath = getExpressionPath(context, path);
        if (!fieldPath) return { completions: [] };
        return { word: LAST_WORD, completions: toFieldCompletions(await getFields(element, view, fieldPath)) };
    }
    if (isFieldName(tag, attribute)) {
        return { word: LAST_WORD, completions: toFieldCompletions(await getFields(element, view, path)) };
    }
    return { completions: toRankedCompletions(getViewValues(tag, attribute), 'value') };
}

function getViewTagCompletions(parents) {
    const { view, html } = getViewTags(parents.at(-1));
    return [...toRankedCompletions(view, 'view'), ...toRankedCompletions(html, 'html', SCORE_LOW)];
}

function getViewAttributeCompletions({ tag, parents }, version) {
    const names = getViewAttributes(tag, version);
    // Only inherited views have a position, on their first tags
    const isInherited = !parents.some((parent) => VIEW_ROOTS.has(parent.tag));
    return toRankedCompletions(isInherited && tag !== 'data' ? [...new Set([...names, POSITION])] : names, 'attribute');
}
//#endregion

async function getCompletions(editor, position, version) {
    const { session, container } = editor;
    const text = session.getValue();
    const view = getEditedView(container);
    const context = getXMLContext(text, session.doc.positionToIndex(position));
    if (!view) return { completions: [] };

    switch (context.type) {
        case XML_CONTEXT.TAG:
            return { typed: context.prefix, completions: getViewTagCompletions(context.parents) };
        case XML_CONTEXT.CLOSING_TAG: {
            const tag = context.parents.at(-1)?.tag;
            const completions = toCompletions(tag ? [tag] : [], 'close');
            return { typed: context.prefix, completions, onInsert: insertTagEnd };
        }
        case XML_CONTEXT.ATTRIBUTE: {
            const completions = getViewAttributeCompletions(context, version)
                .filter(({ value }) => !(value in context.attributes))
                // The values are the next thing to type
                .map((completion) =>
                    isUnfinishedName(completion.value) ? completion : { ...completion, command: 'startAutocomplete' }
                );
            return { typed: context.prefix, completions, onInsert: insertAttributeValue };
        }
        case XML_CONTEXT.VALUE: {
            const { word, completions } = await getViewValueCompletions(container, view, context, version);
            return { typed: word ? context.value.match(word)[0] : context.value, completions };
        }
        default:
            return { completions: [] };
    }
}

/**
 * One per editor: Ace asks for the trigger characters without saying where, and the same editor may switch to SCSS.
 */
export function createXMLCompleter(editor, version) {
    return {
        id: 'joorneyXMLCompleter',
        get triggerCharacters() {
            return isXML(editor.session) ? TRIGGERS : [];
        },
        getCompletions(_editor, session, position, _prefix, callback) {
            if (!isXML(session)) {
                callback(null, []);
                return;
            }
            getCompletions(editor, position, version).then(
                ({ completions, typed = '', onInsert }) => {
                    const start = { row: position.row, column: Math.max(position.column - typed.length, 0) };
                    const range = { start, end: position };
                    const completer = { onInsert };
                    const beforeWord = typed.replace(ACE_WORD, '');
                    callback(
                        null,
                        completions
                            .filter(({ value }) => value.startsWith(beforeWord))
                            .map((completion) => ({ ...completion, range, completer }))
                    );
                },
                () => callback(null, [])
            );
        },
    };
}
