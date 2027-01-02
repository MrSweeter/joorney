// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the blanks of a snippet are written like that
import { getViewTags, POSITION, VIEW_ROOTS } from './xml_names.js';

/**
 * Snippets in the format of Ace: "${1:text}" is a blank to fill in, the same number twice is filled in once, "$0" is
 * where the cursor ends. A tab becomes the indentation of the document.
 */

const DICT_END = '\n}';

// Can be typed anywhere a value is expected
const PYTHON_EXPRESSIONS = {
    search: "env['${1:res.partner}'].search([('${2:name}', '=', ${3:'value'})], limit=${4:1})",
    create: "env['${1:res.partner}'].create({\n\t'${2:name}': ${3:'value'},\n})",
    ref: "env.ref('${1:base.main_company}')",
};

const PYTHON_STATEMENTS = {
    forrec: 'for ${1:rec} in ${2:records}:\n\t$0',
    err: "raise UserError('${1:Message}')",
    write: "${1:record}.write({\n\t'${2:name}': ${3:'value'},\n})",
    x2many: "${1:record}.write({\n\t'${2:line_ids}': [\n\t\tCommand.create({'${3:name}': ${4:'value'}}),\n\t],\n})",
    log: "log('${1:message}', level='${2:info}')",
    logger: "_logger.info('${1:Record %s}', ${2:record.id})",
    post: "${1:record}.message_post(body='${2:Message}')",
    mail: "env.ref('${1:module.template}').send_mail(${2:record.id})",
    window: `action = {
\t'type': 'ir.actions.act_window',
\t'name': '\${1:Partners}',
\t'res_model': '\${2:res.partner}',
\t'view_mode': 'list,form',
\t'domain': [('\${3:id}', 'in', \${4:records.ids})],${DICT_END}`,
    form: `action = {
\t'type': 'ir.actions.act_window',
\t'res_model': '\${1:res.partner}',
\t'res_id': \${2:record.id},
\t'view_mode': 'form',
\t'target': '\${3:current}',${DICT_END}`,
    url: `action = {
\t'type': 'ir.actions.act_url',
\t'url': '\${1:https://www.odoo.com}',
\t'target': '\${2:new}',${DICT_END}`,
    notif: `action = {
\t'type': 'ir.actions.client',
\t'tag': 'display_notification',
\t'params': {
\t\t'message': '\${1:Done}',
\t\t'type': '\${2:success}',
\t\t'next': {'type': 'ir.actions.act_window_close'},
\t},${DICT_END}`,
    reload: `action = {
\t'type': 'ir.actions.client',
\t'tag': 'reload',${DICT_END}`,
};

const XPATH = '<xpath expr="//${1:field}[@name=\'${2:name}\']" position=';
const toXPath = (position, content) => `${XPATH}"${position}">\n\t${content}\n</xpath>`;

/**
 * `view` is the only type of view it is made for, `parent` the only tag around it. An inherited view may not say what
 * is around: it then gets all of them.
 */
const XML_SNIPPETS = [
    { name: 'xpath-after', content: toXPath('after', '$0') },
    { name: 'xpath-before', content: toXPath('before', '$0') },
    { name: 'xpath-inside', content: toXPath('inside', '$0') },
    { name: 'xpath-replace', content: toXPath('replace', '$0') },
    {
        name: 'xpath-attributes',
        content: toXPath('attributes', '<attribute name="${3:invisible}">${4:1}</attribute>'),
    },
    { name: 'field-invisible', content: '<field name="${1:name}" invisible="${2:state != \'draft\'}"/>' },
    {
        name: 'field-list',
        view: 'form',
        content:
            '<field name="${1:line_ids}">\n\t<list editable="${2:bottom}">\n\t\t<field name="${3:name}"/>\n\t</list>\n</field>',
    },
    {
        name: 'button-object',
        content: '<button name="${1:action_confirm}" type="object" string="${2:Confirm}"/>',
    },
    { name: 'button-action', content: '<button name="${1:123}" type="action" string="${2:Open}"/>' },
    {
        name: 'button-stat',
        view: 'form',
        content:
            '<button name="${1:action_view}" type="object" class="oe_stat_button" icon="${2:fa-list}">\n\t<field name="${3:count}" widget="statinfo" string="${4:Label}"/>\n</button>',
    },
    { name: 'page', parent: 'notebook', content: '<page string="${1:Title}" name="${2:name}">\n\t$0\n</page>' },
    {
        name: 'group-2',
        view: 'form',
        content: '<group>\n\t<group>\n\t\t$0\n\t</group>\n\t<group>\n\t</group>\n</group>',
    },
    {
        name: 'filter',
        view: 'search',
        content: '<filter name="${1:draft}" string="${2:Draft}" domain="[(\'${3:state}\', \'=\', \'${4:draft}\')]"/>',
    },
    {
        name: 'filter-group',
        view: 'search',
        content:
            '<filter name="group_${1:partner}" string="${2:Partner}" context="{\'group_by\': \'${3:partner_id}\'}"/>',
    },
];

const toSnippets = (contents) => Object.entries(contents).map(([name, content]) => ({ name, content }));

/**
 * @param {string} lineBefore the line of the cursor, up to it
 * @param {boolean} isExpression the whole code is an expression
 * @returns {{name: string, content: string}[]}
 */
export function getPythonSnippets(lineBefore, isExpression = false) {
    const isStatement = !isExpression && /^\s*\w*$/.test(lineBefore);
    return toSnippets(isStatement ? { ...PYTHON_EXPRESSIONS, ...PYTHON_STATEMENTS } : PYTHON_EXPRESSIONS);
}

/**
 * @param {{tag: string, attributes: object}[]} parents tags around the cursor, from the root
 * @returns {{name: string, content: string}[]} the content starts with "<"
 */
export function getXMLSnippets(parents) {
    const parent = parents.at(-1);
    const view = parents.findLast(({ tag }) => VIEW_ROOTS.has(tag))?.tag;
    const isRoot = !parent || parent.tag === 'data';
    // What is around these tags is in the view they change
    const isAnyParent = !view && !isRoot && (parent.tag === 'xpath' || Boolean(parent.attributes[POSITION]));
    const { view: allowedTags } = getViewTags(parent);

    return XML_SNIPPETS.filter((snippet) => {
        const tag = snippet.content.match(/^<([\w-]+)/)[1];
        // An xpath is on the first level of an inherited view
        if (tag === 'xpath') return isRoot;
        const isRightView = !snippet.view || snippet.view === view || (!view && !isRoot);
        const isRightParent = snippet.parent ? snippet.parent === parent?.tag : allowedTags.includes(tag);
        return isRightView && (isAnyParent || isRightParent);
    });
}

/**
 * The snippet as it will be inserted, shown next to the popup.
 */
export const toPreview = (content) => content.replace(/\$\{\d+:([^}]*)\}/g, '$1').replace(/\$\d/g, '');
