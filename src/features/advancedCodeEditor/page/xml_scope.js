import { POSITION, VIEW_ROOTS } from './xml_names.js';

/**
 * Which model the fields at the cursor of a view belong to, as the fields crossed from the model of the view.
 */

// The tags holding a view of the model their field leads to
const SUB_VIEW_TAGS = new Set(['field', 'groupby']);
// Same tags in the path of an xpath. The last step is what the inherited view changes, it is not crossed. Neither is a
// step the path leaves right after ("/..", "/following-sibling::")
const SUB_VIEW_STEP = /(?<=^|\/)(?:field|groupby)\[@name=(["'])(\w+)\1\](?:\[[^\]]*\])*(?=\/(?!\.\.|[a-z-]+::))/g;

// Any field named in the path, and any root of a view except the one the path starts with
const FIELD_STEP = /(?<=^|\/)field\[@name=(["'])(\w+)\1\]/g;
const ROOT_STEP = new RegExp(`(?<!^)/(${[...VIEW_ROOTS].join('|')})(?=[/[]|$)`, 'g');

const DOMAINS = new Set(['domain', 'filter_domain']);
// "parent." and "partner_id." of the last word of an expression
const LAST_PATH = /(?:^|[^\w.])((?:\w+\.)*)\w*$/;
const FIELD_PATH = /^((?:\w+\.)*)\w*$/;
const GROUP_BY = /group_by(?:["']|&\w+;)\s*:\s*(?:\[[^\]]*)?$/;

// In an attribute, a quote may be escaped
const TOKENS = /\\.|["']|&quot;|&apos;|[()[\]]/g;
const QUOTES = { '"': '"', '&quot;': '"', "'": "'", '&apos;': "'" };

const decodeQuotes = (text = '') => text.replace(/&quot;|&apos;/g, (quote) => QUOTES[quote]);
const toPath = (text) => text.split('.').filter(Boolean);

/**
 * @param {{tag: string, attributes: object}[]} parents tags around the cursor, from the root
 * @returns {string[]}
 */
export function getSubViewPath(parents) {
    return parents.flatMap(({ tag, attributes }) => {
        if (tag === 'xpath')
            return [...decodeQuotes(attributes.expr).matchAll(SUB_VIEW_STEP)].map(([, , name]) => name);
        // With a position, the tag only says what an inherited view changes
        return SUB_VIEW_TAGS.has(tag) && attributes.name && !attributes[POSITION] ? [attributes.name] : [];
    });
}

/**
 * An inherited view doesn't show what is around its changes: they may be in a sub-view that getSubViewPath() can't see.
 * @param {{tag: string, attributes: object}[]} parents tags around the cursor, from the root
 * @returns {{roots: string[], anchor?: {path: string[], name: string}}|undefined} what the view must have for the path to
 *      be right: `roots` are its type, `anchor` is a field of the model at the end of its `path`. Nothing for a whole view
 */
export function getViewScope(parents) {
    const change = parents.find(({ tag, attributes }) => tag === 'xpath' || attributes[POSITION]);
    if (!change) return undefined;
    const { tag, attributes } = change;
    if (VIEW_ROOTS.has(tag)) return { roots: [tag] };
    if (tag === 'field' && attributes.name) return { roots: [], anchor: { path: [], name: attributes.name } };
    if (tag !== 'xpath') return undefined;

    const expr = decodeQuotes(attributes.expr);
    const crossed = [...expr.matchAll(SUB_VIEW_STEP)];
    const beforeCrossed = expr.slice(0, crossed[0]?.index);
    const anchor = [...expr.matchAll(FIELD_STEP)].findLast(({ index }) => !(index <= crossed.at(-1)?.index));
    return {
        roots: [...beforeCrossed.matchAll(ROOT_STEP)].map(([, root]) => root),
        anchor: anchor && { path: crossed.map(([, , name]) => name), name: anchor[2] },
    };
}

/**
 * Where an unfinished expression stops.
 * @returns {{string?: {text: string, isFirst: boolean, tokenStart: number}, brackets: {char: string, first?: string}[]}}
 *      `string` when it stops in one, `isFirst` right after a bracket. `brackets` are those still open, `first` is the
 *      string they start with
 */
function readExpression(value) {
    const brackets = [];
    let string;
    for (const { 0: token, index } of value.matchAll(TOKENS)) {
        const quote = QUOTES[token];
        if (string) {
            if (quote !== string.quote) continue;
            const bracket = brackets.at(-1);
            if (bracket && string.isFirst) bracket.first = value.slice(string.start, index);
            string = undefined;
        } else if (quote) {
            const isFirst = brackets.length > 0 && !value.slice(brackets.at(-1).end, index).trim();
            string = { quote, isFirst, start: index + token.length, tokenStart: index };
        } else if (token === '(' || token === '[') {
            brackets.push({ char: token, end: index + 1 });
        } else if (token === ')' || token === ']') {
            brackets.pop();
        }
    }
    if (string) string.text = value.slice(string.start);
    return { string, brackets };
}

/**
 * Fields crossed by the left side of a condition: "partner_id." in "[('partner_id.na", and "line_ids" in
 * "[('line_ids', 'any', [('na".
 * @returns {string[]|undefined} undefined elsewhere (operator, value)
 */
function getConditionPath({ string, brackets }) {
    const typed = string.text.match(FIELD_PATH);
    // A condition is right inside a list. That list is not a value of another condition written as a list
    const isCondition = string.isFirst && brackets.at(-2)?.char === '[' && brackets.at(-3)?.char !== '[';
    if (!typed || !isCondition) return undefined;
    const around = brackets.slice(0, -1).flatMap(({ char, first }) => (char === '(' && first ? toPath(first) : []));
    return [...around, ...toPath(typed[1])];
}

/**
 * @param {{tag: string, attribute: string, attributes: object, value: string}} context `value` stops at the cursor
 * @param {string[]} path fields crossed to the view around the tag
 * @returns {string[]|undefined} undefined where no field is expected: in a text
 */
export function getExpressionPath({ tag, attribute, attributes, value }, path) {
    const expression = readExpression(value);
    if (!expression.string) {
        let crossed = toPath(value.match(LAST_PATH)?.[1] ?? '');
        let from = path;
        while (crossed[0] === 'parent') {
            from = from.slice(0, -1);
            crossed = crossed.slice(1);
        }
        return [...from, ...crossed];
    }

    if (DOMAINS.has(attribute)) {
        const crossed = getConditionPath(expression);
        if (!crossed) return undefined;
        // The domain of a field chooses among the records it leads to, any other one among those of the view
        if (tag !== 'field' || attribute !== 'domain') return [...path, ...crossed];
        return attributes.name ? [...path, attributes.name, ...crossed] : undefined;
    }

    const typed = expression.string.text.match(FIELD_PATH);
    const isGroupBy = attribute === 'context' && GROUP_BY.test(value.slice(0, expression.string.tokenStart));
    return typed && isGroupBy ? [...path, ...toPath(typed[1])] : undefined;
}
