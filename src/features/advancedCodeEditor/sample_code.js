// What the sample editor of the options page shows. Text only: scripts/checks/completion.js reads it outside a browser

// Class names of Ace, without their "ace_" prefix: the themes color them
export const TOKEN = {
    KEYWORD: 'keyword',
    OPERATOR: 'keyword.operator',
    STRING: 'string',
    NUMBER: 'constant.numeric',
    COMMENT: 'comment',
};
const { KEYWORD, OPERATOR, STRING, NUMBER, COMMENT } = TOKEN;

const FIELD = 'partner_id';
const TYPED = 're';

// Each line: texts, and [token, text] for the colored ones. The help on hover and the links are for `link`
export const SAMPLE_LINES = [
    [[KEYWORD, 'for'], ' record ', [KEYWORD, 'in'], ' records:'],
    ['    partner ', [OPERATOR, '='], ' record.', { link: FIELD }, '  ', [COMMENT, '# Customer of the order']],
    [
        '    ',
        [KEYWORD, 'if'],
        ' partner.country_id.code ',
        [OPERATOR, '=='],
        ' ',
        [STRING, "'BE'"],
        ' ',
        [KEYWORD, 'and'],
        ' ',
        [KEYWORD, 'not'],
        ' partner.vat ',
        [KEYWORD, 'and'],
        ' partner.customer_rank ',
        [OPERATOR, '>'],
        ' ',
        [NUMBER, '0'],
        ' ',
        [KEYWORD, 'and'],
        ' record.amount_total ',
        [OPERATOR, '>'],
        ' ',
        [NUMBER, '1000'],
        ' ',
        [KEYWORD, 'and'],
        ' record.state ',
        [OPERATOR, '=='],
        ' ',
        [STRING, "'sale'"],
        ':',
    ],
    ['        record.message_post(body', [OPERATOR, '='], [STRING, "'VAT number missing'"], ')'],
    [`    ${TYPED}`],
];

// At the end of the last line, counted like the line above a real editor
export const SAMPLE_CURSOR = { line: SAMPLE_LINES.length, column: `    ${TYPED}`.length + 1 };

export const SAMPLE_COMPLETIONS = {
    typed: TYPED,
    variables: ['record', 'records'],
    snippets: ['ref', 'reload'],
};

export const SAMPLE_FIELD = {
    title: 'Customer',
    code: `sale.order.${FIELD}`,
    type: 'many2one res.partner',
    // `isUsual`: left out of the short help
    rows: [
        { name: 'required', value: 'True' },
        { name: 'readonly', value: 'False', isUsual: true },
        { name: 'store', value: 'True', isUsual: true },
        { name: 'searchable', value: 'True', isUsual: true },
        { name: 'company_dependent', value: 'False', isUsual: true },
        { name: 'domain', value: "[('company_id', 'in', (False, company_id))]" },
    ],
};

// Ace's own search box and palette are only in English
export const SAMPLE_SEARCH = { text: 'partner', buttons: ['<', '>', 'All'], count: '1 of 5' };
export const SAMPLE_PALETTE = {
    text: 'fold',
    commands: [
        // As Ace writes them
        ['Fold', 'Alt-L|Ctrl-F1'],
        ['Fold all', ''],
        ['Fold other', 'Alt-0'],
        ['Unfold all', 'Alt-Shift-0'],
    ],
};
