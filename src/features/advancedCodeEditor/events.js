// Between the content script and the page script, dispatched on the .ace_editor element, unless said otherwise. The detail is always a JSON
// string: an object does not cross the two worlds in every browser
export const EVENT = {
    // On the document, with the {files} now in the page: the editor they were for may be closed
    LOADED: 'joorney_advanced_code_editor_loaded',
    TOGGLE: 'joorney_advanced_code_editor_toggle',
    TOGGLE_FULL_SCREEN: 'joorney_advanced_code_editor_toggle_full_screen',
    // What the line above the editor shows: {position} or {isFullScreen}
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
