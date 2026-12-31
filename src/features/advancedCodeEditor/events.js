// Between the content script and the page script, dispatched on the .ace_editor element. The detail is always a JSON
// string: an object does not cross the two worlds in every browser
export const EVENT = {
    TOGGLE: 'joorney_advanced_code_editor_toggle',
    // Once the parts are started or stopped, for the line above the editor
    STATE: 'joorney_advanced_code_editor_state',
    DATA_REQUEST: 'joorney_advanced_code_editor_data_request',
    DATA_RESPONSE: 'joorney_advanced_code_editor_data_response',
};

// What a DATA_REQUEST asks for
export const DATA = {
    FIELDS: 'fields',
    GROUPS: 'groups',
    METHODS: 'methods',
};

export function dispatch(element, name, data = {}) {
    element.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: JSON.stringify(data) }));
}
