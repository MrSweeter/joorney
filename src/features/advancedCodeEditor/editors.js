// Shared by the content script and the page script: only the DOM is common to both

const XML_MODES = ['xml', 'qweb'];
// Studio edits its reports in the same component as its views
const STUDIO_REPORT = '[class*="report-editor"], [class*="report_editor"]';

/**
 * Label of the model a form is about, for the forms of server actions, automation rules and views.
 */
export function readModelLabel(container) {
    const field = container?.querySelector('.o_field_widget[name="model_id"]');
    if (!field) return undefined;
    const label = field.querySelector('input')?.value ?? field.textContent;
    return label.trim() || undefined;
}

export const isStudioView = (element) =>
    Boolean(element.closest('.o_web_studio_xml_editor')) && !element.closest(STUDIO_REPORT);

// A template (website page, report) is a view without a model
export const isViewForm = (element) => Boolean(readModelLabel(element.closest('.o_form_renderer')));

export const isViewEditor = (element) => isStudioView(element) || isViewForm(element);

// Ace only says so on its input
export const isReadOnly = (element) => Boolean(element.querySelector(':scope > .ace_text-input[readonly]'));

/**
 * XML is only worth completing in views: Joorney knows nothing about a website page that would really help.
 * @param {HTMLElement} element the .ace_editor element. Odoo writes its mode once Ace is ready
 */
export function isSupportedEditor(element) {
    const { mode } = element.dataset;
    if (!mode) return false;
    return !XML_MODES.includes(mode) || isViewEditor(element);
}
