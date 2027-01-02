import { clickInMenu } from '../../utils/util.js';

// [ODOO] 19.0+ the button has a name, before only its icon tells it
export function findMoreButton(bar) {
    return (
        bar.querySelector('[name^="more-action"]') ??
        bar.querySelector('i.fa-ellipsis-h, i.fa-ellipsis-v')?.closest('button') ??
        null
    );
}

function findItem(menu, action) {
    // [ODOO] 19.0+
    if (menu.querySelector('[name]')) return menu.querySelector(action.odooIDs.map((id) => `[name="${id}"]`).join());
    // [ODOO] < 19.0 the text is translated
    if (!action.menuIcons) return null;
    return menu.querySelector(action.menuIcons.map((icon) => `i.${icon}`).join())?.closest('[role="menuitem"]') ?? null;
}

/**
 * @param {HTMLElement} bar the buttons of the message
 * @param {object} action see actions.js
 */
export function clickAction(bar, action) {
    return clickInMenu({
        menu: '.o-mail-Message-moreMenu',
        getToggler: () => findMoreButton(bar),
        findItem: (menu) => findItem(menu, action),
    });
}
