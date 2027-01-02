import { cleanCode, findDefinitions, moveLoops, readExpression } from './python_reader.js';

export const CONTEXT = {
    NAME: 'name',
    RECORD: 'record',
    MODEL: 'model',
    ENV: 'env',
    COMMAND: 'command',
    LOGGER: 'logger',
    STRING: 'string',
    MEMBER: 'member',
};

const MEMBER_CONTEXTS = [
    [/(?:^|[^\w.])Command\.$/, CONTEXT.COMMAND],
    [/(?:^|[^\w.])_logger\.$/, CONTEXT.LOGGER],
    [/["']\.$/, CONTEXT.STRING],
];

// "[0]" or "[:1]": records of the same model, or a part of the same text
const INDEX = /^\[\s*-?\d*\s*(?::\s*-?\d*\s*){0,2}\]$/;
// Only a literal name: it ends up in the URL of a request
const MODEL_KEY = /^\[\s*(["'])([\w.]+)\1\s*\]$/;

const MEMBER = { type: CONTEXT.MEMBER };
const EDITED_RECORD = { type: CONTEXT.RECORD, path: [] };
const toRecord = (model) => ({ type: CONTEXT.RECORD, model, path: [] });

const ENV = { type: CONTEXT.ENV };
const ROOTS = new Map([
    ['record', EDITED_RECORD],
    ['records', EDITED_RECORD],
    ['model', EDITED_RECORD],
    ['user', toRecord('res.users')],
    ['env', ENV],
]);
const ENV_RECORDS = new Map([
    ['user', toRecord('res.users')],
    ['company', toRecord('res.company')],
    ['companies', toRecord('res.company')],
]);
// Methods answering with records of the model they are called on
const SAME_MODEL_METHODS = new Set([
    'browse',
    'copy',
    'create',
    'ensure_one',
    'exists',
    'filtered',
    'filtered_domain',
    'search',
    'sorted',
    'sudo',
    'with_company',
    'with_context',
    'with_user',
]);
// Methods calling a lambda with the records they are called on
const LAMBDA_CALL = /\.(?:filtered|grouped|mapped|sorted)$/;

//#region Resolution
function resolveIndexes(context, suffixes) {
    if (!suffixes.length) return context;
    const isIndexable = context.type === CONTEXT.RECORD || context.type === CONTEXT.MODEL;
    return isIndexable && suffixes.every((suffix) => INDEX.test(suffix)) ? context : MEMBER;
}

function resolveEnv([key, ...suffixes]) {
    if (!key) return ENV;
    // env(user=...) is another environment
    if (key.startsWith('(')) return resolveEnv(suffixes);
    const model = key.match(MODEL_KEY)?.[2];
    return resolveIndexes(model ? toRecord(model) : { type: CONTEXT.MODEL }, suffixes);
}

function resolveMember(context, { name, suffixes }) {
    // Every record has one, those that can't be resolved too
    if (name === 'env') return resolveEnv(suffixes);
    if (context.type === CONTEXT.ENV) return resolveIndexes(ENV_RECORDS.get(name) ?? MEMBER, suffixes);
    if (context.type === CONTEXT.MEMBER) return MEMBER;

    if (suffixes[0]?.startsWith('(')) {
        return SAME_MODEL_METHODS.has(name) ? resolveIndexes(context, suffixes.slice(1)) : MEMBER;
    }
    if (context.type === CONTEXT.MODEL) return MEMBER;
    return resolveIndexes(crossField(context, name), suffixes);
}

function crossField({ path, others, ...context }, name) {
    const next = { ...context, path: [...path, name] };
    return others ? { ...next, others: others.map((other) => ({ ...other, path: [...other.path, name] })) } : next;
}

const NO_VALUE = /^(?:False|None)$/;
// Each one reads the code above it again: more would block the typing
const MAX_READS = 50;
// Each one is a path that Odoo has to resolve
const MAX_VALUES = 5;

const isSame = (value, other) => value.model === other.model && value.path.join() === other.path.join();

/**
 * The one a name has when it may have several. Only Odoo can tell if records of different paths have the same model.
 */
function mergeContexts(contexts) {
    const [first = MEMBER] = contexts;
    if (contexts.some(({ type }) => type !== first.type)) return MEMBER;
    if (first.type !== CONTEXT.RECORD) return first;
    const values = [];
    for (const { model, path, others = [] } of contexts) {
        for (const value of [{ model, path }, ...others]) {
            if (!values.some((other) => isSame(value, other))) values.push(value);
        }
    }
    if (values.length > MAX_VALUES) return MEMBER;
    return values.length > 1 ? { ...first, others: values.slice(1) } : first;
}

function createResolver() {
    // An "if" makes several values possible, each read from others: without it, they would be read again and again
    const resolved = new Map();
    let reads = 0;

    /**
     * What a name was given in the code above, whatever it is: an older value, or the variable of Odoo with the same name,
     * would be wrong.
     */
    function resolveDefinition({ isAlone, index, call, expression, isLoop }, code) {
        if (!isAlone) return MEMBER;
        if (call !== undefined) {
            const method = code.slice(0, call).match(LAMBDA_CALL);
            return method ? resolveExpression(code.slice(0, method.index + 1)).context : MEMBER;
        }
        // Only the code before it: "record = record.sudo()"
        const above = `${code.slice(0, index)};`;
        const { context, start } = resolveExpression(`${above}${expression}.`);
        // "a or record" is not only the record
        if (start !== above.length || (isLoop && context.type === CONTEXT.ENV)) return MEMBER;
        return context;
    }

    function resolveName(name, code) {
        if (!name) return MEMBER;
        const { definitions, isSure } = findDefinitions(code, name);
        const contexts = [];
        for (const definition of definitions) {
            if (definition.isAlone && NO_VALUE.test(definition.expression)) continue;
            const context = resolveDefinition(definition, code);
            // Whatever the others are
            if (context === MEMBER) return MEMBER;
            contexts.push(context);
        }
        if (!isSure && ROOTS.has(name)) contexts.push(ROOTS.get(name));
        return mergeContexts(contexts);
    }

    /**
     * @param {string} code ends with the dot after the expression
     */
    function resolveExpression(code) {
        if (resolved.has(code)) return resolved.get(code);
        if (++reads > MAX_READS) return { context: MEMBER };
        const { parts, start } = readExpression(code);
        const [root, ...members] = parts;
        const value = resolveName(root.name, code.slice(0, start));
        const context = value.type === CONTEXT.ENV ? resolveEnv(root.suffixes) : resolveIndexes(value, root.suffixes);
        const result = { context: members.reduce(resolveMember, context), start };
        resolved.set(code, result);
        return result;
    }

    return resolveExpression;
}
//#endregion

// Several completers ask for the same place, one after the other
let last = {};

/**
 * What can be typed at the cursor, in the code of a server action.
 * @param {string} text the code before the cursor, from its first line
 * @param {string} [after] the code after it: the loop of a comprehension is written after its names
 * @returns {{type: string, model?: string, path?: string[], others?: {model?: string, path: string[]}[]}}
 *      CONTEXT.MEMBER after the dot of an unknown object. For a record, `path` are the fields crossed from the model:
 *      ['partner_id', 'name'] for "record.partner_id.name.". Without `model`, it is the one of the action. `others` are
 *      what it may hold instead, after an "if": nothing is sure when they don't lead to the same model
 */
export function getCompletionContext(text, after = '') {
    if (last.text !== text || last.after !== after) last = { text, after, context: readContext(text, after) };
    return last.context;
}

function readContext(text, after) {
    const before = text.replace(/\w*$/, '');
    if (!before.endsWith('.')) return { type: CONTEXT.NAME };

    const context = MEMBER_CONTEXTS.find(([regex]) => regex.test(before));
    if (context) return { type: context[1] };
    const code = cleanCode(before);
    // The dot was in a comment
    return code.endsWith('.') ? createResolver()(moveLoops(code, after)).context : MEMBER;
}
