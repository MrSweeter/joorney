// What Odoo's own views use the most, from 18.0 to 20.0

const words = (text) => text.trim().split(/\s+/);

const VIEW_TYPES = words('form list kanban search calendar pivot graph activity gantt map cohort grid hierarchy');
export const VIEW_ROOTS = new Set([...VIEW_TYPES, 'tree']);

// Views made of these tags only. The others also accept HTML
const VIEW_CHILDREN = {
    list: words('field button header control widget groupby'),
    search: words('field filter separator group searchpanel'),
    pivot: ['field'],
    graph: ['field'],
    cohort: ['field'],
    map: ['field'],
    grid: ['field'],
    calendar: ['field'],
    header: words('button field widget'),
    control: words('create delete button'),
    searchpanel: ['field'],
    groupby: words('field button'),
};
const VIEW_TAGS =
    words(`field group button page notebook label separator sheet header footer widget chatter setting block
    app filter templates progressbar searchpanel groupby control create t xpath attribute data`);
const HTML_TAGS_IN_VIEWS = words('div span a p i strong b small h1 h2 h3 h4 h5 ul ol li br hr img main aside code');

/**
 * @param {{tag: string, attributes: object}} [parent] tag around the cursor
 * @returns {{view: string[], html: string[]}}
 */
export function getViewTags({ tag, attributes = {} } = {}) {
    if (!tag || tag === 'data') return { view: [...words('xpath field data'), ...VIEW_TYPES], html: [] };
    if (VIEW_CHILDREN[tag]) return { view: VIEW_CHILDREN[tag], html: [] };
    // A field holds its sub-views, except with a position: it then says where an inherited view adds its content
    const isSubView = tag === 'field' && !attributes[POSITION];
    return { view: isSubView ? [...VIEW_TYPES, ...VIEW_TAGS] : VIEW_TAGS, html: HTML_TAGS_IN_VIEWS };
}

const DECORATIONS = words(`decoration-danger decoration-warning decoration-success decoration-info decoration-muted
    decoration-primary decoration-bf decoration-it`);
const VIEW_RIGHTS = words('create edit delete duplicate');
const T_ATTRIBUTES = words(`t-if t-elif t-else t-foreach t-as t-key t-set t-value t-out t-call t-att- t-attf-
    t-att-class t-attf-class`);
const COMMON = words('invisible class groups name id style title');

const VIEW_ATTRIBUTES = {
    form: ['string', 'js_class', 'class', ...VIEW_RIGHTS, 'dialog_size', 'disable_autofocus'],
    list: [
        ...words('string editable multi_edit sample default_order default_group_by limit js_class open_form_view'),
        ...words('no_open expand import export_xlsx action type class'),
        ...VIEW_RIGHTS,
        ...DECORATIONS,
    ],
    kanban: words(`string sample class js_class default_group_by default_order highlight_color can_open quick_create
        quick_create_view on_create create edit delete group_create group_edit group_delete archivable records_draggable
        groups_draggable limit import action type`),
    search: ['string'],
    calendar: words(`string date_start date_stop date_delay all_day color mode scales js_class quick_create
        quick_create_view_id form_view_id event_open_popup event_limit hide_time show_unusual_days create edit delete`),
    pivot: words('string sample js_class display_quantity disable_linking default_order stacked'),
    graph: words('string type sample js_class stacked order cumulated disable_linking'),
    activity: ['string', 'js_class'],
    gantt: [
        ...words('string date_start date_stop default_group_by default_scale default_range scales precision color'),
        ...words('progress progress_bar plan total_row display_unavailability dependency_field'),
        ...words('dependency_inverted_field form_view_id sample js_class create edit delete'),
        ...DECORATIONS,
    ],
    map: words('string res_partner routing default_order hide_address hide_name js_class'),
    cohort: words('string date_start date_stop interval mode timeline sample js_class'),
    grid: words('string barchart_total create_inline display_empty editable form_view_id sample create edit js_class'),
    hierarchy: words('string child_field draggable default_order create js_class class'),
    field: [
        ...words('name widget invisible readonly required column_invisible string options optional placeholder groups'),
        ...words('class nolabel context domain help sum avg force_save colspan width style password filename mode'),
        ...words('statusbar_visible filter_domain operator default_focus digits type interval icon enable_counters'),
        ...DECORATIONS,
    ],
    button: words(`name type string class icon invisible groups context confirm confirm-label confirm-title cancel-label
        special help title data-hotkey column_invisible display options colspan close`),
    group: words('string name col colspan invisible groups class id'),
    page: words('string name invisible groups class id autofocus'),
    notebook: words('invisible colspan name class groups'),
    filter: words('name string domain context date default_period invisible help groups'),
    label: words('for string class invisible groups name title'),
    separator: words('string invisible colspan name groups class'),
    widget: words('name title invisible bg_color groups class options'),
    sheet: words('string class name'),
    header: words('invisible class groups'),
    footer: words('class replace invisible'),
    xpath: words('expr position'),
    attribute: words('name add remove separator'),
    chatter: words('reload_on_attachment reload_on_post reload_on_follower open_attachments groups invisible'),
    templates: [],
    progressbar: words('field colors sum_field help'),
    searchpanel: words('class view_types'),
    groupby: ['name'],
    setting: words('string help id company_dependent documentation invisible title groups class'),
    block: words('title name id invisible groups help'),
    app: words('name string data-string groups id logo notApp invisible'),
    create: words('string name context groups invisible'),
    delete: ['invisible'],
    a: [...words('href type class role target context string'), ...COMMON, ...T_ATTRIBUTES],
    img: [...words('src alt width height loading'), ...COMMON, ...T_ATTRIBUTES],
    t: [...T_ATTRIBUTES, 't-name', 'groups', 'invisible'],
    data: [],
};

// [ODOO] First version of the attributes that not all of them have
const ATTRIBUTES_SINCE = { 'form@dialog_size': 20 };

export function getViewAttributes(tag, version) {
    const names = new Set(VIEW_ATTRIBUTES[tag] ?? [...COMMON, 'role', 'colspan', ...T_ATTRIBUTES]);
    return [...names].filter((name) => Number.parseFloat(version) >= (ATTRIBUTES_SINCE[`${tag}@${name}`] ?? 0));
}

export const POSITION = 'position';

const BOOLEAN = ['1', '0'];
const BOOLEAN_ATTRIBUTES = new Set([
    ...words('nolabel force_save password default_focus enable_counters close can_open archivable records_draggable'),
    ...words('groups_draggable group_create group_edit group_delete duplicate multi_edit sample import export_xlsx'),
    ...words('no_open expand open_form_view disable_linking display_quantity stacked cumulated quick_create'),
    ...words('event_open_popup hide_time show_unusual_days hide_address hide_name routing draggable total_row'),
    ...words('display_unavailability create_inline display_empty barchart_total create edit delete replace'),
    ...words('company_dependent open_attachments reload_on_attachment reload_on_follower reload_on_post autofocus'),
]);
const VIEW_VALUES = {
    position: words('after before inside replace attributes move'),
    optional: words('show hide'),
    target: ['_blank'],
    'button@type': words('object action'),
    'a@type': words('object action open edit delete'),
    'graph@type': words('bar line pie'),
    'field@type': words('row col measure'),
    'button@special': words('cancel save'),
    'button@display': ['always'],
    'list@editable': words('top bottom'),
    'grid@editable': BOOLEAN,
    'calendar@mode': words('day week month year'),
    'gantt@default_scale': words('day week month year'),
    'field@mode': words('list kanban list,kanban'),
    'cohort@interval': words('day week month year'),
    'cohort@mode': words('retention churn'),
    'cohort@timeline': words('forward backward'),
    'field@interval': words('day week month quarter year'),
    // Not the sizes of the context of an action (small, medium...)
    'form@dialog_size': words('sm md lg xl fs'),
    'filter@default_period': words('month year'),
};

export function getViewValues(tag, attribute) {
    return (
        VIEW_VALUES[`${tag}@${attribute}`] ??
        VIEW_VALUES[attribute] ??
        (BOOLEAN_ATTRIBUTES.has(attribute) ? BOOLEAN : [])
    );
}

// Python expressions on the fields of the record
const EXPRESSION_ATTRIBUTES = new Set(
    words('invisible readonly required column_invisible domain filter_domain context')
);
export const isExpression = (attribute) => EXPRESSION_ATTRIBUTES.has(attribute) || attribute.startsWith('decoration-');

const FIELD_ATTRIBUTES = new Set([
    ...words('default_order default_group_by highlight_color date_start date_stop date_delay all_day sum_field'),
    ...words('child_field res_partner dependency_field dependency_inverted_field filename'),
    ...words(
        'field@name groupby@name label@for filter@date progressbar@field calendar@color gantt@color gantt@progress'
    ),
]);
export const isFieldName = (tag, attribute) =>
    FIELD_ATTRIBUTES.has(attribute) || FIELD_ATTRIBUTES.has(`${tag}@${attribute}`);

// Those of <attribute> and <xpath> themselves
const OWN_ATTRIBUTES = new Set(['add', 'remove', 'separator', 'expr']);

/**
 * @returns {string[]} names that <attribute name="..."> can change
 */
export function getAllViewAttributes(version) {
    const names = Object.keys(VIEW_ATTRIBUTES).flatMap((tag) => getViewAttributes(tag, version));
    return [...new Set(names)].filter((name) => !OWN_ATTRIBUTES.has(name));
}
