/**
 * Just enough Python to follow a name to what it holds. The code is being written, so it is rarely valid: what can't be
 * read is unknown, never guessed.
 */

const OPENINGS = { ')': '(', ']': '[', '}': '{' };
const STRING = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/.source;

const NOT_CODE = new RegExp(`("""|''')[^]*?\\1|(${STRING})|#[^\\n]*|\\\\\\n`, 'g');

/**
 * Without what would be mistaken for code: comments and texts over several lines. A line ending with "\" goes on.
 */
export function cleanCode(text) {
    return text.replace(NOT_CODE, (match, isLongText, string) => {
        if (string) return string;
        if (isLongText) return '""';
        return match.startsWith('#') ? '' : ' ';
    });
}

/**
 * The comment or the text around an offset.
 * @returns {{text: string, start: number, end: number}|undefined} undefined in the code itself
 */
export function getTextAt(code, offset) {
    for (const { 0: text, index: start } of code.matchAll(NOT_CODE)) {
        if (start >= offset) return undefined;
        const end = start + text.length;
        // A comment has no closing mark: its end is still in it
        if (offset < end || (offset === end && text.startsWith('#'))) return { text, start, end };
    }
    return undefined;
}

//#region Expression, read backwards
function getStringStart(text, end) {
    let index = end;
    do {
        index = text.lastIndexOf(text[end], index - 1);
    } while (index > 0 && text[index - 1] === '\\');
    return index;
}

/**
 * @param {number} end index of a closing bracket
 * @returns {number} index of its opening one, -1 when there is none
 */
function getBracketStart(text, end) {
    const expected = [];
    for (let index = end; index >= 0; index--) {
        const char = text[index];
        if (char === '"' || char === "'") {
            index = getStringStart(text, index);
            if (index === -1) return -1;
        } else if (OPENINGS[char]) {
            expected.push(OPENINGS[char]);
        } else if (char === '(' || char === '[' || char === '{') {
            if (expected.pop() !== char) return -1;
            if (!expected.length) return index;
        }
    }
    return -1;
}

/**
 * Parts of the expression a code ends with, the first one being its root. Without name when it isn't a simple one.
 * @param {string} text ends with a dot
 * @returns {{parts: {name: string, suffixes: string[]}[], start: number}} "env['a'].search([])[0]." gives env ["['a']"]
 *      and search ["([])", "[0]"]. `start` is the index of the root
 */
export function readExpression(text) {
    const parts = [];
    let start = text.length;
    while (true) {
        if (text[start - 1] !== '.') return { parts, start };
        // A chain of calls may have each dot on a new line
        let end = text.slice(0, start - 1).trimEnd().length;

        const suffixes = [];
        while (Object.hasOwn(OPENINGS, text[end - 1] ?? '')) {
            const opening = getBracketStart(text, end - 1);
            if (opening === -1) return { parts: [{ name: '', suffixes: [] }, ...parts], start: end };
            suffixes.unshift(text.slice(opening, end));
            end = opening;
        }
        const [name] = text.slice(0, end).match(/\w*$/);
        start = end - name.length;
        parts.unshift({ name, suffixes });
        if (!name) return { parts, start };
    }
}
//#endregion

//#region Names
const nest = (inner) => `[(\\[](?:[^()[\\]]|${inner})*[)\\]]`;
const BRACKETED = nest(nest(nest('(?!)')));
// What gets a value: "a", "*a", "(a, b)", but also "a.b" and "a[0]", which leave "a" as it is
const TARGET = `\\*?(?:\\w+(?:\\.\\w+|${BRACKETED})*|${BRACKETED})`;
const TARGETS = `${TARGET}(?:[ \\t]*,[ \\t]*${TARGET})*(?:[ \\t]*,)?`;
const MEMBER_TARGET = new RegExp(`\\w+(?:\\.\\w+|${BRACKETED})+`, 'g');
const NAMES = '\\w+(?:[ \\t]*,[ \\t]*\\w+)*';
// Followed by ":" too, but not by an annotation
const BLOCK = '(?:class|def|elif|else|except|finally|for|if|try|while|with)\\b';
const TOKENS = new RegExp(
    [
        // At the start of a statement, also after "if ...:". Before the brackets: "(a, b) = ..." starts with one
        `(?<=^|[\\n;:])[ \\t]*(?!${BLOCK})` +
            `(?<assigned>(?:\\w+[ \\t]*:[^=\\n]*|${TARGETS}[ \\t]*)(?:=[ \\t]*${TARGETS}[ \\t]*(?==(?!=)))*)=(?!=)`,
        STRING,
        '(?<bracket>[()[\\]{}])',
        '\\blambda\\b(?<lambda>[^:]*):',
        '\\b(?:def|class)\\s+(?<block>\\w+)',
        `\\bas\\s+(?<alias>${TARGET})`,
        `\\bimport\\s+(?<imported>${NAMES})`,
        `\\bfor\\s+(?<loop>${TARGETS})\\s+in\\b`,
        '\\b(?<walrus>\\w+)\\s*:=',
        '\\bdel\\s+(?<deleted>[^\\n;]*)',
    ].join('|'),
    'g'
);
const EXPRESSION_END = new RegExp(`${STRING}|[()[\\]{}\\n;:]|\\b(?:if|for)\\b`, 'g');

/**
 * @returns {number} -1 when the expression is still being typed
 */
function getExpressionEnd(text, start, isLoop) {
    let depth = 0;
    EXPRESSION_END.lastIndex = start;
    for (let match = EXPRESSION_END.exec(text); match; match = EXPRESSION_END.exec(text)) {
        const [token] = match;
        if ('([{'.includes(token)) depth++;
        else if (')]}'.includes(token)) {
            if (depth === 0) return match.index;
            depth--;
        } else if (depth === 0) {
            if ('\n;:'.includes(token)) return match.index;
            // "for a in records if ..." stops there, but "a = b if c else d" is a whole
            if (isLoop && (token === 'if' || token === 'for')) return match.index;
        }
    }
    return -1;
}

const LINE_START = new RegExp(`${STRING}|(?<bracket>[()[\\]{}])|\\n(?<indent>[ \\t]*)(?=\\S|$)`, 'g');

/**
 * @param {number} start index in the block, or after the ":" of its first line
 * @param {number} indent the smallest one of its lines
 * @returns {number} -1 when the end of the code is still in the block
 */
function getBlockEnd(text, start, indent) {
    let depth = 0;
    LINE_START.lastIndex = start;
    for (let match = LINE_START.exec(text); match; match = LINE_START.exec(text)) {
        const { bracket, indent: lineIndent } = match.groups;
        // The start may be in brackets: "if (a := b):"
        if (bracket) depth = Math.max(0, depth + (OPENINGS[bracket] ? -1 : 1));
        else if (lineIndent !== undefined && depth === 0 && lineIndent.length < indent) return match.index;
    }
    return -1;
}

const getLineBefore = (text, index) => text.slice(text.lastIndexOf('\n', index - 1) + 1, index);
const INLINE = new RegExp(`${STRING}|${BRACKETED}`, 'g');

/**
 * Of the lines that are in the same block as a statement. The one of "if a: b = c" is only on its line.
 */
function getIndent(text, index) {
    const line = getLineBefore(text, index);
    const isInline = line.replace(INLINE, '').includes(':');
    return line.match(/^[ \t]*/)[0].length + (isInline ? 1 : 0);
}

const isStatementOver = (text, start) =>
    getBlockEnd(text, start, Number.POSITIVE_INFINITY) !== -1 || text.slice(start).replace(INLINE, '').includes(';');

const SEPARATOR = new RegExp(`${STRING}|[()[\\]{},]`, 'g');

/**
 * @param {number} start index after the name of a function or of a class
 * @returns {{params: {name: string, start: number}[], end: number}|undefined} `end` is after its ":", undefined while it is
 *      being typed
 */
function readHeader(text, start) {
    const params = [];
    let end = start;
    const [opening] = text.slice(start).match(/^\s*\(/) ?? [];
    if (opening) {
        const addParam = (index) => {
            const [before, name] = text.slice(index).match(/^[\s*]*(\w*)/);
            params.push({ name, start: index + before.length - name.length });
        };
        end = -1;
        let depth = 1;
        SEPARATOR.lastIndex = start + opening.length;
        addParam(SEPARATOR.lastIndex);
        for (let match = SEPARATOR.exec(text); match; match = SEPARATOR.exec(text)) {
            const [token] = match;
            if (token === ',' && depth === 1) addParam(SEPARATOR.lastIndex);
            else if ('([{'.includes(token)) depth++;
            else if (')]}'.includes(token) && --depth === 0) {
                end = SEPARATOR.lastIndex;
                break;
            }
        }
        if (end === -1) return undefined;
    }
    const [result] = text.slice(end).match(/^[^:\n]*:/) ?? [];
    return result && { params, end: end + result.length };
}

const toLambdaNames = (text) => text.split(',').map((name) => name.trim().replace(/^\*+|\s*=.*$/gs, ''));
// Same length: the other names stay where they are
const hideMembers = (targets) => targets.replace(MEMBER_TARGET, (member) => ' '.repeat(member.length));
const toNames = (targets) => hideMembers(targets).match(/\w+/g) ?? [];

// "a = b, c = value" gives its value twice, "a: object = value" has an annotation
const readAssigned = (assigned) =>
    hideMembers(assigned)
        .split('=')
        .map((targets) => targets.replace(/:.*$/s, ''));

function readLines(text) {
    const lines = [{ index: -1, indent: text.match(/^[ \t]*/)[0].length }];
    let depth = 0;
    // matchAll() starts from there, and getBlockEnd() moves it
    LINE_START.lastIndex = 0;
    for (const { index, groups } of text.matchAll(LINE_START)) {
        const { bracket, indent } = groups;
        if (bracket) depth = Math.max(0, depth + (OPENINGS[bracket] ? -1 : 1));
        else if (indent !== undefined && depth === 0) lines.push({ index, indent: indent.length });
    }
    return lines;
}

const startsWith = (text, { index, indent }, regex) => regex.test(text.slice(index + 1 + indent, index + 10 + indent));

/**
 * Whether a line is the "else" (or "elif") of an "if", not the one of a loop or of a "try", which run after its first block.
 */
function isOtherBranch(text, lines, line) {
    if (!startsWith(text, line, /^(?:elif|else)\b/)) return false;
    const isClause = (other) => other.indent === line.indent && startsWith(text, other, /^(?:elif|else|except)\b/);
    const start = lines.findLast(
        (other) => other.index < line.index && other.indent <= line.indent && !isClause(other)
    );
    return Boolean(start) && start.indent === line.indent && startsWith(text, start, /^if\b/);
}

// "a := b" may not run in "x and (a := b)": it only surely does at the start of its statement
const FIRST_IN_STATEMENT = /^\s*(?:(?:if|while)\b)?[\s(]*$/;

/**
 * Values that a name may have at the end of a code, the last one first: more than one after an "if".
 */
function getPossible(text, definitions) {
    const possible = [];
    const lines = readLines(text);
    // Smallest indentation since the definition: below its own, its block is over
    let smallest = Number.POSITIVE_INFINITY;
    // Indentation from which a value is replaced by one already seen, further in the same block
    let replaced = Number.POSITIVE_INFINITY;
    // Indentation from which a value is in a branch that the "else" around the end of the code excludes
    let excluded = Number.POSITIVE_INFINITY;
    for (const { isWalrus, ...definition } of [...definitions].reverse()) {
        while (lines.at(-1).index > definition.index) {
            const line = lines.at(-1);
            if (line.indent < excluded && !startsWith(text, line, /^(?:elif|else)\b/))
                excluded = Number.POSITIVE_INFINITY;
            if (line.indent < smallest && isOtherBranch(text, lines, line)) excluded = line.indent + 1;
            smallest = Math.min(smallest, line.indent);
            if (line.indent < replaced) replaced = Number.POSITIVE_INFINITY;
            lines.pop();
        }
        const indent = getIndent(text, definition.index);
        if (indent >= replaced || indent >= excluded) continue;
        possible.push(definition);
        if (isWalrus && !FIRST_IN_STATEMENT.test(text.slice(lines.at(-1).index + 1, definition.index))) continue;
        if (indent <= smallest) return { definitions: possible, isSure: true };
        replaced = indent;
    }
    return { definitions: possible, isSure: false };
}

/**
 * Where a name gets the values it may have at the end of a code.
 * @typedef {{isAlone: boolean, index: number, call?: number, expression?: string, isLoop?: boolean}} Definition
 *      `isAlone` is false when the name only gets a part of the value ("a, b = ..."), or one that can't be read (a
 *      parameter). `call` is the index of the bracket around a lambda, `expression` what an assignment or a loop reads.
 *      `index` is where the code it can use itself stops
 * @returns {{definitions: Definition[], isSure: boolean}} the last one first. `isSure` is false when the name may also have
 *      kept the value it had before all of them
 */
export function findDefinitions(text, name) {
    // One scope per open bracket: a name of a lambda or of a comprehension doesn't exist outside
    const scopes = [{ index: -1, definitions: [] }];
    let ignoredEnd = 0;
    for (const { 0: token, index, groups } of text.matchAll(TOKENS)) {
        // In a function that is over: its names don't exist anymore
        if (index < ignoredEnd) continue;
        const { bracket, lambda, loop, walrus, assigned, block, alias, imported, deleted } = groups;
        const scope = scopes.at(-1);
        const end = index + token.length;
        if (bracket) {
            if (!OPENINGS[bracket]) scopes.push({ index, definitions: [] });
            else if (scopes.length > 1) scopes.pop();
        } else if (lambda !== undefined) {
            const names = toLambdaNames(lambda);
            if (scopes.length > 1) scope.definitions.push({ names, index, call: scope.index });
            // "f = lambda a: ...": its names end with the statement
            else if (!isStatementOver(text, end)) scope.definitions.push({ names, index, isUnknown: true });
        } else if (block) {
            const header = readHeader(text, end);
            if (!header) continue;
            const isInline = /^[ \t]*\S/.test(text.slice(header.end));
            const indent = isInline ? Number.POSITIVE_INFINITY : getIndent(text, index) + 1;
            const bodyEnd = getBlockEnd(text, header.end, indent);
            const params = bodyEnd === -1 ? header.params.map((param) => param.name) : [];
            scopes[0].definitions.push({ names: [block, ...params], index, isUnknown: true });
            ignoredEnd = bodyEnd === -1 ? header.end : bodyEnd;
        } else if (alias || imported || deleted) {
            scopes[0].definitions.push({ names: toNames(alias ?? imported ?? deleted), index, isUnknown: true });
        } else if (loop || walrus || (assigned && scopes.length === 1)) {
            const expressionEnd = getExpressionEnd(text, end, Boolean(loop));
            // "partner = partner." is about the previous partner
            if (expressionEnd === -1) continue;
            const target = walrus ? scopes[0] : scope;
            for (const targets of assigned ? readAssigned(assigned) : [loop ?? walrus]) {
                target.definitions.push({
                    names: toNames(targets),
                    targets: targets.trim(),
                    // After the indentation, which says in which function it is
                    index: index + token.search(/\S/),
                    isLoop: Boolean(loop),
                    isWalrus: Boolean(walrus),
                    expression: text.slice(end, expressionEnd).trim(),
                });
            }
        }
    }

    for (const scope of [...scopes].reverse()) {
        const definitions = scope.definitions
            .filter(({ names }) => names.includes(name))
            .map(({ names, targets, isUnknown, ...definition }) => ({
                ...definition,
                isAlone: !isUnknown && (targets === undefined ? names.length === 1 : targets === name),
            }));
        if (!definitions.length) continue;
        // In brackets, there is no block
        return scope === scopes[0]
            ? getPossible(text, definitions)
            : { definitions: [definitions.at(-1)], isSure: true };
    }
    return { definitions: [], isSure: false };
}

/**
 * Whether the name at an offset gets its value there: what it held before would be wrong.
 */
export function isTarget(text, offset) {
    // The offset is in the code: only what is above can be mistaken for it
    const above = cleanCode(text.slice(0, offset));
    const code = above + text.slice(offset);
    let depth = 0;
    for (const { 0: token, index, groups } of code.matchAll(TOKENS)) {
        if (index > above.length) return false;
        const { bracket, block, assigned, loop, alias } = groups;
        const end = index + token.length;
        if (bracket) depth += OPENINGS[bracket] ? -1 : 1;
        else if (block) {
            if (readHeader(code, end)?.params.some(({ start }) => start === above.length)) return true;
        } else if (above.length < end && (loop || alias || (assigned && depth === 0))) {
            return /\w/.test(hideMembers(token)[above.length - index]);
        }
    }
    return false;
}
//#endregion

//#region Comprehensions
const LOOP = new RegExp(`${STRING}|[()[\\]{}]|\\bfor\\b`, 'g');

/**
 * Puts the loops written after the end of a code before what they give a name to: "[r." with " for r in records]" after it
 * gives "[for r in records;r.", which reads from left to right.
 * @param {string} code without comment
 * @param {string} after
 */
export function moveLoops(code, after) {
    const openings = [];
    for (const { 0: token, index } of code.matchAll(LOOP)) {
        if ('([{'.includes(token)) openings.push({ index, hasLoop: false });
        else if (OPENINGS[token]) openings.pop();
        // The end of the code is in a loop: it doesn't see the names of the next ones
        else if (token === 'for' && openings.length) openings.at(-1).hasLoop = true;
    }
    if (!openings.length) return code;

    const next = cleanCode(after);
    let result = code;
    let depth = 0;
    let start = -1;
    for (const { 0: token, index } of next.matchAll(LOOP)) {
        if ('([{'.includes(token)) depth++;
        else if (OPENINGS[token] && depth) depth--;
        else if (OPENINGS[token]) {
            const { index: opening, hasLoop } = openings.pop();
            if (start !== -1 && !hasLoop) {
                result = `${result.slice(0, opening + 1)}${next.slice(start, index)};${result.slice(opening + 1)}`;
            }
            if (!openings.length) break;
            start = -1;
        } else if (token === 'for' && !depth && start === -1) start = index;
    }
    return result;
}
//#endregion
