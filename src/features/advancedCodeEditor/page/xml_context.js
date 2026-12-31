export const XML_CONTEXT = {
    TAG: 'tag',
    CLOSING_TAG: 'closing_tag',
    ATTRIBUTE: 'attribute',
    VALUE: 'value',
    NONE: 'none',
};

const NONE = { type: XML_CONTEXT.NONE };
// Never closed in HTML: they have no children
const VOID_TAGS = new Set([
    'area',
    'base',
    'br',
    'col',
    'embed',
    'hr',
    'img',
    'input',
    'link',
    'meta',
    'source',
    'wbr',
]);
// Their content is not XML
const RAW_TAGS = new Set(['script', 'style']);
const SKIPPED = [
    ['<!--', '-->'],
    ['<![CDATA[', ']]>'],
    ['<?', '?>'],
    ['<!', '>'],
];

const NAME = /[\w.:-]*/y;
const ATTRIBUTE_NAME = /[^\s=<>/"']+/y;
const SPACES = /\s*/y;

function read(regex, text, index) {
    regex.lastIndex = index;
    return regex.exec(text)?.[0] ?? '';
}

const skipSpaces = (text, index) => index + read(SPACES, text, index).length;

// XML has no raw "<" in a value: finding one means that the quote is still missing, the value then ends with its line
function getValueEnd(text, start, quote) {
    const end = text.indexOf(quote, start);
    const next = text.indexOf('<', start);
    if (end !== -1 && (next === -1 || end < next)) return { end, closed: true };
    const line = text.indexOf('\n', start);
    const ends = [next, line].filter((index) => index !== -1);
    return { end: ends.length ? Math.min(...ends) : text.length, closed: false };
}

/**
 * Attributes of a tag, read to its end even after the cursor: the name of a field may follow its widget.
 * @returns {{attributes: object, end: number, hasContent: boolean, cursor?: object}} `cursor` is where the offset is,
 *      when it is in this tag. No content for a tag without its ">" yet
 */
function readAttributes(text, start, offset) {
    const attributes = {};
    let cursor;
    let index = start;
    while (index < text.length) {
        const next = skipSpaces(text, index);
        // A name can start only after a space
        if (offset > index && offset <= next) cursor = { type: XML_CONTEXT.ATTRIBUTE, prefix: '' };
        index = next;

        const char = text[index];
        if (char === undefined || char === '<') break;
        if (char === '>') return { attributes, end: index + 1, hasContent: text[index - 1] !== '/', cursor };

        const name = read(ATTRIBUTE_NAME, text, index);
        if (!name) {
            index++;
            continue;
        }
        const nameEnd = index + name.length;
        // The name being typed is not an attribute of the tag yet
        const isTyped = offset >= index && offset <= nameEnd;
        if (isTyped) cursor = { type: XML_CONTEXT.ATTRIBUTE, prefix: text.slice(index, offset) };
        index = nameEnd;
        const equal = skipSpaces(text, index);
        if (text[equal] !== '=') {
            if (!isTyped) attributes[name] = '';
            continue;
        }

        const quoteIndex = skipSpaces(text, equal + 1);
        const quote = text[quoteIndex];
        index = quoteIndex;
        if (offset > nameEnd && offset <= quoteIndex) cursor = NONE;
        if (quote !== '"' && quote !== "'") continue;

        const { end, closed } = getValueEnd(text, quoteIndex + 1, quote);
        if (!isTyped) attributes[name] = text.slice(quoteIndex + 1, end);
        if (offset > quoteIndex && offset <= end) {
            cursor = { type: XML_CONTEXT.VALUE, attribute: name, value: text.slice(quoteIndex + 1, offset) };
        }
        index = closed ? end + 1 : end;
    }
    return { attributes, end: index, hasContent: false, cursor };
}

function closeTag(parents, tag) {
    const index = parents.findLastIndex((parent) => parent.tag === tag);
    if (index !== -1) parents.length = index;
}

/**
 * What can be typed at the cursor of an XML document. The document is being written, so it is rarely valid: the parts
 * that can't be read are skipped.
 * @param {string} text the whole document
 * @param {number} offset position of the cursor in the text
 * @returns {{type: string, parents?: {tag: string, attributes: object}[], tag?: string, attributes?: object,
 *      prefix?: string, attribute?: string, value?: string}} `value` stops at the cursor, `parents` start at the root
 */
export function getXMLContext(text, offset) {
    const parents = [];
    let index = 0;
    while (true) {
        const start = text.indexOf('<', index);
        if (start === -1 || start >= offset) return NONE;

        const skipped = SKIPPED.find(([opening]) => text.startsWith(opening, start));
        if (skipped) {
            const end = text.indexOf(skipped[1], start + skipped[0].length);
            index = end + skipped[1].length;
            if (end === -1 || offset < index) return NONE;
            continue;
        }

        const isClosing = text[start + 1] === '/';
        const nameStart = start + (isClosing ? 2 : 1);
        const tag = read(NAME, text, nameStart);
        const nameEnd = nameStart + tag.length;
        if (offset >= nameStart && offset <= nameEnd) {
            const type = isClosing ? XML_CONTEXT.CLOSING_TAG : XML_CONTEXT.TAG;
            return { type, prefix: text.slice(nameStart, offset), parents };
        }
        if (isClosing) {
            closeTag(parents, tag);
            index = nameEnd;
            continue;
        }
        if (!tag) {
            index = nameStart;
            continue;
        }

        const { attributes, end, hasContent, cursor } = readAttributes(text, nameEnd, offset);
        if (cursor) return cursor.type === XML_CONTEXT.NONE ? NONE : { ...cursor, tag, attributes, parents };
        if (offset < end) return NONE;
        index = end;
        if (!hasContent || VOID_TAGS.has(tag)) continue;

        if (RAW_TAGS.has(tag)) {
            const rawEnd = text.indexOf(`</${tag}`, end);
            if (rawEnd === -1 || offset <= rawEnd) return NONE;
            index = rawEnd;
        }
        parents.push({ tag, attributes });
    }
}
