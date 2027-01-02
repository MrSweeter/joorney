import { DATA, NAME } from '../events.js';
import { readPythonName, readXMLName } from './name_reader.js';
import { requestData } from './page_data.js';
import { isServerActionCode } from './python_editor.js';
import { getEditedView, isXML } from './xml_completer.js';

function readName(editor, text, offset) {
    if (isXML(editor.session)) {
        const view = getEditedView(editor.container);
        const name = view && readXMLName(text, offset);
        return name && { ...name, ...view };
    }
    return isServerActionCode(editor) ? readPythonName(text, offset) : undefined;
}

// Only views have a scope and a type
const getPlace = ({ model, path, others, scope, viewType }) => ({ model, path, others, scope, viewType });

async function getField(element, { name, ...place }) {
    const { model: target, fields } = await requestData(element, { kind: DATA.FIELDS, ...getPlace(place) });
    return fields?.[name] && { kind: NAME.FIELD, name, model: target, field: fields[name] };
}

async function getMethod(element, { name, ...place }) {
    const { methods } = await requestData(element, { kind: DATA.METHODS, ...getPlace(place) });
    return methods?.[name] && { kind: NAME.METHOD, name, signature: methods[name] };
}

async function getVariable(element, { name, model, path, others }) {
    const { model: target, type } = await requestData(element, { kind: DATA.FIELDS, model, path, others });
    return (target || type) && { kind: NAME.VARIABLE, name, model: target, type };
}

async function getOther(element, { kind, name }) {
    const { exists } = await requestData(element, { kind: DATA.DEFINITION, definition: { kind, name } });
    return exists && { kind, name };
}

async function resolve(element, name) {
    switch (name.kind) {
        case NAME.FIELD:
            return await getField(element, name);
        case NAME.FIELD_OR_METHOD:
            return (await getField(element, name)) ?? (await getMethod(element, name));
        case NAME.METHOD:
            return await getMethod(element, name);
        case NAME.VARIABLE:
            return await getVariable(element, name);
        default:
            return await getOther(element, name);
    }
}

async function resolveInEditor(editor, name) {
    const { doc } = editor.session;
    const range = { start: doc.indexToPosition(name.start), end: doc.indexToPosition(name.end) };
    const resolved = await resolve(editor.container, name);
    return resolved && { ...resolved, range };
}

// Odoo may only have been slow to answer
const RETRY_DELAY = 3000;
// The mouse sends many events over the same name
const lastNames = new WeakMap();

/**
 * What the name at a position of the code is, once Odoo has confirmed it.
 * @param {{row: number, column: number}} position
 * @returns {Promise<{kind: string, name: string, range: object, model?: string, field?: object, signature?: string,
 *      type?: string}|undefined>} the same object as long as the position stays on the same name. `model` is the one of
 *      the field, or of the records a variable holds. `type` is the one of its value when it holds no records
 */
export function resolveName(editor, position) {
    const { session } = editor;
    const text = session.getValue();
    const offset = session.doc.positionToIndex(position);
    const last = lastNames.get(editor);
    const isSame = last?.session === session && last.text === text && last.start <= offset && offset <= last.end;
    if (isSame && !(performance.now() > last.retryAt)) {
        return last.resolved;
    }

    const name = readName(editor, text, offset);
    const resolved = name ? resolveInEditor(editor, name) : Promise.resolve();
    const current = { session, text, start: name?.start ?? offset, end: name?.end ?? offset, resolved };
    lastNames.set(editor, current);
    resolved.then((found) => {
        if (name && !found) current.retryAt = performance.now() + RETRY_DELAY;
    });
    return resolved;
}
