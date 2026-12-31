import { DATA, NAME } from '../events.js';
import { resolveName } from './names.js';
import { requestData } from './page_data.js';

function createElement(tag, className, ...children) {
    const element = document.createElement(tag);
    element.className = className;
    element.append(...children);
    return element;
}

//#region Details of a field, with the names and values they have in Python
const MAX_VALUES = 10;

// Usual value of each flag
const FLAGS = {
    required: false,
    readonly: false,
    store: true,
    searchable: true,
    company_dependent: false,
    translate: false,
};

const getFlags = (details, isShort) =>
    Object.entries(FLAGS)
        // None when Odoo didn't answer. It leaves out `translate` for the types without translations
        .filter(([flag, usual]) => flag in details && !(isShort && Boolean(details[flag]) === usual))
        .map(([flag]) => [flag, details[flag] ? 'True' : 'False']);

function getValues(selection = []) {
    const values = selection.slice(0, MAX_VALUES).map(([value, label]) => `'${value}' ${label}`);
    const hidden = selection.length - values.length;
    return hidden > 0 ? [...values, `... +${hidden}`] : values;
}

/**
 * @returns {[string, string][]} name and value, without the empty ones
 */
function getRows({ related, depends = [], relation_field: inverse, domain, groups, selection }) {
    const rows = [
        // A related field also depends on its path
        ['related', related],
        ['depends', related ? '' : depends.join(', ')],
        ['inverse', inverse],
        ['domain', domain?.length ? (Array.isArray(domain) ? JSON.stringify(domain) : domain) : ''],
        ['groups', groups],
        ['values', getValues(selection).join('\n')],
    ];
    return rows.filter(([, value]) => value && value !== '[]');
}
//#endregion

async function getLines(element, { kind, name, model, field, signature, type }, isShort) {
    switch (kind) {
        case NAME.FIELD: {
            const { details = {} } = await requestData(element, { kind: DATA.FIELD_DETAILS, model, name });
            return {
                title: field.string,
                code: `${model}.${name}`,
                type: [field.type, field.relation].filter(Boolean).join(' '),
                rows: [...getFlags(details, isShort), ...getRows(details)],
                help: field.help,
            };
        }
        case NAME.METHOD:
            return { code: `${name}${signature}` };
        case NAME.VARIABLE:
            return { code: name, type: model ?? type };
        default:
            // The code already says it all
            return undefined;
    }
}

// Text only: labels, values and help are user data
function createContent({ title, code, type, rows = [], help }) {
    const content = createElement('div', 'joorney-hover');
    if (title) content.append(createElement('div', 'joorney-hover-title', title));
    const line = createElement('div', 'joorney-hover-code', code);
    if (type) line.append(' ', createElement('span', 'joorney-hover-type', type));
    content.append(line);
    if (help) content.append(createElement('div', 'joorney-hover-help', help));
    if (rows.length) {
        const cells = rows.flatMap(([name, value]) => [
            createElement('span', 'joorney-hover-type', name),
            createElement('span', '', value),
        ]);
        content.append(createElement('div', 'joorney-hover-rows joorney-hover-code', ...cells));
    }
    return content;
}

/**
 * @param {{isShort: boolean}} options whether the flags with their usual value are left out
 */
export function enableHover(editor, { isShort }) {
    const { HoverTooltip } = window.ace.require('ace/tooltip');
    const { Range } = window.ace.require('ace/range');
    const tooltip = new HoverTooltip();
    tooltip.setDataProvider(async (event) => {
        const name = await resolveName(editor, event.getDocumentPosition());
        const lines = name && (await getLines(editor.container, name, isShort));
        // Ace forgets the event once the mouse has left or a key is pressed
        if (!lines || tooltip.lastEvent !== event) return;
        const { start, end } = name.range;
        tooltip.showForRange(editor, Range.fromPoints(start, end), createContent(lines), event);
    });
    tooltip.addToEditor(editor);
    return () => {
        tooltip.removeFromEditor(editor);
        tooltip.hide();
        tooltip.destroy();
    };
}
