// Between the content script and the page script, dispatched on the .ace_editor element, unless said otherwise. The detail is always a JSON
// string: an object does not cross the two worlds in every browser
export const EVENT = {
    // On the document, with the {files} now in the page: the editor they were for may be closed
    LOADED: 'joorney_advanced_code_editor_loaded',
    TOGGLE: 'joorney_advanced_code_editor_toggle',
    TOGGLE_FULL_SCREEN: 'joorney_advanced_code_editor_toggle_full_screen',
    // What the line above the editor shows: {position} or {isFullScreen}
    STATE: 'joorney_advanced_code_editor_state',
    // A name of the code to open in Odoo, see NAME
    OPEN: 'joorney_advanced_code_editor_open',
    DATA_REQUEST: 'joorney_advanced_code_editor_data_request',
    DATA_RESPONSE: 'joorney_advanced_code_editor_data_response',
};

// What a DATA_REQUEST asks for
export const DATA = {
    // Whether Odoo has the record of a name
    DEFINITION: 'definition',
    FIELDS: 'fields',
    FIELD_DETAILS: 'field_details',
    GROUPS: 'groups',
    METHODS: 'methods',
};

// What a name of the code is
export const NAME = {
    FIELD: 'field',
    METHOD: 'method',
    // Python doesn't say which one of them it is
    FIELD_OR_METHOD: 'field_or_method',
    MODEL: 'model',
    // A name holding records, or the value of one of their fields
    VARIABLE: 'variable',
    XML_ID: 'xml_id',
    ACTION: 'action',
};

export function dispatch(element, name, data = {}) {
    element.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: JSON.stringify(data) }));
}
