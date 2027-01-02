import { getCompletionContext } from './context.js';

export const isPython = (session) => session.getMode().$id === 'ace/mode/python';

const getCodeBefore = (session, { row, column }) =>
    [...session.getLines(0, row - 1), session.getLine(row).slice(0, column)].join('\n');

const getCodeAfter = (session, { row, column }) =>
    [session.getLine(row).slice(column), ...session.getLines(row + 1, session.getLength())].join('\n');

export const getContextAt = (session, position) =>
    getCompletionContext(getCodeBefore(session, position), getCodeAfter(session, position));

const getCodeField = (editor) =>
    editor.container.closest('.o_field_widget[name="code"], .o_field_widget[name="value"]');

// The expression of a server action updating a record: no statement there
export const isValueExpression = (editor) => getCodeField(editor)?.getAttribute('name') === 'value';

// The code of a server action, or the expression of one updating a record: "value" is a common name, the form tells it
// apart. The Python code of another field (computed field, salary rule...) is run with other variables
export function isServerActionCode(editor) {
    if (!isPython(editor.session)) return false;
    const field = getCodeField(editor);
    if (!field || !isValueExpression(editor)) return Boolean(field);
    return Boolean(field.closest('.o_form_renderer')?.querySelector('.o_field_widget[name="evaluation_type"]'));
}

export function isInText(session, { row, column }) {
    return /string|comment/.test(session.getTokenAt(row, column)?.type ?? '');
}
