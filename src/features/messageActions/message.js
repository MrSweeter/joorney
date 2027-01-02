import { findMoreButton } from './menu.js';

const BODY = '.o-mail-Message-body';
export const BAR = '.o-mail-Message-actions';
export const GROUP_CLASS = 'joorney-message-actions';

export const findBody = (element) => element.querySelector(BODY);

// Odoo isolates the HTML of an email, the other messages are plain nodes of the page
export const findEmailHost = (body) => Array.from(body.children).find((child) => child.shadowRoot);

// Stops at the first text: this runs on each change of the page, and an email can be huge
function hasText(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const { data, parentElement } = walker.currentNode;
        if (!parentElement?.matches('style') && data.trim()) return true;
    }
    return false;
}

/**
 * @param {HTMLElement} element an Odoo message
 * @param {boolean} isAdmin
 * @returns {import('./actions.js').Message}
 */
export function readMessage(element, isAdmin) {
    const body = findBody(element);
    const bar = element.querySelector(BAR);
    const emailHost = body && findEmailHost(body);
    // Odoo draws the text of a user in a box of its own. Without text, only files were sent
    const isSystem = body
        ? !body.parentElement.matches('.d-inline-block')
        : !element.querySelector('.o-mail-AttachmentList');
    // [ODOO] 19.0+
    const isDeleted = Boolean(body?.querySelector(':scope > i.text-muted:only-child'));
    const header = element.querySelector('.o-mail-Message-header');
    const quickButtons = bar?.querySelectorAll(`button[name]:not(.${GROUP_CLASS} *)`) ?? [];
    return {
        isSystem,
        isDeleted,
        // [ODOO] 18.0+, no action needs it before. A system message always looks like a note, only its header tells if it
        // is one ([ODOO] 19.0+)
        isNote: isSystem ? Boolean(header?.matches(':not(.mb-1)')) : Boolean(body?.matches('.o-note')),
        isEmail: Boolean(emailHost),
        isOwn: element.matches('.o-selfAuthored'),
        isAdmin,
        hasText: Boolean(body) && !isDeleted && hasText(emailHost?.shadowRoot ?? body),
        hasMenu: Boolean(bar && findMoreButton(bar)),
        shownByOdoo: Array.from(quickButtons, (button) => button.name),
    };
}
