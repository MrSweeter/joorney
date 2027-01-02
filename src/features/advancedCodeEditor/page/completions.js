// Above the keywords and the words of the document
const SCORE_FIELD = 1001;
export const SCORE_ODOO = 1000;

export const toCompletions = (names, meta, score = SCORE_ODOO) =>
    names.map((name) => ({ caption: name, value: name, meta, score }));

// Below the common ones: they may join the popup once it is open, and should not move what is already there
export const toMethodCompletions = (methods) =>
    Object.entries(methods).map(([name, signature]) => ({
        caption: name,
        value: name,
        meta: 'method',
        score: SCORE_ODOO - 1,
        docText: `${name}${signature}`,
    }));

// Same as toCompletions, in the order of the list: the most used first
export const toRankedCompletions = (names, meta, score = SCORE_ODOO) =>
    toCompletions(names, meta, score).map((completion, index) => ({ ...completion, score: score - index / 1000 }));

export function toFieldCompletions(fields) {
    return Object.entries(fields).map(([name, { string, type, relation, help }]) => ({
        caption: name,
        value: name,
        meta: type,
        // Drawn by Ace right after meta, in an element of its own: the model gets its own color
        message: relation,
        score: SCORE_FIELD,
        // docText, not docHTML: labels and help are user data
        docText: [string, help].filter(Boolean).join('\n'),
    }));
}
