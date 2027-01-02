// Pure: also read by the settings page and by scripts/checks/message_actions.js, without an Odoo page

export const READER = 'reader';

/**
 * @typedef {object} Message what the page tells about a message (message.js)
 * @property {boolean} isSystem tracked values, "Lead created"...
 * @property {boolean} isNote
 * @property {boolean} isEmail
 * @property {boolean} isDeleted only "This message has been removed" is left
 * @property {boolean} isOwn
 * @property {boolean} isAdmin the user is an administrator
 * @property {boolean} hasText
 * @property {boolean} hasMenu Odoo shows its "..." button
 * @property {string[]} shownByOdoo ids of Odoo's own buttons
 */

const canEdit = ({ isOwn, isAdmin, isEmail, isSystem, isDeleted }) =>
    (isOwn || isAdmin) && !isEmail && !isSystem && !isDeleted;
const canSend = ({ isSystem, isDeleted }) => !isSystem && !isDeleted;

/**
 * The actions a user can choose, in the order of Odoo's own menu ([ODOO] 20.0, on a note of the user). The others were
 * left in that menu on purpose: rare (bookmark, send again, copy text), risky next to the others (delete), or impossible
 * to tell from the page (translate needs a service set up in the database).
 * - isShown: a guess of Odoo's own condition, the page does not tell it. Wrong, Odoo's menu stays open (menu.js)
 * - whereKey: the same condition, in words for the settings page
 * - from: first Odoo version where the menu of a chatter has it, on a computer
 * - odooIDs: names of the item in the menu, [ODOO] 19.0+
 * - menuIcons: classes of its icon, [ODOO] < 19.0 has no name
 * - fa and oi: icon of the button, [ODOO] < 20.0 and 20.0+. The font of Odoo 20 only has the icons Odoo uses
 */
export const ACTIONS = [
    {
        id: 'reply-to',
        labelKey: 'messageActions_reply',
        whereKey: 'optionsMessageActions_whereNotes',
        icon: 'reply',
        fa: 'fa-reply',
        oi: 'reply',
        from: '19.0',
        odooIDs: ['reply-to'],
        isShown: ({ isNote, isOwn, isDeleted }) => isNote && !isOwn && !isDeleted,
    },
    {
        id: 'reply-all',
        labelKey: 'messageActions_replyAll',
        whereKey: 'optionsMessageActions_whereMessages',
        icon: 'reply_all',
        fa: 'fa-reply-all',
        oi: 'reply',
        from: '18.2',
        odooIDs: ['reply-all'],
        menuIcons: ['fa-reply'],
        isShown: (message) => canSend(message) && !message.isNote,
    },
    {
        id: 'edit',
        labelKey: 'messageActions_edit',
        whereKey: 'optionsMessageActions_whereOwn',
        icon: 'edit',
        fa: 'fa-pencil',
        oi: 'edit',
        odooIDs: ['edit'],
        menuIcons: ['fa-pencil'],
        isShown: canEdit,
    },
    {
        id: 'forward',
        labelKey: 'messageActions_forward',
        whereKey: 'optionsMessageActions_whereSent',
        icon: 'forward',
        fa: 'fa-share',
        oi: 'forward',
        from: '18.2',
        odooIDs: ['forward'],
        menuIcons: ['fa-share'],
        isShown: canSend,
    },
    {
        id: 'pin',
        labelKey: 'messageActions_pin',
        whereKey: 'optionsMessageActions_whereAll',
        icon: 'keep',
        fa: 'fa-thumb-tack',
        oi: 'push_pin',
        from: '19.1',
        odooIDs: ['pin', 'unpin'],
        isShown: () => true,
    },
    {
        id: 'copy-link',
        labelKey: 'messageActions_copyLink',
        whereKey: 'optionsMessageActions_whereAll',
        icon: 'link',
        fa: 'fa-link',
        oi: 'link',
        from: '18.0',
        odooIDs: ['copy-link'],
        menuIcons: ['fa-link'],
        isShown: () => true,
    },
    {
        id: READER,
        labelKey: 'messageActions_read',
        whereKey: 'optionsMessageActions_whereText',
        icon: 'expand_content',
        fa: 'fa-expand',
        oi: 'expand_content',
        odooIDs: [],
        isShown: ({ hasText }) => hasText,
    },
];

/**
 * @param {string[]} ids stored ids: an imported file can have unknown or repeated ones
 * @returns {object[]} their actions, in the order of Odoo's menu
 */
export function findActions(ids) {
    return ACTIONS.filter(({ id }) => ids.includes(id));
}

/**
 * @param {object[]} chosen actions chosen in the settings
 * @param {Message} message
 * @param {number} version Odoo version
 * @returns {object[]} the buttons Joorney adds to the message
 */
export function actionsToShow(chosen, message, version) {
    return chosen.filter((action) => {
        if (action.from && version < Number.parseFloat(action.from)) return false;
        // Without its "..." Odoo already shows everything
        if (action.id !== READER && !message.hasMenu) return false;
        if (action.odooIDs.some((id) => message.shownByOdoo.includes(id))) return false;
        return action.isShown(message);
    });
}
